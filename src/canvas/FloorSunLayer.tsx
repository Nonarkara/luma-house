import { useLayoutEffect, useRef } from 'react'
import type { StudioTheme } from '../design/themes'
import { paintFloorSun, type FloorSun } from './floorSunCanvas'

/** The traced sun, laid over the plan at the plan's own scale. */
export function FloorSunLayer({ sun, theme }: { sun: FloorSun; theme: StudioTheme }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (ref.current) paintFloorSun(ref.current, sun, theme)
  }, [sun, theme])
  return <canvas ref={ref} className="floor-sun-layer" data-view={sun.view} aria-hidden="true" />
}
