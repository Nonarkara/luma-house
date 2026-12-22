import { useEffect, useRef } from 'react'

const STEP_H = 1 / 12
const STEP_MS = 80

/** The next hour of a playing day, or null when the sun has set. */
export function nextSunHour(hour: number, step: number, daylight: { from: number; to: number }): number | null {
  const next = Math.round((hour + step) * 12) / 12
  return next > daylight.to ? null : next
}

/** Where a day starts playing: from here if the sun is up, otherwise from sunrise. */
export function playFrom(hour: number, daylight: { from: number; to: number }): number {
  return hour >= daylight.from && hour < daylight.to - 0.25 ? hour : Math.ceil(daylight.from * 12) / 12
}

/**
 * Runs the sun from sunrise to sunset through the same hour the slider sets, so
 * the shadows and the figures move together. The app owns `playing`, so anything
 * else that sets the time or takes a picture can end it. With reduced motion it
 * moves an hour at a time.
 */
export function useSunPlayback({ playing, setPlaying, hour, tickHour, daylight }: {
  playing: boolean; setPlaying: (playing: boolean) => void
  hour: number; tickHour: (hour: number) => void
  daylight: { from: number; to: number } | null
}) {
  const now = useRef(hour)
  now.current = hour
  useEffect(() => {
    if (!playing) return
    if (!daylight) { setPlaying(false); return }
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const timer = window.setInterval(() => {
      const next = nextSunHour(now.current, calm ? 1 : STEP_H, daylight)
      if (next === null) setPlaying(false)
      else tickHour(next)
    }, calm ? 800 : STEP_MS)
    return () => window.clearInterval(timer)
  }, [playing, setPlaying, tickHour, daylight])
  // Leaving the dock leaves the day where it was.
  useEffect(() => () => setPlaying(false), [setPlaying])
  return () => {
    if (!playing && daylight) tickHour(playFrom(now.current, daylight))
    setPlaying(!playing)
  }
}
