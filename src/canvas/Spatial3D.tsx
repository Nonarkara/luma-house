import { clockLabel } from '../location/solar'
import { themeTokens, type StudioTheme } from '../design/themes'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Edges, Grid, Html, OrbitControls, PivotControls, PointerLockControls } from '@react-three/drei'
import * as THREE from 'three'

/**
 * Wireframe rendering — every architectural surface draws as a low-opacity paper
 * fill plus sharp ink-coloured line edges. Per-room fill is just enough to
 * read volume; the edges carry the drawing. Toggle to the legacy solid
 * dollhouse look from the toolbar.
 */
const WIREFILL_OPACITY = 0.18
const WIREEDGE_COLOR = '#0e1014' // Axiom ink
const WIREFILL_COLOR = '#faf7f1' // Axiom paper
/** Solid view: plaster walls, timber doors, clear glass. Illustrative, not a specification. */
const SOLID = { wall: '#ece8de', door: '#8d6240', glass: '#a9c6d2' }
import { furnitureLabelFor, furnitureRectFor, furnitureSpecFor, MODEL_WALL_THICKNESS_M, roomHeight, siteOf, sunVector, TERRACE_SLAB_M } from '../plan'
import type { Furniture, FurnitureKind, Opening, PlanState, Room, SiteSpec } from '../types'
import { windFlowPotential } from '../analysis'
import type { Compass } from '../analysis'
import type { CameraWaypoint } from '../tour/guidedTour'
import { nextWalkPosition } from './walkNavigation'
import { openingDimensions } from '../openingGeometry'
import { clearSkyLight, solarShadowCamera, windowSunRay } from './solarScene'
import { finishTexture, floorFinish } from './floorFinish'
import { paintFloorSun, type FloorSun } from './floorSunCanvas'
import { Roof3D } from './Roof3D'
import { ROOF_STYLES, type RoofStyle } from './roofGeometry'
import type { OrbitControls as OrbitControl } from 'three-stdlib'
import { CameraRig } from '../study/CameraRig'
import { StudyPanel } from '../study/StudyPanel'
import { cutPart, modelBounds, physicalGeometryKey, wallParts } from '../study/geometry'
import { ceilingSlab, doorLeaf, type WallPart } from '../study/wallGeometry'
import type { DisplayStyle, ReadyStudyCapture, StudyCamera, StudyScene, StudySettings, StudyTime } from '../study/types'
import { captureWhenReady } from '../study/capture'
import type { ProjectLocation } from '../types'
import FurniturePieceView from './FurnitureMesh'
import { SpatialFurniture } from './SpatialFurniture'
import { furnitureHeight } from './furnitureGeometry'
import { furnitureAssetFor } from '../catalog/furnitureAssets'
import { furniturePlacementIssues } from './furniturePlacement'

const HEIGHT_MIN = 2.2
const HEIGHT_MAX = 4.5
const HEIGHT_STEP = 0.1
const HEIGHT_SNAP = 0.05

// Modelled thicknesses come from one place, so the 3D scene and the printed
// elevation and section sheets cannot quietly disagree about the same wall.
const WALL_THICKNESS = MODEL_WALL_THICKNESS_M
const FLOOR_THICKNESS = 0.1
const TERRACE_THICKNESS = TERRACE_SLAB_M

const FURNITURE_HEIGHTS: Record<FurnitureKind, number> = {
  bed: 0.55,
  sofa: 0.8,
  dining: 0.75,
  wardrobe: 2.0,
  desk: 0.75,
  wc: 0.42,
  // Measured from the real catalogue geometry, not guessed.
  chair: 0.69,
  console: 0.55,
  decor: 0.6,
}

/** Shared schematic/real furniture renderer used by the main and A/B scenes. */
export function FurniturePiece({ item, site, wireframe, edgeColor, architectural, sectionHeight }: {
  item: Furniture
  site: SiteSpec
  wireframe: boolean
  edgeColor: string
  architectural: boolean
  sectionHeight: number
}) {
  return <FurniturePieceView
    item={item}
    site={site}
    wireframe={wireframe}
    edgeColor={edgeColor}
    architectural={architectural}
    sectionHeight={sectionHeight}
    kindHeight={FURNITURE_HEIGHTS[item.kind]}
    floorThickness={FLOOR_THICKNESS}
  />
}

export type CameraPreset = 'orbit' | 'axonometric' | 'topdown'

// Percent plan coords → meters, centered at the scene origin. Y is up.
function toMeters(xPct: number, yPct: number, site: SiteSpec): { mx: number; mz: number } {
  return {
    mx: (xPct / 100) * site.w - site.w / 2,
    mz: (yPct / 100) * site.h - site.h / 2,
  }
}

function roomFootprint(room: Room, site: SiteSpec) {
  const nw = toMeters(room.x, room.y, site)
  const se = toMeters(room.x + room.w, room.y + room.h, site)
  return {
    cx: (nw.mx + se.mx) / 2,
    cz: (nw.mz + se.mz) / 2,
    width: se.mx - nw.mx,
    depth: se.mz - nw.mz,
    minX: nw.mx,
    maxX: se.mx,
    minZ: nw.mz,
    maxZ: se.mz,
  }
}

function clampHeight(value: number): number {
  const clamped = Math.max(HEIGHT_MIN, Math.min(HEIGHT_MAX, value))
  return Math.round(clamped / HEIGHT_SNAP) * HEIGHT_SNAP
}

