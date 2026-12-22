import { describe, expect, it } from 'vitest'
import { daylightHours } from '../location/solar'
import { nextSunHour, playFrom } from './useSunPlayback'

const winter = { from: 6.8, to: 16.9 }
describe('playing a day of sun', () => {
  it('runs forward from sunrise and ends at sunset', () => {
    let hour: number | null = playFrom(2, winter), steps = 0
    expect(hour).toBeGreaterThanOrEqual(winter.from)
    let last = hour
    while ((hour = nextSunHour(last, 1 / 12, winter)) !== null) { expect(hour).toBeGreaterThan(last); last = hour; steps++ }
    expect(last).toBeLessThanOrEqual(winter.to)
    expect(winter.to - last).toBeLessThan(1 / 12 + 1e-9)
    expect(steps).toBeLessThan(150)
  })
  it('continues from a daytime hour and restarts after sunset', () => {
    expect(playFrom(10, winter)).toBe(10)
    expect(playFrom(16.9, winter)).toBeLessThan(7)
  })
  it('knows a normal day, a polar night and a midnight sun', () => {
    const at = (latitude: number, timezone: string, longitude: number) => ({ name: 'x', label: 'x', latitude, longitude, timezone })
    const shanghai = daylightHours(at(31.23, 'Asia/Shanghai', 121.47), 355, 2026)!
    expect(shanghai.from).toBeCloseTo(6.85, 0); expect(shanghai.to).toBeCloseTo(16.9, 0)
    expect(daylightHours(at(69.65, 'Europe/Oslo', 18.96), 355, 2026)).toBeNull()
    expect(daylightHours(at(69.65, 'Europe/Oslo', 18.96), 172, 2026)).toEqual({ from: 0, to: 24 })
    const fairbanks = daylightHours(at(64.84, 'America/Anchorage', -147.72), 172, 2026)!
    expect(fairbanks.from).toBeGreaterThan(2); expect(fairbanks.to).toBe(24)
  })
})
