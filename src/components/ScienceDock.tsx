import { clockLabel } from '../location/solar'
import React from 'react'
import { ArrowDownRight, ArrowUpRight, CircleHelp, Pause, Play, Sun } from 'lucide-react'
import type { HeatFlowSnapshot } from '../analysis'
import type { SunView } from '../canvas/floorSunCanvas'
import { useSunPlayback } from './useSunPlayback'

function watts(value: number): string {
  const absolute = Math.abs(value)
  return absolute >= 1000 ? `${(absolute / 1000).toFixed(1)} kW` : `${Math.round(absolute)} W`
}

const ignore = () => {}

function seasonName(day: number): string {
  if (day === 355) return 'December solstice'
  if (day === 172) return 'June solstice'
  if (day === 80 || day === 266) return 'Equinox'
  return `Day ${day}`
}

export const ScienceDock = React.memo(function ScienceDock({
  heat,
  directSunM2,
  floorAreaM2,
  hour,
  setHour,
  day,
  year = new Date().getFullYear(),
  setDay,
  outsideC,
  setOutsideC,
  daylight = null,
  playing = false,
  setPlaying = ignore,
  tickHour = ignore,
  cellM = 0.05,
  sunView = 'now',
  setSunView,
  sunnyTwoHoursM2 = null,
  swatches = [],
  variant = 'full',
}: {
  heat: HeatFlowSnapshot
  directSunM2: number
  floorAreaM2: number
  hour: number
  setHour: (hour: number) => void
  day: number
  year?: number
  setDay: (day: number) => void
  outsideC: number
  setOutsideC: (temperature: number) => void
  /** Civil hours the sun is up, or null when it does not rise. */
  daylight?: { from: number; to: number } | null
  playing?: boolean
  setPlaying?: (playing: boolean) => void
  /** Moves the hour without ending playback; `setHour` ends it. */
  tickHour?: (hour: number) => void
  /** Spacing of the traced floor points. */
  cellM?: number
  /** Light at this hour, or hours of sun over the whole day. */
  sunView?: SunView
  setSunView?: (view: SunView) => void
  sunnyTwoHoursM2?: number | null
  swatches?: ReadonlyArray<{ minutes: number; label: string; color: string }>
  /**
   * `full` is the study: the figures, the time and the method together.
   * `time` is the picture's own control — the hour the picture was taken at —
   * and nothing else, because the gallery's job is to show a picture and the
   * figures belong to the view where the sun is studied.
   */
  variant?: 'full' | 'time'
}) {
  const [mobileExpanded, setMobileExpanded] = React.useState(false)
  const entering = heat.mode !== 'heat-out'
  const HeatIcon = entering ? ArrowDownRight : ArrowUpRight
  const wholeDay = sunnyTwoHoursM2 !== null
  const sunM2 = sunnyTwoHoursM2 ?? directSunM2
  const sunPercent = Math.round((sunM2 / Math.max(1, floorAreaM2)) * 100)
  const togglePlay = useSunPlayback({ playing, setPlaying, hour, tickHour, daylight })
  const timeOnly = variant === 'time'

  return (
    <section className={`science-dock ${mobileExpanded ? 'is-mobile-expanded' : ''} ${timeOnly ? 'is-time-only' : ''}`} aria-label={timeOnly ? 'The hour the picture was taken at' : 'Live sun and heat snapshot'}>
      {!timeOnly && (
      <button
        className="science-mobile-toggle"
        type="button"
        aria-expanded={mobileExpanded}
        onClick={() => setMobileExpanded((expanded) => !expanded)}
      >
        {mobileExpanded ? 'Done' : 'Adjust'}
      </button>
      )}
      {!timeOnly && (
      <div className="science-dock-summary">
        <div className="science-metric is-primary">
          <Sun />
          <span><small>{wholeDay ? 'Floor, 2 h+ sun' : 'Sunlit floor now'}</small><strong>{sunM2.toFixed(1)} m² <em>{sunPercent}%</em></strong></span>
        </div>
        {wholeDay ? (
        <figure className="sun-legend">
          <figcaption>Hours of sun, {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(Date.UTC(year, 0, day))}</figcaption>
          <ul>{swatches.map(item => <li key={item.minutes}><i style={{ background: item.color }} />{item.label}</li>)}</ul>
        </figure>
        ) : <>
        <div className={`science-net is-${heat.mode}`}>
          <HeatIcon />
          <span><small>Net right now</small><strong>{watts(heat.netW)} <em>{heat.mode === 'balanced' ? 'balanced' : heat.mode === 'heat-in' ? 'entering' : 'leaving'}</em></strong></span>
        </div>
        <p className="science-breakdown">
          <span><small>Through glass</small><strong>{watts(heat.solarW)} <em>solar</em></strong></span>
          <span><small>Walls + openings</small><strong>{watts(heat.wallW + heat.openingW)} <em>{heat.wallW + heat.openingW >= 0 ? 'in' : 'out'}</em></strong></span>
        </p>
        </>}
        <p className="science-kicker">
          <span className="science-live" />
          Live envelope snapshot
          <small>clear-sky concept model</small>
        </p>
      </div>
      )}

      <div className="science-controls">
        {!timeOnly && setSunView && (
          <button type="button" className="sun-play" disabled={!daylight} aria-pressed={playing}
            title={daylight ? `Sun up ${clockLabel(daylight.from)} to ${clockLabel(daylight.to)}` : 'The sun does not rise on this day'}
            onClick={() => { setSunView('now'); togglePlay() }}>
            {playing ? <Pause /> : <Play />} {playing ? 'Pause' : 'Play day'}
          </button>
        )}
        <label className="sun-scrubber">
          <span><Sun /> {clockLabel(hour)}</span>
          <span className="sun-track">
            <input aria-label="Sun time of day" type="range" min="0" max="24" step="0.25" value={hour} onChange={(event) => setHour(Number(event.target.value))} />
            {daylight && <i aria-hidden="true" style={{ left: `${daylight.from / 24 * 100}%`, right: `${100 - daylight.to / 24 * 100}%` }} />}
          </span>
          <small>{seasonName(day)}</small>
        </label>
        <div className="science-seasons" aria-label="Season presets">
          <button type="button" className={day === 355 ? 'active' : ''} onClick={() => setDay(355)}>Dec</button>
          <button type="button" className={day === 80 ? 'active' : ''} onClick={() => setDay(80)}>Mar</button>
          <button type="button" className={day === 172 ? 'active' : ''} onClick={() => setDay(172)}>Jun</button>
        </div>
        {!timeOnly && setSunView && (
          <div className="science-seasons sun-view" role="group" aria-label="Sun shown on the floor">
            <button type="button" className={sunView === 'now' ? 'active' : ''} aria-pressed={sunView === 'now'} onClick={() => setSunView('now')}>Now</button>
            <button type="button" className={sunView === 'day' ? 'active' : ''} aria-pressed={sunView === 'day'} onClick={() => { setPlaying(false); setSunView('day') }}>Whole day</button>
          </div>
        )}
        {!timeOnly && (
        <label className="outside-temperature">
          Outside
          <input aria-label="Outside air temperature" type="number" min="-30" max="55" value={outsideC} onChange={(event) => setOutsideC(Number(event.target.value))} />
          <span>°C</span>
        </label>
        )}
        {!timeOnly && (
        <details className="science-method">
          <summary aria-label="How the heat snapshot is calculated"><CircleHelp /> Method</summary>
          <div>
            <strong>What this number means</strong>
            <p><b>Transmission:</b> U × area × temperature difference. <b>Sun:</b> 800 W/m² clear-sky beam × glass area × SHGC × angle.</p>
            <p>Inside is held at 26°C. Current assumptions: {heat.exteriorWallM2.toFixed(1)} m² opaque wall, {heat.windowM2.toFixed(1)} m² glass, {heat.doorM2.toFixed(1)} m² doors.</p>
            <p><b>Sun on the floor:</b> traced every {Math.round(cellM * 100)} cm through the drawn walls, windows and open inside doors. Outside doors are closed.</p>
            <p className="science-caveat">Not included: roof, floor, air leaks, clouds, trees, neighbouring buildings, overhangs, furniture shade, people or equipment. Use it to compare moves—not size an AC system.</p>
            <nav aria-label="Method sources">
              <a href="https://www.energy.gov/cmei/femp/purchasing-energy-efficient-residential-windows-doors-and-skylights" target="_blank" rel="noreferrer">DOE · U-factor & SHGC</a>
              <a href="https://github.com/mourner/suncalc" target="_blank" rel="noreferrer">SunCalc · solar position</a>
              <a href="https://www.wbdg.org/resources/natural-ventilation" target="_blank" rel="noreferrer">WBDG · ventilation</a>
            </nav>
          </div>
        </details>
        )}
      </div>
    </section>
  )
})
