/**
 * The building's solids as plain numbers. No Three.js here: the 3D view, the
 * drawing sheets and the floor-sun trace all read these same boxes, and the
 * trace runs in the main bundle, which must not load the renderer.
 */
import { openingsForRoomWall, roomsForOpening } from '../analysis/walls'
import type { Compass } from '../analysis/types'
import { openingDimensions } from '../openingGeometry'
import { roomHeight, siteOf } from '../plan'
import type { Opening, PlanState, Room, SiteSpec } from '../types'
export const WALL_M = 0.15
export const FLOOR_M = 0.1
export interface WallPart { key: string; position: [number, number, number]; size: [number, number, number] }
export function pointInMetres(x: number, y: number, site: SiteSpec) {
  return { mx: x / 100 * site.w - site.w / 2, mz: y / 100 * site.h - site.h / 2 }
}
export function roomBounds(room: Room, site: SiteSpec) {
  const a = pointInMetres(room.x, room.y, site), b = pointInMetres(room.x + room.w, room.y + room.h, site)
  return { minX: a.mx, maxX: b.mx, minZ: a.mz, maxZ: b.mz, cx: (a.mx + b.mx) / 2, cz: (a.mz + b.mz) / 2, width: b.mx - a.mx, depth: b.mz - a.mz }
}
/** Full-height physical wall pieces; view cuts never mutate these. */
export function wallParts(room: Room, compass: Compass, plan: PlanState): WallPart[] {
  const site = siteOf(plan), b = roomBounds(room, site), height = roomHeight(room)
  const horizontal = compass === 'N' || compass === 'S'
  const start = horizontal ? b.minX : b.minZ, end = horizontal ? b.maxX : b.maxZ
  const fixed = compass === 'N' ? b.minZ : compass === 'S' ? b.maxZ : compass === 'W' ? b.minX : b.maxX
  const cuts = openingsForRoomWall(plan, room.id, compass).map(opening => {
    const p = pointInMetres(opening.x, opening.y, site), d = openingDimensions(opening)
    const center = horizontal ? p.mx : p.mz
    return { id: opening.id, start: Math.max(start, center - d.width / 2), end: Math.min(end, center + d.width / 2), sill: Math.min(height, d.sill), head: Math.min(height, d.sill + d.height) }
  }).filter(c => c.end - c.start > 0.05).sort((a, b) => a.start - b.start)
  const parts: WallPart[] = []
  const add = (key: string, x: number, length: number, bottom: number, h: number) => {
    if (length <= 0 || h <= 0) return
    parts.push({ key, position: horizontal ? [x + length / 2, FLOOR_M + bottom + h / 2, fixed] : [fixed, FLOOR_M + bottom + h / 2, x + length / 2], size: horizontal ? [length, h, WALL_M] : [WALL_M, h, length] })
  }
  // Split along every aperture boundary, then subtract the vertical union.
  // A sequential sill/lintel pass incorrectly solidifies overlapping doors.
  const stops = [...new Set([start, end, ...cuts.flatMap(c => [c.start, c.end])])].sort((a, b) => a - b)
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1], midpoint = (a + b) / 2
    const gaps = cuts.filter(c => c.start < midpoint && c.end > midpoint && c.head > c.sill).sort((c, d) => c.sill - d.sill)
    let bottom = 0
    for (const gap of gaps) {
      add(`${room.id}-${compass}-span-${i}-${bottom}`, a, b - a, bottom, Math.max(0, gap.sill - bottom))
      bottom = Math.max(bottom, gap.head)
    }
    add(`${room.id}-${compass}-span-${i}-${bottom}`, a, b - a, bottom, height - bottom)
  }
  return parts
}

/** An outside door is a closed leaf to the sun; an inside door stands open. A terrace is outside. */
export function doorLeaf(plan: PlanState, opening: Opening): WallPart | null {
  if (opening.type !== 'door') return null
  const indoors = roomsForOpening(plan, opening).filter(match => match.room.kind !== 'terrace')
  if (indoors.length !== 1) return null
  const { width, height, sill } = openingDimensions(opening), p = pointInMetres(opening.x, opening.y, siteOf(plan))
  const h = Math.min(height, roomHeight(indoors[0].room) - sill)
  if (h <= 0) return null
  return { key: `leaf-${opening.id}`, position: [p.mx, FLOOR_M + sill + h / 2, p.mz], size: opening.rotation === 0 ? [width, h, WALL_M] : [WALL_M, h, width] }
}
/** The flat ceiling that shades a room, whichever roof is drawn over it. */
export function ceilingSlab(room: Room, site: SiteSpec): WallPart {
  const b = roomBounds(room, site)
  return { key: `ceiling-${room.id}`, position: [b.cx, FLOOR_M + roomHeight(room) + 0.05, b.cz], size: [b.width, 0.1, b.depth] }
}