function Wall({
  position,
  size,
  emissiveIntensity,
  onClick,
  wireframe,
  edgeColor,
  sectionHeight,
  architectural = false,
}: {
  architectural?: boolean
  position: [number, number, number]
  size: [number, number, number]
  emissiveIntensity: number
  onClick: (event: ThreeEvent<MouseEvent>) => void
  wireframe: boolean
  edgeColor: string
  sectionHeight?: number
}) {
  const cut = cutPart({ key: 'wall', position, size }, sectionHeight ?? Infinity)
  const visibleHeight = cut.height
  return (
    <group>
      <mesh position={position} castShadow raycast={() => {}}>
        <boxGeometry args={size} />
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>
      {visibleHeight > 0 && <mesh position={[position[0], cut.y, position[2]]} receiveShadow onClick={onClick}>
      <boxGeometry args={[size[0], visibleHeight, size[2]]} />
      <meshStandardMaterial
        color={wireframe || architectural ? WIREFILL_COLOR : SOLID.wall}
        roughness={0.9}
        metalness={0}
        emissive="#f59e0b"
        emissiveIntensity={emissiveIntensity}
        transparent={wireframe}
        depthWrite={!wireframe}
        opacity={wireframe ? WIREFILL_OPACITY : 1}
      />
      {(wireframe || architectural) && <Edges color={edgeColor} threshold={1} lineWidth={architectural ? 1.4 : 1} />}
    </mesh>}
      {!wireframe && cut.capped && <mesh position={[position[0], sectionHeight! + 0.002, position[2]]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => {}}>
        <planeGeometry args={[size[0], size[2]]} />
        <meshBasicMaterial color={edgeColor} side={THREE.DoubleSide} />
        <Edges color={edgeColor} lineWidth={2.5} />
      </mesh>}
    </group>
  )
}

type Footprint = ReturnType<typeof roomFootprint>

/** A floor in the finish its room is billed for, at the finish's real size. */
function FinishMaterial({ room, width, depth }: { room: Room; width: number; depth: number }) {
  const texture = useMemo(() => finishTexture(floorFinish(room.kind), width, depth), [room.kind, width, depth])
  useEffect(() => () => texture.dispose(), [texture])
  // Box faces run +x, -x, +y, -y, +z, -z: only the top is walked on.
  return <>{[0, 1, 2, 3, 4, 5].map(face => <meshStandardMaterial key={face} attach={`material-${face}`} map={face === 2 ? texture : null} color={face === 2 ? '#ffffff' : SOLID.wall} roughness={0.85} metalness={0} />)}</>
}

/** Hours of direct sun over the day, painted on the floor in place of one moment's light. */
function DayOfSun({ sun, site, theme }: { sun: FloorSun; site: SiteSpec; theme: StudioTheme }) {
  const invalidate = useThree(state => state.invalidate)
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    paintFloorSun(canvas, sun, theme)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.generateMipmaps = false; map.minFilter = THREE.LinearFilter
    return map
  }, [sun, theme])
  useLayoutEffect(() => { invalidate(); return () => { texture.dispose(); invalidate() } }, [texture, invalidate])
  return <mesh position={[0, FLOOR_THICKNESS + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => {}}>
    <planeGeometry args={[site.w, site.h]} />
    <meshBasicMaterial map={texture} transparent toneMapped={false} depthWrite={false} />
  </mesh>
}

function SegmentedWall({ compass, room, plan, emissiveIntensity, onClick, wireframe, edgeColor, sectionHeight, architectural }: {
  compass: Compass; room: Room; plan: PlanState; emissiveIntensity: number
  onClick: (event: ThreeEvent<MouseEvent>) => void; wireframe: boolean
  edgeColor: string; sectionHeight?: number; architectural: boolean
}) {
  return <group>{wallParts(room, compass, plan).map(piece => <Wall
    key={piece.key} position={piece.position} size={piece.size}
    emissiveIntensity={emissiveIntensity} onClick={onClick} wireframe={wireframe}
    edgeColor={edgeColor} sectionHeight={sectionHeight} architectural={architectural}
  />)}</group>
}

export function RoomVolume({
  room,
  plan,
  site,
  isSelected,
  onSelectRoom,
  sectionHeight,
  wireframe,
  edgeColor,
  architectural,
}: {
  architectural: boolean
  room: Room
  plan: PlanState
  site: SiteSpec
  isSelected: boolean
  onSelectRoom: (id: string | null) => void
  sectionHeight?: number
  wireframe: boolean
  edgeColor: string
}) {
  const footprint = useMemo(() => roomFootprint(room, site), [room, site])
  const ceiling = useMemo(() => ceilingSlab(room, site), [room, site])

  const handleSelect = useCallback(
    (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation()
      onSelectRoom(room.id)
    },
    [onSelectRoom, room.id],
  )

  if (room.kind === 'terrace') {
    return (
      <mesh
        position={[footprint.cx, TERRACE_THICKNESS / 2, footprint.cz]}
        receiveShadow
        onClick={handleSelect}
      >
        <boxGeometry args={[footprint.width, TERRACE_THICKNESS, footprint.depth]} />
        {wireframe || architectural
          ? <meshStandardMaterial color={WIREFILL_COLOR} roughness={0.9} metalness={0} />
          : <FinishMaterial room={room} width={footprint.width} depth={footprint.depth} />}
        {(wireframe || architectural) && <Edges color={edgeColor} threshold={1} lineWidth={architectural ? 1.3 : 1} />}
      </mesh>
    )
  }

  const emissiveIntensity = isSelected ? 0.07 : 0

  return (
    <group>
      <mesh position={ceiling.position} castShadow raycast={() => {}}>
        <boxGeometry args={ceiling.size} />
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>
      <mesh
        position={[footprint.cx, FLOOR_THICKNESS / 2, footprint.cz]}
        receiveShadow
        onClick={handleSelect}
      >
        <boxGeometry args={[footprint.width, FLOOR_THICKNESS, footprint.depth]} />
        {wireframe || architectural
          ? <meshStandardMaterial color={WIREFILL_COLOR} roughness={0.9} metalness={0} />
          : <FinishMaterial room={room} width={footprint.width} depth={footprint.depth} />}
        {(wireframe || architectural) && <Edges color={edgeColor} threshold={1} lineWidth={architectural ? 1.3 : 1} />}
      </mesh>
      {(['N', 'S', 'W', 'E'] as Compass[]).map((compass) => (
        <SegmentedWall
          key={compass}
          compass={compass}
          room={room}
          plan={plan}
          architectural={architectural}
          emissiveIntensity={emissiveIntensity}
          onClick={handleSelect}
          wireframe={wireframe}
          edgeColor={edgeColor}
          sectionHeight={sectionHeight}
        />
      ))}
    </group>
  )
}

