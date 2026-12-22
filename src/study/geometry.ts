import { Box3, OrthographicCamera, Vector3 } from 'three'
import { defaultSite, roomHeight, siteOf } from '../plan'
import type { PlanState, SiteSpec } from '../types'
import { FLOOR_M, WALL_M, roomBounds, type WallPart } from './wallGeometry'
export { FLOOR_M, WALL_M, pointInMetres, roomBounds, wallParts, type WallPart } from './wallGeometry'
export function cutPart(part: WallPart, cut: number) {
  const bottom = part.position[1] - part.size[1] / 2
  const height = Math.max(0, Math.min(part.size[1], cut - bottom))
  return { height, y: bottom + height / 2, capped: height > 0 && height < part.size[1] - 0.0001 }
}
export function modelBounds(plan: Pick<PlanState, 'rooms' | 'site'>) {
  const site = plan.site ?? defaultSite(), box = new Box3()
  for (const room of plan.rooms) {
    const b = roomBounds(room, site)
    box.expandByPoint(new Vector3(b.minX - WALL_M, 0, b.minZ - WALL_M))
    box.expandByPoint(new Vector3(b.maxX + WALL_M, roomHeight(room) + FLOOR_M, b.maxZ + WALL_M))
  }
  if (box.isEmpty()) box.set(new Vector3(-site.w / 2, 0, -site.h / 2), new Vector3(site.w / 2, 3, site.h / 2))
  return box
}
/** A true parallel camera fitted to the building; Top-Down keeps north up. */
export function drawingCamera(plan: PlanState, preset: 'axonometric' | 'topdown', aspect: number) {
  const box = modelBounds(plan), target = box.getCenter(new Vector3()), size = box.getSize(new Vector3())
  const extent = Math.max(size.x, size.y, size.z, 3)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, extent * 20)
  camera.up.set(0, preset === 'topdown' ? 0 : 1, preset === 'topdown' ? -1 : 0)
  camera.position.copy(target).add(new Vector3(...(preset === 'topdown' ? [0, extent * 3, 0] : [extent * 3, extent * 3, extent * 3]) as [number, number, number]))
  camera.lookAt(target); camera.updateMatrixWorld()
  let x = 0, y = 0
  for (const a of [box.min.x, box.max.x]) for (const b of [box.min.y, box.max.y]) for (const c of [box.min.z, box.max.z]) {
    const p = new Vector3(a, b, c).applyMatrix4(camera.matrixWorldInverse)
    x = Math.max(x, Math.abs(p.x)); y = Math.max(y, Math.abs(p.y))
  }
  const half = Math.max(y, x / Math.max(aspect, 0.1), 1) * 1.4
  camera.left = -half * aspect; camera.right = half * aspect; camera.top = half; camera.bottom = -half
  camera.updateProjectionMatrix()
  return { camera, target: target.toArray() as [number, number, number] }
}
/** Presentation, geography and saved views do not alter solids. */
export function physicalGeometryKey(plan: PlanState, roofStyle = 'flat') {
  return JSON.stringify({ site: siteOf(plan), rooms: plan.rooms, openings: plan.openings, furniture: plan.furniture, solar: plan.systems.solar, roofStyle })
}
export function geometryFingerprint(plan: PlanState, roofStyle = 'flat') {
  const data = physicalGeometryKey(plan, roofStyle)
  let hash = 2166136261
  for (let i = 0; i < data.length; i++) hash = Math.imul(hash ^ data.charCodeAt(i), 16777619)
  return `${data.length}-${(hash >>> 0).toString(16)}`
}
export function sheetScale(site: SiteSpec, wallHeight = 3) {
  // Include annotation margins and the vertical section, not just the footprint.
  return [50, 100, 200, 500, 1000, 2000, 5000, 10000].find(n => site.w * 1000 / n <= 104 && site.h * 1000 / n <= 52 && (Math.max(3, wallHeight) + FLOOR_M) * 1000 / n + 14 <= 45 && (site.h + Math.max(3, wallHeight) + FLOOR_M) * 1000 / n + 62 <= 132) ?? 10000
}
