import { sunHourBand, SUN_HOUR_BANDS, type FloorGrid } from '../analysis/floorSun'
import { mix } from '../design/themes'

/** What the floor is showing: the light at this hour, or hours of sun over the day. */
export type SunView = 'now' | 'day'
export interface FloorSun { grid: FloorGrid; minutes: Float32Array; view: SunView }

const LIGHT = '#f3c84a'

/** The colours of one theme that the map is painted with. */
export interface SunPalette { sheet: string; action: string; ink: string }

/**
 * More sun is a deeper tone of the one action colour; floor that gets almost
 * none is a cool shade, so it cannot read as the brightest place in the house.
 * The map and its legend both take their colours from here.
 */
export function sunHourSwatches({ sheet, action, ink }: SunPalette) {
  return [
    { minutes: 0, label: '0–½', color: mix(ink, sheet, 0.28) },
    ...SUN_HOUR_BANDS.map(({ minutes, label, strength }) => ({ minutes, label, color: mix(action, sheet, strength) })),
  ]
}

/**
 * The day is sampled every five minutes, which leaves a comb on the band edges.
 * Average each cell with its neighbours in the same room, for the picture only:
 * the figures are read from the traced minutes.
 */
export function smoothMinutes({ cols, rows, room }: Pick<FloorGrid, 'cols' | 'rows' | 'room'>, minutes: Float32Array, reach = 2): Float32Array {
  const pass = (from: Float32Array, step: number, along: (cell: number) => number, length: number) => from.map((value, cell) => {
    if (room[cell] < 0) return value
    let sum = 0, count = 0
    for (let offset = -reach; offset <= reach; offset++) {
      const at = along(cell) + offset, other = cell + offset * step
      if (at >= 0 && at < length && room[other] === room[cell]) { sum += from[other]; count++ }
    }
    return sum / count
  })
  return pass(pass(minutes, 1, cell => cell % cols, cols), cols, cell => Math.floor(cell / cols), rows)
}

/** One pixel per floor cell. */
export function paintFloorSun(canvas: HTMLCanvasElement, sun: FloorSun, palette: SunPalette) {
  const { grid, view } = sun
  const minutes = view === 'day' ? smoothMinutes(grid, sun.minutes) : sun.minutes
  canvas.width = grid.cols; canvas.height = grid.rows
  const context = canvas.getContext('2d')
  if (!context) return
  const image = context.createImageData(grid.cols, grid.rows)
  const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const swatches = new Map(sunHourSwatches(palette).map(item => [item.minutes, rgb(item.color)]))
  const light = rgb(LIGHT)
  for (let i = 0; i < minutes.length; i++) {
    if (grid.room[i] < 0) continue
    const color = view === 'now' ? (minutes[i] > 0 ? light : null) : swatches.get(sunHourBand(minutes[i])?.minutes ?? 0)
    if (!color) continue
    image.data.set([...color, view === 'now' ? 150 : 255], i * 4)
  }
  context.putImageData(image, 0, 0)
}
