import React, { useMemo, useState } from 'react'
import { LampDesk, Layers3, Moon, PanelsTopLeft, Sun } from 'lucide-react'
import { siteOf } from '../plan'
import type { PlanState, RoomKind } from '../types'
import {
  buildMassing,
  massingBounds,
  openingMarkers,
  poly,
  siteFootprint,
  sunDirectionTip,
} from './isometric'

const roofFill: Record<RoomKind, string> = {
  living: '#c8c0ad',
  kitchen: '#b8c4c8',
  bedroom: '#c9b8c4',
  bathroom: '#b0c4c0',
  studio: '#c4b8a8',
  terrace: '#6b7a6e',
}

type ViewId = 'wireframe' | 'interior' | 'joinery' | 'massing' | 'sunlit' | 'night' | 'references'

function MassingFrame({
  plan,
  sun,
  warm,
}: {
  plan: PlanState
  sun: { altitude: number; azimuth: number }
  warm?: boolean
}) {
  const scale = 22
  const boxes = useMemo(() => buildMassing(plan, scale), [plan])
  const bounds = useMemo(() => massingBounds(boxes, 36), [boxes])
  const site = useMemo(() => siteFootprint(scale, siteOf(plan)), [plan])
  const openings = useMemo(() => openingMarkers(plan.openings, scale, siteOf(plan)), [plan])
  const sunTip = useMemo(() => sunDirectionTip(sun.azimuth, sun.altitude, scale, siteOf(plan)), [sun, plan])
  const siteCenter = useMemo(() => ({
    x: site.reduce((s, p) => s + p.x, 0) / site.length,
    y: site.reduce((s, p) => s + p.y, 0) / site.length,
  }), [site])

  return (
    <svg
      className="architectural-render massing-render"
      viewBox={`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`}
      role="img"
      aria-label="Plan-driven isometric rendering"
    >
      <rect
        x={bounds.minX}
        y={bounds.minY}
        width={bounds.width}
        height={bounds.height}
        className={warm ? 'render-sky-warm' : 'render-sky-cool'}
      />
      <polygon points={poly(site)} className="massing-site render-site" />
      {boxes.map((box) => (
        <g key={box.room.id}>
          <polygon points={poly(box.left)} className="massing-face massing-left" />
          <polygon points={poly(box.right)} className="massing-face massing-right" />
          <polygon
            points={poly(box.top)}
            className="massing-face massing-top"
            style={{
              fill: warm ? '#ddd5c2' : roofFill[box.room.kind],
              fillOpacity: box.room.kind === 'terrace' ? 0.4 : 0.85,
            }}
          />
        </g>
      ))}
      {openings.map((marker, index) => (
        <circle
          key={index}
          cx={marker.point.x}
          cy={marker.point.y}
          r={marker.type === 'window' ? 3.6 : 2.6}
          className={marker.type === 'window' ? 'massing-window' : 'massing-door'}
        />
      ))}
      {sunTip && (
        <g className="massing-sun-ray">
          <line x1={siteCenter.x} y1={siteCenter.y} x2={sunTip.x} y2={sunTip.y} />
          <circle cx={sunTip.x} cy={sunTip.y} r={5} />
        </g>
      )}
    </svg>
  )
}

export const RenderGallery = React.memo(function RenderGallery({
  plan,
  sun,
  conceptImages,
  localView,
  localControls,
}: {
  plan: PlanState
  sun: { altitude: number; azimuth: number }
  conceptImages: string[]
  /** The live model. It carries the gallery's one row of controls under it. */
  localView: (bar: React.ReactNode) => React.ReactNode
  localControls: React.ReactNode
  onRequestConcept: () => void
  isRendering: boolean
  quotaLeft: number
}) {
  const views: Array<{ id: ViewId; tab: string; title: string; note: string; icon: typeof Layers3 }> = [
    { id: 'wireframe', tab: 'Your space', title: 'Your space + light', note: 'Interactive · local · no AI call', icon: Layers3 },
    { id: 'massing', tab: 'Massing', title: 'Live 3D massing', note: 'Computed from your drawing', icon: Layers3 },
    { id: 'sunlit', tab: 'Sun diagram', title: 'Sun direction diagram', note: `${sun.altitude.toFixed(0)}° altitude · schematic`, icon: Sun },
    { id: 'references', tab: 'Photo references', title: 'Photo references', note: 'Photos, not your drawing', icon: PanelsTopLeft },
  ]
  const references = [
    { id: 'interior', title: 'South living room', note: 'Custom elm · winter 10:00', icon: PanelsTopLeft },
    { id: 'joinery', title: 'Joinery detail', note: 'Made-to-measure, not flat-pack', icon: LampDesk },
    { id: 'night', title: 'Tea scene', note: '2700 K · L05 at 78%', icon: Moon },
  ]
  const [referenceIndex, setReferenceIndex] = useState(0)
  const reference = references[referenceIndex]
  const [activeIndex, setActiveIndex] = useState(0)
  const active = views[activeIndex]
  const ActiveIcon = active.icon
  const live = active.id === 'wireframe'
  // Every view is on screen as a tab, so there are no previous and next arrows.
  const bar = <>
    <div className="render-navigation" role="group" aria-label="Pictures">
      {views.map((item, index) => <button key={item.id} type="button" title={`${item.title} · ${item.note}`}
        className={index === activeIndex ? 'active' : ''} aria-pressed={index === activeIndex} onClick={() => setActiveIndex(index)}>{item.tab}</button>)}
    </div>
    {live && <div className="render-local-controls">{localControls}</div>}
  </>

  return (
    <div className="render-gallery" aria-label="Plan-driven render gallery">
      <div className={`render-stage ${live ? 'is-local-study' : ''}`}>
        {live && localView(bar)}
        {active.id === 'massing' && <MassingFrame plan={plan} sun={sun} />}
        {active.id === 'sunlit' && <MassingFrame plan={plan} sun={sun} warm />}
        {(active.id === 'massing' || active.id === 'sunlit') && <div className="render-meta">
          <span><ActiveIcon /></span>
          <div>
            <small>View 0{activeIndex + 1}</small>
            <strong>{active.title}</strong>
            <em>{active.note}</em>
          </div>
        </div>}
        {active.id === 'references' && <section className="render-references" aria-label="Photo references">
          <div className="render-reference-choice">
            {references.map((item, index) => {
              const Icon = item.icon
              return <button key={item.id} type="button" className={index === referenceIndex ? 'active' : ''} aria-pressed={index === referenceIndex} onClick={() => setReferenceIndex(index)}>
                <Icon /><span><strong>{item.title}</strong><small>{item.note}</small></span>
              </button>
            })}
            <p><strong>Reference image only.</strong> An authored interior, not a prediction of your plan: it does not change with your rooms, city or sun. Study your actual shadows in “Your space”.</p>
          </div>
          <img className={`concept-hero authored-interior ${reference.id}`} src={conceptImages[0] ?? './assets/shanghai-apartment-concept.png'} alt={`${reference.title} — authored reference, unrelated to the current drawing`} />
        </section>}
      </div>
      {!live && <div className="render-bar">{bar}</div>}
    </div>
  )
})
