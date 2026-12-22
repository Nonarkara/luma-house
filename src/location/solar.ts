import { getPosition, getTimes } from 'suncalc'
import type { ProjectLocation } from '../types'

const formatters = new Map<string, Intl.DateTimeFormat>()
function zoneParts(date: Date, zone: string) {
  let fmt = formatters.get(zone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    if (formatters.size >= 20) formatters.delete(formatters.keys().next().value!)
    formatters.set(zone, fmt)
  }
  const parts = Object.fromEntries(fmt.formatToParts(date).map(p => [p.type, p.value]))
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second)
}

/** Interpret city civil time. A repeated DST hour uses its first occurrence;
 * a skipped hour advances across the gap, which the workspace reports to the user. */
export function localDate(location: ProjectLocation, day: number, hour: number, year = new Date().getFullYear()) {
  const wall = Date.UTC(year, 0, day, 0, Math.round(hour * 60))
  const offsets = [-36, 0, 36].map(hours => {
    const instant = wall + hours * 3600000
    return zoneParts(new Date(instant), location.timezone) - instant
  })
  const candidates = [...new Set(offsets)].map(offset => new Date(wall - offset))
  const exact = candidates.filter(date => zoneParts(date, location.timezone) === wall).sort((a, b) => a.getTime() - b.getTime())
  if (exact[0]) return exact[0]
  // No exact civil instant exists during the spring-forward gap.
  return candidates.filter(date => zoneParts(date, location.timezone) > wall)
    .sort((a, b) => zoneParts(a, location.timezone) - zoneParts(b, location.timezone))[0] ?? candidates[0]
}

export function normalizedCivilHour(location: ProjectLocation, day: number, hour: number, year = new Date().getFullYear()) {
  return (zoneParts(localDate(location, day, hour, year), location.timezone) - Date.UTC(year, 0, day)) / 3600000
}

export function citySunPosition(location: ProjectLocation, day: number, hour: number, year?: number) {
  return getPosition(localDate(location, day, hour, year), location.latitude, location.longitude)
}

/** Sample elapsed time between consecutive local midnights, including DST. */
export function citySunDay(location: ProjectLocation, day: number, year?: number, step = 15) {
  const start = localDate(location, day, 0, year).getTime()
  const end = localDate(location, day + 1, 0, year).getTime()
  const samples = []
  for (let instant = start; instant < end; instant += step * 60_000) {
    const minutes = Math.min(step, (end - instant) / 60_000)
    const date = new Date(instant + minutes * 30_000)
    const hour = new Date(zoneParts(date, location.timezone)).getUTCHours()
    samples.push({ ...getPosition(date, location.latitude, location.longitude), hour, minutes })
  }
  return samples
}

export function citySunTimes(location: ProjectLocation, day: number, year?: number) {
  const noon = localDate(location, day, 12, year)
  const offset = (zoneParts(noon, location.timezone) - noon.getTime()) / 60000
  return getTimes(noon, location.latitude, location.longitude, 0, offset)
}

/**
 * The longest unbroken stretch of civil hours with the sun up; null in polar
 * night. Near the Arctic Circle one date can hold two stretches, because the
 * sun sets after midnight: the day is the long one.
 */
export function daylightHours(location: ProjectLocation, day: number, year = new Date().getFullYear()): { from: number; to: number } | null {
  const midnight = localDate(location, day, 0, year).getTime(), end = localDate(location, day + 1, 0, year).getTime()
  let best: [number, number] | null = null, start: number | null = null
  for (let instant = midnight; instant <= end; instant += 300_000) {
    if (getPosition(new Date(instant), location.latitude, location.longitude).altitude <= 0) { start = null; continue }
    start ??= instant
    if (!best || instant - start > best[1] - best[0]) best = [start, instant]
  }
  if (!best) return null
  const hour = (instant: number) => Math.max(0, Math.min(24, (zoneParts(new Date(instant), location.timezone) - Date.UTC(year, 0, day)) / 3600000))
  return { from: hour(best[0]), to: hour(best[1]) }
}

export function clockLabel(hour: number) {
  const minutes = Math.round(hour * 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
