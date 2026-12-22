import { siteOf, sunVector } from '../plan'
import type { PlanState } from '../types'
import { ceilingSlab, doorLeaf, FLOOR_M, roomBounds, wallParts, WALL_M, type WallPart } from '../study/wallGeometry'

/**
 * Where direct sun lands on the floor.
 *
 * Every cell of clear indoor floor looks back at the sun. If a wall, a ceiling
 * or a closed outside door is in the way, the cell is in shade. The solids are
 * the ones the 3D view casts its shadows from, so the figure in the dock, the
 * light on the plan and the shadow in the model are one answer.
 *
 * Not modelled: furniture, neighbouring buildings, trees, eaves, clouds and
 * light that bounces.
 */
export interface FloorGrid {
  cols: number
  rows: number
  cellW: number
  cellD: number
  cellM2: number
  /** Index into roomIds, or -1 where there is no clear indoor floor. */
  room: Int16Array
  roomIds: string[]
  floorM2: number
  /** minX, maxX, minY, maxY, minZ, maxZ for each solid. */
  solids: Float64Array
  /** First solid of each room: a shaded cell is nearly always shaded by its own room. */
  roomStart: number[]
}

const CELL_M = 0.05
const MAX_CELLS = 20000

export function floorGrid(shape: Pick<PlanState, 'rooms' | 'openings' | 'site'>): FloorGrid {
  const plan: PlanState = { ...shape, furniture: [], systems: { solar: false, insulation: false, climate: false, lighting: false } }
  const site = siteOf(plan)
  const rooms = plan.rooms.filter(room => room.kind !== 'terrace')
  const indoorM2 = rooms.reduce((sum, room) => sum + (room.w / 100) * site.w * (room.h / 100) * site.h, 0)
  // Keep a large building interactive by widening the cell, never by skipping floor.
  const cell = Math.max(CELL_M, Math.sqrt(indoorM2 / MAX_CELLS), Math.max(site.w, site.h) / 1024)
  const cols = Math.max(1, Math.round(site.w / cell)), rows = Math.max(1, Math.round(site.h / cell))
  const cellW = site.w / cols, cellD = site.h / rows
  const room = new Int16Array(cols * rows).fill(-1)
  const solids: number[] = [], roomStart: number[] = []
  const add = ({ position: p, size: s }: WallPart) => solids.push(
    p[0] - s[0] / 2, p[0] + s[0] / 2, p[1] - s[1] / 2, p[1] + s[1] / 2, p[2] - s[2] / 2, p[2] + s[2] / 2)
  let count = 0
  rooms.forEach((item, index) => {
    const b = roomBounds(item, site)
    const from = (edge: number, half: number, size: number) => (edge + half) / size - 0.5
    const c0 = Math.max(0, Math.ceil(from(b.minX + WALL_M / 2, site.w / 2, cellW))), c1 = Math.min(cols - 1, Math.floor(from(b.maxX - WALL_M / 2, site.w / 2, cellW)))
    const r0 = Math.max(0, Math.ceil(from(b.minZ + WALL_M / 2, site.h / 2, cellD))), r1 = Math.min(rows - 1, Math.floor(from(b.maxZ - WALL_M / 2, site.h / 2, cellD)))
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (room[r * cols + c] < 0) count++
      room[r * cols + c] = index
    }
    roomStart.push(solids.length)
    add(ceilingSlab(item, site))
    for (const compass of ['N', 'S', 'W', 'E'] as const) wallParts(item, compass, plan).forEach(add)
  })
  for (const opening of plan.openings) { const leaf = doorLeaf(plan, opening); if (leaf) add(leaf) }
  const cellM2 = cellW * cellD
  return { cols, rows, cellW, cellD, cellM2, room, roomIds: rooms.map(item => item.id), floorM2: count * cellM2, solids: Float64Array.from(solids), roomStart }
}

/** Calls `lit` with the index of every cell in direct sun. */
function trace(grid: FloorGrid, azimuth: number, altitude: number, lit: (cell: number) => void) {
  if (altitude <= 0) return
  const sun = sunVector(azimuth, altitude), { solids, cols, rows, cellW, cellD } = grid
  const guard = (v: number) => 1 / (Math.abs(v) < 1e-9 ? 1e-9 : v)
  const ix = guard(sun.x), iy = guard(sun.y), iz = guard(sun.z), y = FLOOR_M + 1e-4
  for (let r = 0; r < rows; r++) {
    const z = (r + 0.5) * cellD - rows * cellD / 2
    for (let c = 0; c < cols; c++) {
      const index = r * cols + c, home = grid.room[index]
      if (home < 0) continue
      const x = (c + 0.5) * cellW - cols * cellW / 2
      let blocked = false
      for (let n = 0, i = grid.roomStart[home]; n < solids.length; n += 6, i = i + 6 === solids.length ? 0 : i + 6) {
        const x0 = (solids[i] - x) * ix, x1 = (solids[i + 1] - x) * ix
        const y0 = (solids[i + 2] - y) * iy, y1 = (solids[i + 3] - y) * iy
        const z0 = (solids[i + 4] - z) * iz, z1 = (solids[i + 5] - z) * iz
        const near = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0)
        if (near < Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1))) { blocked = true; break }
      }
      if (!blocked) lit(index)
    }
  }
}

/** Minutes of direct sun per cell. One sample of one minute is "now". */
export function floorSunMinutes(grid: FloorGrid, samples: ReadonlyArray<{ azimuth: number; altitude: number; minutes: number }>): Float32Array {
  const minutes = new Float32Array(grid.room.length)
  for (const sample of samples) trace(grid, sample.azimuth, sample.altitude, cell => { minutes[cell] += sample.minutes })
  return minutes
}

/** Floor that gets at least this many minutes, in total and room by room. */
export function sunnyFloor(grid: FloorGrid, minutes: Float32Array, atLeast: number) {
  const byRoom = new Array<number>(grid.roomIds.length).fill(0)
  minutes.forEach((value, cell) => { if (grid.room[cell] >= 0 && value >= atLeast) byRoom[grid.room[cell]] += grid.cellM2 })
  return {
    areaM2: byRoom.reduce((sum, value) => sum + value, 0),
    rooms: grid.roomIds.map((id, i) => ({ id, areaM2: byRoom[i] })).filter(item => item.areaM2 > 0).sort((a, b) => b.areaM2 - a.areaM2),
  }
}

export const SUN_HOUR_BANDS = [
  { minutes: 30, label: '½–1', strength: 0.22 },
  { minutes: 60, label: '1–2', strength: 0.45 },
  { minutes: 120, label: '2–4', strength: 0.7 },
  { minutes: 240, label: '4+', strength: 1 },
] as const

export function sunHourBand(minutes: number) {
  for (let i = SUN_HOUR_BANDS.length - 1; i >= 0; i--) if (minutes >= SUN_HOUR_BANDS[i].minutes) return SUN_HOUR_BANDS[i]
  return null
}