export function OpeningPanel({ opening, leaf, plain = false, site, wireframe, edgeColor, architectural, sectionHeight }: { /** A closed outside door: it stops the sun at full height, above the section cut too. */ leaf?: WallPart | null; /** Wood is close to the deepest hour band, so doors go plain beside the map. */ plain?: boolean; opening: Opening; site: SiteSpec; wireframe: boolean; edgeColor: string; architectural: boolean; sectionHeight: number }) {
  const { mx, mz } = toMeters(opening.x, opening.y, site)
  const isWindow = opening.type === 'window'
  const { width, height: fullHeight, sill } = openingDimensions(opening)
  const height = Math.max(0, Math.min(fullHeight, sectionHeight - FLOOR_THICKNESS - sill))
  const caster = leaf && <mesh position={leaf.position} castShadow raycast={() => {}}>
    <boxGeometry args={leaf.size} />
    <meshBasicMaterial colorWrite={false} depthWrite={false} />
  </mesh>
  if (height <= 0) return caster || null
  const y = FLOOR_THICKNESS + sill + height / 2
  const drawn = wireframe || architectural
  // Glass and door leaves sit inside the wall; the drawing styles keep the full reveal.
  const thickness = drawn ? WALL_THICKNESS : isWindow ? 0.03 : 0.05
  const size: [number, number, number] =
    opening.rotation === 0 ? [width, height, thickness] : [thickness, height, width]
  const color = isWindow ? SOLID.glass : plain ? SOLID.wall : SOLID.door

  return (
    <>
    {caster}
    <mesh position={[mx, y, mz]}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={wireframe || architectural ? WIREFILL_COLOR : color}
        roughness={0.9}
        metalness={0}
        transparent={wireframe || isWindow}
        opacity={wireframe ? WIREFILL_OPACITY : (isWindow ? 0.42 : 1)}
      />
      {(wireframe || architectural) && <Edges color={edgeColor} threshold={1} lineWidth={1} />}
    </mesh>
    </>
  )
}


function VectorLine({
  start,
  end,
  color,
  opacity,
}: {
  start: [number, number, number]
  end: [number, number, number]
  color: string
  opacity: number
}) {
  const lineObj = useMemo(() => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(...start),
      new THREE.Vector3(...end),
    ])
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, linewidth: 2 })
    return new THREE.Line(geo, mat)
  }, [start, end, color, opacity])

  useEffect(() => () => {
    lineObj.geometry.dispose()
    ;(lineObj.material as THREE.Material).dispose()
  }, [lineObj])

  return <primitive object={lineObj} />
}

function SunRayVectors({
  plan,
  azimuth,
  altitude,
}: {
  plan: PlanState
  azimuth: number
  altitude: number
}) {
  if (altitude <= 2) return null
  return (
    <group>
      {plan.openings.map(opening => {
        const ray = windowSunRay(plan, opening, azimuth, altitude)
        return ray ? <VectorLine key={opening.id} start={ray.start} end={ray.end} color="#f59e0b" opacity={0.65} /> : null
      })}
    </group>
  )
}

function wallPoint(footprint: Footprint, compass: Compass): [number, number, number] {
  const y = FLOOR_THICKNESS + 1.2
  if (compass === 'N') return [footprint.cx, y, footprint.minZ]
  if (compass === 'S') return [footprint.cx, y, footprint.maxZ]
  if (compass === 'W') return [footprint.minX, y, footprint.cz]
  return [footprint.maxX, y, footprint.cz]
}

function AirflowPathVectors({
  plan,
  site,
  windFrom,
  windSpeed,
}: {
  plan: PlanState
  site: SiteSpec
  windFrom: number
  windSpeed: number
}) {
  const paths = useMemo(
    () => windFlowPotential(plan, windFrom, windSpeed).filter((room) => room.mode === 'through-flow' && room.inlet && room.outlet),
    [plan, windFrom, windSpeed],
  )

  return (
    <group>
      {paths.map((path) => {
        const footprint = roomFootprint(path.room, site)
        const start = wallPoint(footprint, path.inlet!)
        const end = wallPoint(footprint, path.outlet!)
        return <VectorLine key={`air-${path.room.id}`} start={start} end={end} color="#f59e0b" opacity={0.9} />
      })}
    </group>
  )
}


