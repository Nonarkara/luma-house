import { describe, expect, it } from 'vitest'
import { smoothMinutes, sunHourSwatches } from './floorSunCanvas'

describe('painting sun on the floor', () => {
  it('smooths inside a room and never across a wall', () => {
    const room = Int16Array.from([0, 0, 0, -1, 1, 1, 1])
    const out = smoothMinutes({ cols: 7, rows: 1, room }, Float32Array.from([90, 0, 90, 0, 0, 0, 0]))
    expect(out[1]).toBeCloseTo(60)
    expect([...out.slice(4)]).toEqual([0, 0, 0])
  })
  it('gives each longer band a darker swatch', () => {
    const light = sunHourSwatches({ sheet: '#fcfcf8', action: '#8a4c16', ink: '#1f2f38' }).slice(1).map(item => parseInt(item.color.slice(1, 3), 16))
    light.slice(1).forEach((value, i) => expect(value).toBeLessThan(light[i]))
  })
})
