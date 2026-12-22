import { describe, expect, it } from 'vitest'
import { chinaApartmentPlan } from '../mockups/chinaApartment'
import type { Opening, PlanState } from '../types'
import { floorGrid, floorSunMinutes, sunHourBand, sunnyFloor } from './floorSun'

const site = { w: 10, h: 10, unit: 1 }
const plan = (openings: Opening[], rooms: PlanState['rooms'] = [{ id: 'room', name: 'Room', kind: 'living', x: 20, y: 20, w: 60, h: 60, wallHeight: 3 }]): PlanState =>
  ({ site, rooms, openings, furniture: [], systems: { solar: false, insulation: false, climate: false, lighting: false } })
const south: Opening = { id: 'w', type: 'window', x: 50, y: 80, rotation: 0, widthM: 2, sillHeightM: 0.9, heightM: 1.4 }
const now = (p: PlanState, azimuth: number, altitude: number) => {
  const grid = floorGrid(p)
  return { grid, ...sunnyFloor(grid, floorSunMinutes(grid, [{ azimuth, altitude, minutes: 1 }]), 1) }
}

describe('direct sun on the floor', () => {
  it.each([30, 40, 50])('matches the exact light through a window with the sun due south at %i°', altitude => {
    // The beam must clear the sill at the inner face and the head at the outer face.
    const length = 1.4 / Math.tan(altitude * Math.PI / 180) - 0.15
    const { areaM2 } = now(plan([south]), 180, altitude)
    expect(Math.abs(areaM2 - 2 * length)).toBeLessThan(0.12)
  })
  it('follows the drawn window, not a standard one', () => {
    const wide = now(plan([{ ...south, widthM: 3 }]), 180, 40).areaM2, narrow = now(plan([{ ...south, widthM: 1 }]), 180, 40).areaM2
    expect(wide / narrow).toBeCloseTo(3, 0)
  })
  it('is dark at night, with no opening, and when the sun is behind the house', () => {
    expect(now(plan([south]), 180, -1).areaM2).toBe(0)
    expect(now(plan([]), 180, 40).areaM2).toBe(0)
    expect(now(plan([south]), 0, 40).areaM2).toBe(0)
  })
  it('treats an outside door as closed and an inside door as open', () => {
    const rooms: PlanState['rooms'] = [
      { id: 'south', name: 'S', kind: 'living', x: 20, y: 50, w: 60, h: 30, wallHeight: 3 },
      { id: 'north', name: 'N', kind: 'bedroom', x: 20, y: 20, w: 60, h: 30, wallHeight: 3 },
    ]
    const door: Opening = { id: 'd', type: 'door', x: 50, y: 50, rotation: 0, widthM: 1 }
    const tall: Opening = { ...south, sillHeightM: 0, heightM: 2.4 }
    expect(now(plan([{ ...door, y: 80 }], rooms), 180, 25).areaM2).toBe(0)
    const reached = (openings: Opening[]) => now(plan(openings, rooms), 180, 20).rooms.map(item => item.id)
    expect(reached([tall])).toEqual(['south'])
    expect(reached([tall, door])).toContain('north')
  })
  it('keeps a door onto a terrace closed, like any outside door', () => {
    const rooms: PlanState['rooms'] = [
      { id: 'room', name: 'R', kind: 'living', x: 20, y: 20, w: 60, h: 40, wallHeight: 3 },
      { id: 'deck', name: 'Deck', kind: 'terrace', x: 20, y: 60, w: 60, h: 20 },
    ]
    const door: Opening = { id: 'd', type: 'door', x: 50, y: 60, rotation: 0, widthM: 1 }
    expect(now(plan([door], rooms), 180, 25).areaM2).toBe(0)
    expect(now(plan([{ ...south, y: 60 }], rooms), 180, 25).areaM2).toBeGreaterThan(1)
  })
  it('conserves sun: hours summed over the floor equal lit area summed over the day', () => {
    const grid = floorGrid(chinaApartmentPlan)
    const samples = Array.from({ length: 36 }, (_, i) => ({ azimuth: 110 + i * 4, altitude: 35 * Math.sin((i + .5) / 36 * Math.PI), minutes: 15 }))
    const day = floorSunMinutes(grid, samples).reduce((sum, value) => sum + value, 0) * grid.cellM2
    const moments = samples.reduce((sum, sample) => sum + sunnyFloor(grid, floorSunMinutes(grid, [sample]), 1).areaM2 * 15, 0)
    expect(day).toBeGreaterThan(0)
    expect(day).toBeCloseTo(moments, 3)
  })
  it('never lights more floor than there is, on the sample and on a large site', () => {
    for (const p of [chinaApartmentPlan, { ...plan([south]), site: { w: 120, h: 90, unit: 1 } }]) for (const altitude of [1, 5, 60]) {
      const { grid, areaM2 } = now(p, 190, altitude)
      expect(areaM2).toBeLessThanOrEqual(grid.floorM2)
      expect(grid.room.filter(v => v >= 0).length).toBeLessThan(26000)
    }
  })
  it('puts each total in one band', () => {
    expect(sunHourBand(29)).toBeNull()
    expect([30, 60, 120, 240, 600].map(m => sunHourBand(m)!.minutes)).toEqual([30, 60, 120, 240, 240])
  })
})