export function SunLight({ azimuth, altitude, site, shadows, geometryKey }: { azimuth: number; altitude: number; site: SiteSpec; shadows: boolean; geometryKey: string }) {
  const light = useRef<THREE.DirectionalLight>(null)
  const invalidate = useThree(state => state.invalidate)
  useLayoutEffect(() => {
    if (light.current) light.current.shadow.needsUpdate = true
    invalidate()
  }, [geometryKey, azimuth, altitude, shadows, invalidate])
  const direction = useMemo(() => sunVector(azimuth, altitude), [azimuth, altitude])
  const isNight = altitude <= 0
  const sky = clearSkyLight(altitude)
  const shadow = solarShadowCamera(site)
  const distance = shadow.distance
  const position: [number, number, number] = [direction.x * distance, direction.y * distance, direction.z * distance]

  return (
    <>
      <hemisphereLight args={[sky.sky.color, sky.sky.ground, sky.sky.intensity]} />
      <directionalLight
        ref={light}
        shadow-autoUpdate={false}
        position={position}
        intensity={sky.sun.intensity}
        color={sky.sun.color}
        castShadow={!isNight && shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0001}
        shadow-normalBias={0.025}
        shadow-camera-near={0.1}
        shadow-camera-far={shadow.far}
        shadow-camera-left={shadow.left}
        shadow-camera-right={shadow.right}
        shadow-camera-top={shadow.top}
        shadow-camera-bottom={shadow.bottom}
      />
    </>
  )
}

function HeightHandle({
  room,
  site,
  color,
  onSetWallHeight,
}: {
  room: Room
  site: SiteSpec
  color: string
  onSetWallHeight: (roomId: string, height: number) => void
}) {
  const footprint = useMemo(() => roomFootprint(room, site), [room, site])
  const height = roomHeight(room)
  const startHeightRef = useRef(height)

  const handleDragStart = useCallback(() => {
    startHeightRef.current = roomHeight(room)
  }, [room])

  const handleDrag = useCallback(
    (_l: THREE.Matrix4, _deltaL: THREE.Matrix4, _w: THREE.Matrix4, deltaW: THREE.Matrix4) => {
      const deltaY = deltaW.elements[13]
      onSetWallHeight(room.id, clampHeight(startHeightRef.current + deltaY))
    },
    [onSetWallHeight, room.id],
  )

  return (
    <group position={[footprint.cx, height, footprint.cz]}>
      <PivotControls
        activeAxes={[false, true, false]}
        axisColors={[color, color, color]}
        disableRotations
        disableScaling
        depthTest={false}
        scale={1.2}
        onDragStart={handleDragStart}
        onDrag={handleDrag}
      />
    </group>
  )
}

function CameraController({
  walking,
  preset,
  waypoint,
  controlsRef,
}: {
  walking: boolean
  preset: CameraPreset
  waypoint?: CameraWaypoint | null
  controlsRef: React.RefObject<OrbitControl>
}) {
  const { camera, invalidate } = useThree()
  useEffect(() => { invalidate() }, [preset, waypoint, walking, invalidate])
  useFrame(() => {
    if (walking) return
    const position = waypoint?.position ?? null
    if (!position) return
    const targetPos = new THREE.Vector3(...position as [number, number, number])
    const targetLook = new THREE.Vector3(...(waypoint?.target ?? (preset === 'topdown' ? [0, 0, 0] : [0, 1, 0])) as [number, number, number])
    const moving = camera.position.distanceTo(targetPos) > 0.005 ||
      (controlsRef.current?.target?.distanceTo(targetLook) ?? 0) > 0.005 ||
      (waypoint && camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - waypoint.fov) > 0.01)
    if (!moving) return
    camera.position.lerp(targetPos, 0.08)
    if (controlsRef.current?.target) {
      controlsRef.current.target.lerp(targetLook, 0.08)
      controlsRef.current.update()
    }
    if (waypoint && camera instanceof THREE.PerspectiveCamera) {
      camera.fov += (waypoint.fov - camera.fov) * 0.08
      camera.updateProjectionMatrix()
    }
    invalidate()
  })

  return null
}

function WalkController({
  active,
  plan,
  site,
  selectedRoom,
}: {
  active: boolean
  plan: PlanState
  site: SiteSpec
  selectedRoom: string | null
}) {
  const { camera, invalidate } = useThree()
  const pressed = useRef(new Set<string>())
  const direction = useRef(new THREE.Vector3())

  useEffect(() => {
    if (!active) return
    const activeKeys = pressed.current
    const room = plan.rooms.find((item) => item.id === selectedRoom) ?? plan.rooms[0]
    if (room) {
      const footprint = roomFootprint(room, site)
      camera.position.set(footprint.cx, 1.6, footprint.cz)
    } else {
      camera.position.set(0, 1.6, 0)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (!['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code) || (event.target instanceof HTMLElement && (event.target.matches('input, textarea, select') || event.target.isContentEditable))) return
      activeKeys.add(event.code); invalidate()
    }
    const onKeyUp = (event: KeyboardEvent) => activeKeys.delete(event.code)
    window.addEventListener('keydown', onKeyDown)
    const onBlur = () => activeKeys.clear()
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    invalidate()
    return () => {
      activeKeys.clear()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [active, camera, plan.rooms, selectedRoom, site, invalidate])

  useFrame((_state, delta) => {
    if (!active) return
    camera.getWorldDirection(direction.current)
    direction.current.y = 0
    direction.current.normalize()
    const next = nextWalkPosition(
      camera.position,
      direction.current,
      pressed.current,
      Math.min(delta, 0.05) * 2.2,
      { halfWidth: site.w / 2, halfDepth: site.h / 2 },
    )
    camera.position.x = next.x
    camera.position.z = next.z
    camera.position.y = 1.6
    if (pressed.current.size > 0) invalidate()
  })

  return null
}

export default function Spatial3D({
  theme,
  plan,
  sunAzimuth,
  sunAltitude,
  selectedRoom,
  onSelectRoom,
  onSetWallHeight,
  hour,
  day,
  locationLabel,
  ghost = false,
  tourWaypoint,
  walkMode = false,
  onToggleWalkMode,
  onStartTour,
  onOpenScenarios,
  windFrom = 180,
  windSpeed = 3,
  projectTitle, location, year, onScenesChange, onRecallScene, onStudyTimeChange, onStudyStart,
  previewingFurniture = false, onReplaceFurniture, trialControls, footer,
  selectedFurniture, onSelectFurniture, onMoveFurniture, onRotateFurniture, onDuplicateFurniture, onDeleteFurniture, onOpenFurnitureCatalog,
  chrome = 'studio', dayOfSun = null,

}: {
  projectTitle: string
  location: ProjectLocation
  year: number
  onScenesChange: (scenes: StudyScene[]) => void
  onRecallScene: (scene: StudyScene) => void
  /** A picture is about to be taken: hold one moment of light. */
  onStudyStart: () => void
  onStudyTimeChange: (day: number, hour: number, year: number) => void
  trialControls?: import('react').ReactNode
  /** The live sun + heat snapshot, carried on the same surface as the state. */
  footer?: import('react').ReactNode
  previewingFurniture?: boolean
  onReplaceFurniture: () => void
  selectedFurniture: string | null
  onSelectFurniture: (id: string | null) => void
  onMoveFurniture: (id: string, x: number, y: number) => void
  onRotateFurniture: () => void
  onDuplicateFurniture: () => void
  onDeleteFurniture: () => void
  onOpenFurnitureCatalog: () => void
  theme: StudioTheme
  plan: PlanState
  sunAzimuth: number
  sunAltitude: number
  selectedRoom: string | null
  onSelectRoom: (id: string | null) => void
  onSetWallHeight: (roomId: string, height: number) => void
  hour: number
  day: number
  locationLabel: string
  /** Render the plan as a translucent demo massing — no selection, no editing. */
  ghost?: boolean
  /**
   * `studio` is the working 3D view: everything you can change is here.
   * `picture` is the gallery's live scene: the same model, but presented —
   * the camera you look through and the way the picture is drawn, with the
   * authoring controls (furniture and conditions) left in the
   * Spatial view, where the task it belongs to is done.
   */
  chrome?: 'studio' | 'picture'
  /** Hours of sun over the day. Null shows the light at this hour. */
  dayOfSun?: FloorSun | null
  tourWaypoint?: CameraWaypoint | null
  walkMode?: boolean
  onToggleWalkMode?: () => void
  onStartTour?: () => void
  onOpenScenarios?: () => void
  windFrom?: number
  windSpeed?: number
}) {
  const colors = themeTokens(theme)
  const picture = chrome === 'picture'
  const site = useMemo(() => siteOf(plan), [plan])
  const edgeColor = colors['--studio-ink'] ?? WIREEDGE_COLOR
  const selected = useMemo(
    () => (ghost ? null : plan.rooms.find((room) => room.id === selectedRoom) ?? null),
    [ghost, plan.rooms, selectedRoom],
  )

  const [displayStyle, setDisplayStyle] = useState<DisplayStyle>(previewingFurniture ? 'solid' : 'architectural')
  const wireframe = displayStyle === 'wireframe'
  const architectural = displayStyle === 'architectural'
  const [showShadows, setShowShadows] = useState(true)
  const shellRef = useRef<HTMLDivElement>(null)
  const [exportError, setExportError] = useState('')
  const downloadView = () => {
    const canvas = shellRef.current?.querySelector('canvas')
    if (!canvas) return
    try {
      const link = document.createElement('a')
      link.download = `designon-${hour}h-${displayStyle}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
      setExportError('')
    } catch { setExportError('Could not export this view. Try another browser.') }
  }
  const [preset, setPreset] = useState<CameraPreset>('axonometric')
  const [showSunRays, setShowSunRays] = useState(true)
  const [showAirPaths, setShowAirPaths] = useState(false)
  const [showRoof, setShowRoof] = useState(false)
  const [roofStyle, setRoofStyle] = useState<RoofStyle>('flat')
  // Section plane height in meters — anything above this Y is clipped in the
  // 3D view, which makes it easy to read the plan by slicing through the
  // walls. Default 4.5 m = no clipping (most single-storey plans).
  const [sectionHeight, setSectionHeight] = useState(1.4)
  const controlsRef = useRef<OrbitControl>(null)
  const captureRef = useRef<ReadyStudyCapture | null>(null)
  const [cameraRequest, setCameraRequest] = useState<{ id: number; camera: StudyCamera } | null>(null)
  const [fitVersion, setFitVersion] = useState(0)
  const [furniturePreview, setFurniturePreview] = useState<Furniture | null>(null)
  const geometryKey = physicalGeometryKey(plan, roofStyle) + JSON.stringify(furniturePreview)
  const furnitureItem = furniturePreview ?? plan.furniture.find(item => item.id === selectedFurniture)
  const furnitureIssues = furnitureItem ? furniturePlacementIssues(plan, furnitureItem) : []
  const editable = !picture && !ghost && !walkMode && !tourWaypoint && !previewingFurniture
  const { rooms: frameRooms, site: frameSite } = plan
  const target = useMemo(() => cameraRequest?.camera.target ?? modelBounds({ rooms: frameRooms, site: frameSite }).getCenter(new THREE.Vector3()).toArray() as [number, number, number], [cameraRequest, frameRooms, frameSite])
  const settings: StudySettings = { preset, style: displayStyle, sectionHeight, roofStyle, showRoof, shadows: showShadows, sunRays: showSunRays, airPaths: showAirPaths }
  const applyScene = (scene: StudyScene) => {
    const s = scene.settings
    setPreset(s.preset); setDisplayStyle(s.style); setSectionHeight(s.sectionHeight)
    setRoofStyle(s.roofStyle); setShowRoof(s.showRoof); setShowShadows(s.shadows)
    setShowSunRays(s.sunRays); setShowAirPaths(s.airPaths)
    setCameraRequest({ id: Date.now(), camera: scene.camera })
    onRecallScene(scene)
  }
  const captureView = (time: StudyTime = { day, hour, year }) => captureWhenReady(() => captureRef.current, time)
  const visibleCut = walkMode || tourWaypoint ? 6 : sectionHeight

  const handleGroundClick = useCallback(
    (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation()
      onSelectRoom(null)
      onSelectFurniture(null)
    },
    [onSelectRoom, onSelectFurniture],
  )

  return (
    <div className={`spatial3d-shell${picture ? ' is-picture' : ''}`} ref={shellRef} aria-label="Local 3D light study" data-style={displayStyle} data-projection={walkMode || tourWaypoint ? 'perspective' : cameraRequest?.camera.projection ?? (preset === 'orbit' ? 'perspective' : 'orthographic')}>
      <div className={`spatial-toolbar${picture ? ' is-picture' : ''}`}>
        <div className="preset-group">
          <button
            type="button"
            className={`spatial-tb-btn ${preset === 'orbit' && !walkMode ? 'active' : ''}`}
            onClick={() => { setCameraRequest(null); setPreset('orbit'); if (walkMode && onToggleWalkMode) onToggleWalkMode() }}
          >
            3D Orbit
          </button>
          <button type="button" className="spatial-tb-btn" aria-label="Fit building" onClick={() => { setCameraRequest(null); setFitVersion(value => value + 1) }} disabled={walkMode || !!tourWaypoint}>Fit</button>
          <button
            type="button"
            className={`spatial-tb-btn ${preset === 'axonometric' ? 'active' : ''}`}
            onClick={() => { setCameraRequest(null); setPreset('axonometric'); if (walkMode && onToggleWalkMode) onToggleWalkMode() }}
          >
            Axonometric
          </button>
          <button
            type="button"
            className={`spatial-tb-btn ${preset === 'topdown' ? 'active' : ''}`}
            onClick={() => { setCameraRequest(null); setPreset('topdown'); if (walkMode && onToggleWalkMode) onToggleWalkMode() }}
          >
            Top-Down
          </button>
          <button
            type="button"
            aria-label="Walk at 1.6 m"
            className={`spatial-tb-btn ${walkMode ? 'active' : ''}`}
            onClick={onToggleWalkMode}
          >
            Walk
          </button>
        </div>

        <div className="vector-group">
          {!picture && <button type="button" className="spatial-tb-btn" onClick={onOpenFurnitureCatalog} disabled={ghost || previewingFurniture}>Add furniture</button>}
          <button type="button" className={`spatial-tb-btn ${architectural ? 'active-layer' : ''}`} aria-pressed={architectural} onClick={() => setDisplayStyle('architectural')}>Architectural</button>
          <button type="button" className={`spatial-tb-btn ${displayStyle === 'solid' ? 'active-layer' : ''}`} aria-pressed={displayStyle === 'solid'} onClick={() => setDisplayStyle('solid')}>Solid</button>
          <button type="button" className={`spatial-tb-btn ${wireframe ? 'active-layer' : ''}`} aria-pressed={wireframe} onClick={() => setDisplayStyle('wireframe')}>Wireframe</button>
          <button type="button" className="spatial-tb-btn" onClick={onStartTour} disabled={ghost}>
            Tour
          </button>
          {!picture && <button type="button" className="spatial-tb-btn" onClick={onOpenScenarios} disabled={ghost}>
            Conditions
          </button>}
          <button
            type="button"
            className={`spatial-tb-btn toggle ${showSunRays ? 'active-layer' : ''}`}
            onClick={() => setShowSunRays(!showSunRays)}
          >
            Sun Rays
          </button>
          {!picture && <button
            type="button"
            className={`spatial-tb-btn toggle ${showAirPaths ? 'active-layer' : ''}`}
            onClick={() => setShowAirPaths(!showAirPaths)}
          >
            Air Paths
          </button>}
          {!picture && <button
            type="button"
            className={`spatial-tb-btn toggle ${showRoof ? 'active-layer' : ''}`}
            onClick={() => { setShowRoof(!showRoof); if (!showRoof) setSectionHeight(4.5) }}
          >
            3D Roof
          </button>}
          <button type="button" className={`spatial-tb-btn toggle ${showShadows ? 'active-layer' : ''}`} aria-pressed={showShadows} onClick={() => setShowShadows(value => !value)}>Shadows</button>
          <button type="button" className="spatial-tb-btn" onClick={downloadView} disabled={ghost || previewingFurniture}>Save view PNG</button>
          {showRoof && (
            <button
              type="button"
              className="spatial-tb-btn"
              onClick={() => setRoofStyle(ROOF_STYLES[(ROOF_STYLES.indexOf(roofStyle) + 1) % ROOF_STYLES.length])}
              title="Cycle roof shape: flat, gable, shed, green"
            >
              Roof: {roofStyle}
            </button>
          )}

          <div className="spatial-section">
            <span className="spatial-section-label">Section Cut</span>
            <input
              type="range"
              className="spatial-section-range"
              min="0.5"
              max="4.5"
              step="0.1"
              value={sectionHeight}
              disabled={walkMode || !!tourWaypoint}
              onChange={(event) => setSectionHeight(Number(event.target.value))}
              title={`3D section cut at ${sectionHeight.toFixed(1)} m — anything above is clipped`}
              aria-label="3D section cut height"
            />
            <span className="spatial-section-value">{sectionHeight.toFixed(1)} m</span>
          </div>
        </div>
      </div>

      <div className="spatial-model">
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.NeutralToneMapping }}
        dpr={[1, 2]}
        frameloop="demand"
        camera={{ position: [12, 9, 12], fov: 45 }}
        onPointerMissed={() => { onSelectRoom(null); onSelectFurniture(null) }}
      >
        <color attach="background" args={[colors['--studio-support']]} />
        <SunLight azimuth={sunAzimuth} altitude={sunAltitude} site={site} shadows={showShadows} geometryKey={geometryKey} />
        <CameraRig plan={plan} preset={preset} walking={walkMode} touring={!!tourWaypoint} request={cameraRequest} fitVersion={fitVersion} controlsRef={controlsRef} captureRef={captureRef} time={{ day, hour, year }} />
        <CameraController
          walking={walkMode}
          preset={preset}
          waypoint={tourWaypoint}
          controlsRef={controlsRef}
        />
        <WalkController active={walkMode} plan={plan} site={site} selectedRoom={selectedRoom} />

        {walkMode ? (
          <PointerLockControls />
        ) : (
          <OrbitControls
            ref={controlsRef}
            makeDefault
            enableDamping
            maxPolarAngle={tourWaypoint || preset === 'topdown' ? Math.PI : Math.PI * 0.49}
            minDistance={tourWaypoint ? 0.1 : 3}
            maxDistance={Math.max(40, Math.max(...modelBounds(plan).getSize(new THREE.Vector3()).toArray()) * 20)}
            target={target}
            enableRotate={preset !== 'topdown' || !!tourWaypoint}
            maxZoom={30}
            minZoom={0.1}
          />
        )}

        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={handleGroundClick}>
          <planeGeometry args={[Math.max(20, site.w + 6), Math.max(16, site.h + 6)]} />
          <meshStandardMaterial color={colors['--studio-ground']} roughness={0.95} metalness={0} />
        </mesh>

        <Grid
          position={[0, 0.005, 0]}
          args={[Math.max(20, site.w + 6), Math.max(16, site.h + 6)]}
          cellColor={colors['--studio-grid']}
          sectionColor={colors['--studio-border']}
          fadeDistance={30}
          infiniteGrid={false}
        />

        {ghost
          ? plan.rooms.map((room) => {
              const fp = roomFootprint(room, site)
              const h = roomHeight(room)
              return (
                <mesh key={room.id} position={[fp.cx, h / 2, fp.cz]}>
                  <boxGeometry args={[fp.width, h, fp.depth]} />
                  <meshStandardMaterial color="#9aa3ad" transparent opacity={0.14} roughness={0.9} metalness={0} depthWrite={false} />
                  <Edges color={wireframe ? edgeColor : '#f59e0b'} />
                </mesh>
              )
            })
          : plan.rooms.map((room) => (
              <RoomVolume
                key={room.id}
                room={room}
                plan={plan}
                site={site}
                isSelected={room.id === selectedRoom}
                onSelectRoom={id => { onSelectFurniture(null); onSelectRoom(id) }}
                sectionHeight={visibleCut}
                architectural={architectural}
                wireframe={wireframe}
                edgeColor={edgeColor}
              />
            ))}
        {!ghost && plan.openings.map((opening) => (
          <OpeningPanel plain={Boolean(dayOfSun)} key={opening.id} opening={opening} leaf={doorLeaf(plan, opening)} site={site} wireframe={wireframe} edgeColor={edgeColor} architectural={architectural} sectionHeight={visibleCut} />
        ))}
        {!ghost && plan.furniture.map(item => {
          const spec = furnitureSpecFor(item)
          const asset = furnitureAssetFor(item.kind, spec.w, spec.d, 0, item.assetId)
          const height = Math.max(.05, Math.min(visibleCut - FLOOR_THICKNESS, furnitureHeight(asset, spec.w, spec.d, FURNITURE_HEIGHTS[item.kind])))
          return <SpatialFurniture key={item.id} item={item} plan={plan} site={site} height={height} color={colors['--studio-sienna']} selected={item.id === selectedFurniture}
            enabled={editable} controls={controlsRef} select={onSelectFurniture} preview={setFurniturePreview} commit={onMoveFurniture}>
            {pose => <FurniturePiece item={pose} site={site} wireframe={wireframe} edgeColor={edgeColor} architectural={architectural} sectionHeight={visibleCut} />}
          </SpatialFurniture>
        })}

        {!ghost && dayOfSun && <DayOfSun sun={dayOfSun} site={site} theme={theme} />}
        {!ghost && showSunRays && (
          <SunRayVectors plan={plan} azimuth={sunAzimuth} altitude={sunAltitude} />
        )}
        {!ghost && showAirPaths && (
          <AirflowPathVectors plan={plan} site={site} windFrom={windFrom} windSpeed={windSpeed} />
        )}
        <Roof3D plan={plan} site={site} visible={showRoof && visibleCut >= Math.max(0, ...plan.rooms.map(roomHeight)) + FLOOR_THICKNESS} style={roofStyle} />

        {editable && selected && <HeightHandle room={selected} site={site} color={colors['--studio-sienna']} onSetWallHeight={onSetWallHeight} />}

        <Html position={[0, 0.1, -6]} center>
          <span className="spatial-north-label">N</span>
        </Html>
      </Canvas>
      </div>

      {/*
        One surface. The bottom of the 3D view used to be five stacked bands —
        the furniture bar, the study row, the numbers, the time row and the
        assistant — each with its own rule, so the model was pushed into a
        255px gutter under the user's eye. The selection, the state of the
        study and the live numbers are three answers to one question ("what
        am I looking at?"), so they are one band now, grouped by what they
        are rather than by when they were written.
      */}
      <div className="spatial-bottom">
        <div className="spatial-bottom-bar">
          {trialControls}
          {!picture && !ghost && !previewingFurniture && plan.furniture.length > 0 && <div className="spatial-furniture-tools" aria-label="Furniture editing">
            <select aria-label="Furniture in 3D" value={selectedFurniture ?? ''} disabled={!editable} onChange={event => onSelectFurniture(event.target.value || null)}>
              <option value="">Furniture</option>
              {plan.furniture.map(item => <option key={item.id} value={item.id}>{furnitureLabelFor(item)}</option>)}
            </select>
            {furnitureItem && <>
              <span>{(() => { const rect = furnitureRectFor(furnitureItem, site); return `${(rect.w * site.w / 100).toFixed(2)} × ${(rect.h * site.h / 100).toFixed(2)} m` })()}</span>
              <button type="button" aria-label="Replace furniture" disabled={!editable} onClick={() => { setDisplayStyle('solid'); onReplaceFurniture() }}>Replace</button>
              <button type="button" aria-label="Rotate furniture" disabled={!editable} onClick={onRotateFurniture}>Rotate</button>
              <button type="button" aria-label="Duplicate furniture" disabled={!editable} onClick={onDuplicateFurniture}>Duplicate</button>
              <button type="button" aria-label="Remove furniture" disabled={!editable} onClick={onDeleteFurniture}>Remove</button>
            </>}
          </div>}
          {editable && selected && !furnitureItem && <div className="spatial-wall-height" role="group" aria-label={`${selected.name} wall height`}>
            <span><b>Walls </b><strong>{roomHeight(selected).toFixed(2)} m</strong></span>
            <button type="button" onClick={() => onSetWallHeight(selected.id, clampHeight(roomHeight(selected) - HEIGHT_STEP))} aria-label="Lower wall height">−</button>
            <button type="button" onClick={() => onSetWallHeight(selected.id, clampHeight(roomHeight(selected) + HEIGHT_STEP))} aria-label="Raise wall height">+</button>
          </div>}
          {!picture && !ghost && !previewingFurniture && furnitureItem && <span className="spatial-furniture-hint" role="status">{furnitureIssues.length ? furnitureIssues.join(' · ') : 'Drag to move · arrows nudge'}</span>}
          {previewingFurniture && !trialControls && <p className="spatial-trial-notice" role="status">Replacement preview only. Apply updates the drawing and technical checks.</p>}

          <div className="spatial-state">
            <div className="spatial-sun-hud" aria-live="polite">
              <span className="sun-orb" style={{ opacity: sunAltitude > 0 ? 1 : 0.25 }} />
              <div>
                <strong>{picture && `${new Date(Date.UTC(year, 0, day)).toISOString().slice(0, 10)} · `}{dayOfSun ? `Shadows at ${clockLabel(hour)}` : `${clockLabel(hour)} · ${sunAltitude.toFixed(1)}° altitude`}</strong>
                {/* The gallery's picture says when it was taken. The city, the
                    day, the azimuth and the drawing style are the Spatial
                    view's working state, and the toolbar already names the
                    style that is on. */}
                {!picture && <small>{displayStyle} · {year} · day {day} · {sunAzimuth.toFixed(1)}° azimuth · {locationLabel}</small>}
              </div>
            </div>
            {exportError && <p role="alert" className="spatial-orbit-note">{exportError}</p>}
            {picture && <span className="spatial-picture-note">Live 3D of your drawing</span>}
            {!picture && (
              <div className={`spatial-orbit-note${walkMode || displayStyle === 'solid' ? '' : ' is-routine'}`}>
                {walkMode
                  ? 'Eye-level walk · click model to look · WASD moves · Esc exits · concept view has no wall collision'
                  : `${preset === 'topdown' ? 'North-up parallel view' : 'Drag to orbit'} · ${architectural ? 'cut faces filled · ' : ''}${showShadows ? 'full building in shadow model' : 'shadows off'} · clear-sky sun`}
                {displayStyle === 'solid' && <span> · finishes illustrative · measured boxes while furniture models load or meet the cut</span>}
              </div>
            )}
          </div>

          <StudyPanel plan={plan} title={projectTitle} location={location} day={day} hour={hour} year={year} settings={settings}
            capture={captureView} restore={applyScene} onScenesChange={onScenesChange} onTimeChange={onStudyTimeChange} onStart={onStudyStart} disabled={ghost || walkMode || !!tourWaypoint || !!furniturePreview || previewingFurniture} />
        </div>
        {footer}
      </div>
    </div>
  )
}
