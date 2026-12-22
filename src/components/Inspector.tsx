import { clockLabel } from '../location/solar'
import { CityPicker } from './CityPicker'
import type { ProjectLocation } from '../types'
import { openingDimensions } from '../openingGeometry'
import React from 'react'
import {
  ArrowRight,
  Check,
  CircleDollarSign,
  CloudSun,
  Compass,
  Download,
  Flame,
  Grid2X2,
  ImagePlus,
  Layers3,
  BrickWall,
  Leaf,
  Lightbulb,
  PanelLeftClose,
  RotateCcw,
  Sprout,
  Sun,
  ShieldCheck,
  Thermometer,
  Trash2,
  Upload,
  Wind,
  X,
  Zap,
} from 'lucide-react'
import { IconButton, Toggle } from './ui'
import { SizeField } from './SizeField'
import { recalibratePlan, type SizeAxis } from '../canvas/roomSize'
import { formatCurrency, roomAreaFor, siteOf } from '../plan'
import type { CarbonLine } from '../plan'
import {
  apartmentSystems,
  chinaAutomationRules as automationRules,
  chinaLightingChannels as lightingChannels,
  chinaLightingScenes as lightingScenes,
  customInteriorSchedule,
  hygieneChecks,
  preferenceChecks,
} from '../mockups/chinaApartment'
import { buildDesignBrief, type AnalysisResult, type Suggestion, type EnergySimulationResult, type AirQualityReport } from '../analysis'
import { type CodeIssue as StandardsCodeIssue } from '../codes/checkPlan'
import { DEFAULT_THRESHOLDS, getStandard } from '../codes/standards'
import { StandardsBadge } from './StandardsBadge'
import { CodeIssuesPanel } from './CodeIssuesPanel'
import { EnergySimulationCard } from './EnergySimulationCard'
import { VariantThumbnail } from './VariantThumbnail'
import type { CurrencyCode, Opening, PlanState, PlanTool, Room, SiteSpec, WorkspaceMode } from '../types'
import {
  applyClimateResponse as applyClimateResponseFn,
  CLIMATE_RESPONSES,
  DEFAULT_ASSEMBLIES,
  getClimateResponse,
  listResolvedAssemblies,
  resolvePlanAssemblies,
} from '../assemblies/resolve'
import type { ClimateResponseId } from '../assemblies/types'
import type { InteriorBoq } from '../boq/interiorBoq'
import { SunChart } from '../canvas/SunChart'
import { ARCHITECTURAL_STYLE_PRESETS } from '../concept/buildRenderPrompt'

export interface InspectorProps {
  mode: WorkspaceMode
  isAuthoredSample: boolean
  settingsOpen: boolean
  setSettingsOpen: (open: boolean) => void
  inspectorOpen: boolean
  setInspectorOpen: (open: boolean) => void
  plan: PlanState
  commit: (next: PlanState | ((current: PlanState) => PlanState)) => void
  resetPlan: () => void
  sketchUrl: string | null
  setSketchUrl: (url: string | null) => void
  fileInputRef: React.RefObject<HTMLInputElement>
  handleSketch: (event: React.ChangeEvent<HTMLInputElement>) => void
  runConceptRender: () => void
  isRendering: boolean
  quotaLeft: number
  conceptImages: string[]
  room?: Room
  deleteRoom: () => void
  updateRoom: (updates: Partial<Room>) => void
  /**
   * State the room's real width or depth in metres. The parent reads the
   * text, refuses what cannot be drawn, and says why.
   */
  onStateRoomSize?: (axis: SizeAxis, text: string) => boolean
  calibrateRoomFromDimension: (axis: 'w' | 'h', knownMeters: number) => void
  applyVariant: (index: number) => void
  /** Rooms with direct sun at this hour, most first. */
  sunnyRooms: string[]
  sunFloorM2: number
  directSunM2: number
  projectLocation: ProjectLocation
  setProjectLocation: (location: ProjectLocation) => void
  hour: number
  setHour: (hour: number) => void
  day: number
  setDay: (day: number) => void
  setActiveTool: (tool: PlanTool) => void
  budget: { area: number; currency: string; subtotal: number; contingencyRate: number; total: number; items: { label: string; amount: number; quantity: number; unit: string; rate: number }[] }
  carbon: { lines: CarbonLine[]; totalKg: number; kgPerM2: number }
  importProject: (event: React.ChangeEvent<HTMLInputElement>) => void
  exportPlan: () => void
  variants: Array<{ name: string; note: string; rooms: Room[] }>
  snapGrid: boolean
  setSnapGrid: React.Dispatch<React.SetStateAction<boolean>>
  showGrid: boolean
  setShowGrid: React.Dispatch<React.SetStateAction<boolean>>
  climateResult: AnalysisResult
  applySuggestion: (suggestion: Suggestion) => void
  styleKeywords: string
  setStyleKeywords: React.Dispatch<React.SetStateAction<string>>
  site: SiteSpec
  interior: InteriorBoq
  onOpenPresets: () => void
  startBlank: () => void
  runTrace: (event: React.ChangeEvent<HTMLInputElement>) => void
  traceFileInputRef: React.RefObject<HTMLInputElement>
  isTracing: boolean
  selectedOpeningId?: string | null
  updateOpening?: (id: string, updates: Partial<Opening>) => void
  deleteOpening?: (id: string) => void
  currency?: CurrencyCode
  setCurrency?: (code: CurrencyCode) => void
  onPinBaseline?: () => void
  onOpenABComparison?: () => void
  hasBaselinePin?: boolean
  /** New standards-library system (IBC / ASHRAE / ADA / ISO). */
  standardsIssues?: StandardsCodeIssue[]
  onApplyStandardsIssue?: (issue: StandardsCodeIssue) => void
  energySimulation?: EnergySimulationResult
  airQualityReport?: AirQualityReport
}

export const Inspector = React.memo(function Inspector({
  mode,
  isAuthoredSample,
  settingsOpen,
  setSettingsOpen,
  inspectorOpen,
  setInspectorOpen,
  plan,
  commit,
  resetPlan,
  sketchUrl,
  setSketchUrl,
  fileInputRef,
  handleSketch,
  runConceptRender,
  isRendering,
  quotaLeft,
  conceptImages,
  room,
  deleteRoom,
  updateRoom,
  onStateRoomSize,
  calibrateRoomFromDimension,
  applyVariant,
  sunnyRooms,
  sunFloorM2,
  directSunM2,
  projectLocation,
  setProjectLocation,
  hour,
  setHour,
  day,
  setDay,
  setActiveTool,
  budget,
  carbon,
  importProject,
  exportPlan,
  variants,
  snapGrid,
  setSnapGrid,
  showGrid,
  setShowGrid,
  climateResult,
  applySuggestion,
  styleKeywords,
  setStyleKeywords,
  site,
  interior,
  onOpenPresets,
  startBlank,
  traceFileInputRef,
  isTracing,
  selectedOpeningId,
  updateOpening,
  deleteOpening,
  currency = 'CNY',
  setCurrency,
  onPinBaseline,
  onOpenABComparison,
  hasBaselinePin = false,
  standardsIssues = [],
  onApplyStandardsIssue,
  energySimulation,
  airQualityReport,
}: InspectorProps) {


  const [lightingLevels, setLightingLevels] = React.useState<Record<string, number>>(() => ({ ...lightingScenes.Entertain }))
  const [activeLightingScene, setActiveLightingScene] = React.useState('Entertain')
  const importInputRef = React.useRef<HTMLInputElement>(null)
  const [knownWidth, setKnownWidth] = React.useState('')
  const [knownDepth, setKnownDepth] = React.useState('')

  React.useEffect(() => {
    if (!room) {
      setKnownWidth('')
      setKnownDepth('')
      return
    }
    setKnownWidth(((room.w / 100) * site.w).toFixed(1))
    setKnownDepth(((room.h / 100) * site.h).toFixed(1))
  }, [room, site.h, site.w])

  const [calibrationError, setCalibrationError] = React.useState('')
  if (!inspectorOpen) return null

  const directSunPercent = Math.round((100 * directSunM2) / Math.max(1, sunFloorM2))
  const brief = buildDesignBrief(plan, climateResult, styleKeywords)
  const lat = projectLocation.latitude
  const locationLabel = projectLocation.label
  const windows = plan.openings.filter(opening => opening.type === 'window').length
  const doors = plan.openings.length - windows
  const selectedSystems = (['solar', 'insulation', 'climate', 'lighting'] as const).filter(key => plan.systems[key]).length

  const calibrateField = (axis: 'w' | 'h', value: number) => {
    if (!Number.isFinite(value) || value <= 0) return
    const currentSite = siteOf(plan)
    const next = { ...currentSite, [axis]: Math.min(200, value) }
    const calibrated = recalibratePlan(plan, currentSite, { ...next, unit: Math.min(next.unit, next.w, next.h) })
    if (!calibrated) { setCalibrationError('Scale unchanged — a stated room measurement would not fit in that field.'); return }
    setCalibrationError('')
    commit(calibrated)
  }

  const applyBriefItem = (id: 'insulation' | 'digital' | 'solar') => {
    commit((current) => ({
      ...current,
      systems: {
        ...current.systems,
        ...(id === 'insulation' ? { insulation: true } : {}),
        ...(id === 'digital' ? { lighting: true, climate: true } : {}),
        ...(id === 'solar' ? { solar: true } : {}),
      },
    }))
  }

  return (
    <aside className={`inspector${!settingsOpen && mode === 'plan' ? ' inspector--plan' : ''}`}>
      <div className="inspector-head">
        <div>
          {(settingsOpen || mode !== 'plan') && <p className="eyebrow">{settingsOpen ? 'workspace' : mode}</p>}
          <h2>
            {settingsOpen
              ? 'Settings'
              : mode === 'plan'
                ? 'Plan properties'
                : mode === 'light'
                  ? `${projectLocation.name} sun study`
                  : mode === 'wellbeing'
                    ? 'Living logic'
                    : mode === 'climate'
                      ? 'Advice & climate'
                      : mode === 'systems'
                        ? 'Intelligent space'
                        : 'Detailed fit-out BOQ'}
          </h2>
        </div>
        <IconButton label="Collapse inspector" onClick={() => setInspectorOpen(false)}>
          <X />
        </IconButton>
      </div>

      {settingsOpen && (
        <div className="inspector-content">
          <section className="panel-section" style={{ borderTop: 0, paddingTop: 0 }}>
            <div className="system-row">
              <span className="system-icon"><Grid2X2 /></span>
              <div><strong>Snap to grid</strong><small>1% steps while dragging</small></div>
              <span />
              <Toggle label="Snap to grid" checked={snapGrid} onChange={() => setSnapGrid((value) => !value)} />
            </div>
            <div className="system-row">
              <span className="system-icon"><Layers3 /></span>
              <div><strong>Show grid</strong><small>Site module lines</small></div>
              <span />
              <Toggle label="Show grid" checked={showGrid} onChange={() => setShowGrid((value) => !value)} />
            </div>
            <button className="button secondary full" type="button" onClick={resetPlan}>
              <RotateCcw /> Load the sample apartment
            </button>
            <input ref={importInputRef} type="file" accept="application/json,.json" onChange={importProject} hidden />
            <button className="button secondary full" type="button" onClick={() => importInputRef.current?.click()}>
              <Upload /> Import project JSON
            </button>
            <button className="button dark full" type="button" onClick={() => setSettingsOpen(false)}>
              Back to {mode}
            </button>
          </section>
        </div>
      )}

      {!settingsOpen && mode === 'plan' && (
        <div className="inspector-content">
          {standardsIssues.length > 0 && (
            <section className="panel-section">
              <div className="section-title">
                <div>
                  <p className="eyebrow">Code check</p>
                  <h3>Building standards</h3>
                </div>
              </div>
              <CodeIssuesPanel issues={standardsIssues} rooms={plan.rooms} onApply={onApplyStandardsIssue} />
            </section>
          )}
          <section className="scale-calibration">
            <div>
              <h3>Drawing field · m</h3>
            </div>
            <div className="calibration-fields">
              <label>Width <span><input aria-label="Drawing field width in meters" type="number" min="1" max="200" step="0.1" value={site.w} onChange={(event) => calibrateField('w', Number(event.target.value))} /> m</span></label>
              <label>Depth <span><input aria-label="Drawing field depth in meters" type="number" min="1" max="200" step="0.1" value={site.h} onChange={(event) => calibrateField('h', Number(event.target.value))} /> m</span></label>
            </div>
            {calibrationError && <p role="alert">{calibrationError}</p>}
          </section>
          <section className="upload-card">
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleSketch} hidden />
            {sketchUrl ? (
              <img src={sketchUrl} alt="Uploaded house plan sketch" />
            ) : (
              <div className="upload-icon"><ImagePlus /></div>
            )}
            <div>
              <h3>{sketchUrl ? 'Underlay active' : 'Upload a plan to trace'}</h3>
              <p>Upload an existing plan photo and let AI read the rooms — or use it as a manual tracing underlay.</p>
            </div>

            <button
              className="button primary full"
              type="button"
              onClick={() => traceFileInputRef.current?.click()}
              disabled={isTracing || quotaLeft <= 0}
            >
              {isTracing ? (<><RotateCcw className="spin" /> AI reading plan…</>) : (<><ImagePlus /> Trace with AI</>)}
            </button>
            <button className="button secondary full" type="button" onClick={() => fileInputRef.current?.click()}>
              <Upload /> Manual underlay
            </button>
            {sketchUrl && (
              <button className="text-button" type="button" onClick={() => setSketchUrl(null)}>
                Remove underlay
              </button>
            )}
            <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
              <button className="text-button" type="button" onClick={onOpenPresets} style={{ flex: 1.2, color: 'var(--accent-primary)', fontWeight: 600 }}>★ Load layout preset</button>
              <button className="text-button" type="button" onClick={startBlank} style={{ flex: 1 }}>Blank canvas</button>
              <button className="text-button" type="button" onClick={resetPlan} style={{ flex: 1 }}>Sample</button>
            </div>
            <p className="legal-note" style={{ marginTop: 4 }}>AI trace is a draft — verify walls and openings before costing.</p>
          </section>

          <section className="panel-section">
            <div className="section-title">
              <h3>Optional AI illustration</h3>
              <span className="badge">{quotaLeft} left</span>
            </div>
            <p className="section-intro">Spatial and Renders build your geometry locally. Use this optional API only when you want a separate style illustration.</p>
            
            <div className="style-preset-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px', marginBottom: '10px' }}>
              {ARCHITECTURAL_STYLE_PRESETS.map((preset) => {
                const isSelected = styleKeywords.toLowerCase().includes(preset.name.toLowerCase()) || styleKeywords === preset.keywords
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`style-preset-btn ${isSelected ? 'active' : ''}`}
                    onClick={() => setStyleKeywords(preset.keywords)}
                    style={{
                      textAlign: 'left',
                      padding: '6px 8px',
                      fontSize: '11px',
                      borderRadius: 0,
                      border: isSelected ? '1px solid var(--accent-primary, #f59e0b)' : '1px solid var(--border)',
                      background: isSelected ? 'var(--studio-selection)' : 'var(--studio-sheet)',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                    }}
                  >
                    <span style={{ fontWeight: 600, color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)' }}>{preset.name}</span>
                    <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{preset.category}</span>
                  </button>
                )
              })}
            </div>

            <label className="field-label" style={{ marginBottom: 12 }}>
              Active style & prompt keywords
              <input
                type="text"
                placeholder="e.g. cozy tropical cabin, warm wood, minimalist"
                value={styleKeywords}
                onChange={(e) => setStyleKeywords(e.target.value)}
                style={{ width: '100%', marginTop: 4 }}
              />
            </label>
            <button
              className="button primary full"
              type="button"
              onClick={() => runConceptRender()}
              disabled={isRendering || quotaLeft <= 0}
            >
              {isRendering ? (
                <><RotateCcw className="spin" /> Rendering…</>
              ) : (
                <><ImagePlus /> Generate AI illustration</>
              )}
            </button>
            {conceptImages[0] && (
              <figure className="concept-preview">
                <img src={conceptImages[0]} alt="Latest concept visualization" />
                <figcaption>Latest concept · {conceptImages.length} saved today</figcaption>
              </figure>
            )}
          </section>

          {room && (
            <section className="panel-section room-calibration-section">
              <div className="section-title">
                <h3>Selected room</h3>
                <IconButton label="Delete room" onClick={deleteRoom}><Trash2 /></IconButton>
              </div>

              <label className="field-label room-name-field">
                Name
                <input value={room.name} onChange={(event) => updateRoom({ name: event.target.value })} />
              </label>
              <div className="split-fields">
                <label className="field-label">
                  Width <SizeField room={room} axis="w" site={site} onState={onStateRoomSize} /><span>m</span>
                </label>
                <label className="field-label">
                  Depth <SizeField room={room} axis="h" site={site} onState={onStateRoomSize} /><span>m</span>
                </label>
              </div>
              <label className="field-label room-height-field">
                Height
                <input
                  aria-label="Ceiling / Wall Height"
                  type="number"
                  step="0.1"
                  min="2.0"
                  max="6.0"
                  value={room.wallHeight ?? 2.5}
                  onChange={(e) => updateRoom({ wallHeight: Number(e.target.value) })}
                />
              </label>
              <details className="calibration-disclosure">
                <summary>Calibrate from a known length</summary>
                <div className="known-dimension-calibration">
                <small>Scale the sketch from this room. Stated dimensions stay fixed.</small>
                <label>
                  <span>Width</span>
                  <span className="dimension-entry"><input aria-label="Known room width in meters" type="number" min="0.5" max="100" step="0.1" value={knownWidth} onChange={(event) => setKnownWidth(event.target.value)} /> m</span>
                  <button type="button" onClick={() => calibrateRoomFromDimension('w', Number(knownWidth))} disabled={!Number.isFinite(Number(knownWidth)) || Number(knownWidth) <= 0}>Use width</button>
                </label>
                <label>
                  <span>Depth</span>
                  <span className="dimension-entry"><input aria-label="Known room depth in meters" type="number" min="0.5" max="100" step="0.1" value={knownDepth} onChange={(event) => setKnownDepth(event.target.value)} /> m</span>
                  <button type="button" onClick={() => calibrateRoomFromDimension('h', Number(knownDepth))} disabled={!Number.isFinite(Number(knownDepth)) || Number(knownDepth) <= 0}>Use depth</button>
                </label>
                </div>
              </details>
              {(() => {
                const widthM = (room.w / 100) * site.w
                const depthM = (room.h / 100) * site.h
                const ceilingM = room.wallHeight ?? 2.5
                const areaM2 = roomAreaFor(room, site)
                const volumeM3 = areaM2 * ceilingM
                const perimeterM = 2 * (widthM + depthM)
                // Room's issue severities for the standards tags.
                const issuesForRoom = standardsIssues.filter((i) => i.roomId === room.id)
                const worstSev: 'info' | 'warning' | 'critical' = issuesForRoom.some((i) => i.severity === 'critical')
                  ? 'critical'
                  : issuesForRoom.some((i) => i.severity === 'warning')
                    ? 'warning'
                    : 'info'
                const areaPasses = areaM2 >= DEFAULT_THRESHOLDS.minHabitableAreaM2
                const ceilingPasses = ceilingM >= DEFAULT_THRESHOLDS.minCeilingHeightM
                const areaRef = getStandard('IRC-2021-R304.1')
                const ceilingRef = getStandard('IRC-2021-R305.1')
                return (
                  <>
                    <div className="room-data-primary">
                      <span className="room-data-number">{areaM2.toFixed(1)}</span>
                      <span className="room-data-unit">m²</span>
                      <StandardsBadge
                        codeRef={areaRef?.ref ?? 'IRC R304.1'}
                        severity={areaPasses ? 'info' : worstSev}
                        name={areaRef?.name}
                        inline
                      />
                    </div>
                    <div className="room-data-secondary">
                      <div className="room-data-cell">
                        <span className="room-data-cell-label">Width</span>
                        <span className="room-data-cell-value">{widthM.toFixed(2)} m</span>
                      </div>
                      <div className="room-data-cell">
                        <span className="room-data-cell-label">Depth</span>
                        <span className="room-data-cell-value">{depthM.toFixed(2)} m</span>
                      </div>
                      <div className="room-data-cell">
                        <span className="room-data-cell-label">Ceiling</span>
                        <span className="room-data-cell-value">
                          {ceilingM.toFixed(2)} m
                          {' '}
                          <StandardsBadge
                            codeRef={ceilingRef?.ref ?? 'IRC R305.1'}
                            severity={ceilingPasses ? 'info' : worstSev}
                            name={ceilingRef?.name}
                            inline
                          />
                        </span>
                      </div>
                      <div className="room-data-cell">
                        <span className="room-data-cell-label">Volume</span>
                        <span className="room-data-cell-value">{volumeM3.toFixed(1)} m³</span>
                      </div>
                      <div className="room-data-cell">
                        <span className="room-data-cell-label">Perimeter</span>
                        <span className="room-data-cell-value">{perimeterM.toFixed(1)} m</span>
                      </div>
                    </div>
                  </>
                )
              })()}
            </section>
          )}

          {selectedOpeningId && (() => {
            const op = plan.openings.find((o) => o.id === selectedOpeningId)
            if (!op) return null
            return (
              <section className="panel-section">
                <div className="section-title">
                  <h3>Selected {op.type === 'window' ? 'Window' : 'Door'}</h3>
                  <IconButton label="Delete opening" onClick={() => deleteOpening?.(op.id)}><Trash2 /></IconButton>
                </div>
                <div className="split-fields">
                  <label className="field-label">
                    Width <input type="number" step="0.1" min="0.4" max="6.0" value={op.widthM ?? (op.type === 'window' ? 1.6 : 0.9)} onChange={(e) => updateOpening?.(op.id, { widthM: Number(e.target.value) })} /><span>m</span>
                  </label>
                  <label className="field-label">
                    Height <input type="number" step="0.1" min="0.4" max="3.5" value={openingDimensions(op).height} onChange={(e) => updateOpening?.(op.id, { heightM: Number(e.target.value) })} /><span>m</span>
                  </label>
                </div>
                {op.type === 'window' && (
                  <>
                    <div className="split-fields">
                      <label className="field-label">
                        Sill <input type="number" step="0.1" min="0" max="2.5" value={op.sillHeightM ?? 0.9} onChange={(e) => updateOpening?.(op.id, { sillHeightM: Number(e.target.value) })} /><span>m</span>
                      </label>
                      <label className="field-label">
                        Head <input type="number" step="0.1" min="0.5" max="4.0" value={openingDimensions(op).head} onChange={(e) => updateOpening?.(op.id, { headHeightM: Number(e.target.value) })} /><span>m</span>
                      </label>
                    </div>
                    <label className="field-label">
                      Glazing Specs
                      <select
                        value={op.shgc ?? 0.65}
                        onChange={(e) => updateOpening?.(op.id, { shgc: Number(e.target.value), vlt: Number(e.target.value) > 0.5 ? 0.75 : 0.65 })}
                      >
                        <option value="0.65">Clear Double Glass (SHGC 0.65, VLT 75%)</option>
                        <option value="0.35">Low-E Solar Control (SHGC 0.35, VLT 65%)</option>
                      </select>
                    </label>
                  </>
                )}
              </section>
            )
          })()}


          {variants.length > 0 && <section className="panel-section">
            <div className="section-title">
              <div>
                <p className="eyebrow">Generated directions</p>
                <h3>Pick a starting layout</h3>
              </div>
            </div>
            <div className="variant-grid">
              {variants.map((variant, index) => (
                <button
                  key={variant.name}
                  type="button"
                  className="variant-card"
                  onClick={() => applyVariant(index)}
                >
                  <VariantThumbnail rooms={variant.rooms} />
                  <strong>{variant.name}</strong>
                  <small>{variant.note}</small>
                </button>
              ))}
            </div>
          </section>}
        </div>
      )}

      {!settingsOpen && mode === 'light' && (
        <div className="inspector-content">
          <section className="score-card light-card">
            <div className="score-ring" style={{ '--score': `${directSunPercent * 3.6}deg` } as React.CSSProperties}>
              <strong>{directSunPercent}</strong><span>% of floor</span>
            </div>
            <div>
              <p className="eyebrow">Direct sun now</p>
              <h3>≈ {directSunM2.toFixed(1)} m² in direct light</h3>
              <p>Traced through the drawn windows and walls at this hour. Furniture, neighbours and diffuse light not included.</p>
            </div>
          </section>
          <SunChart location={projectLocation} latitude={lat} day={day} hour={hour} locationLabel={locationLabel} />
          <section className="panel-section">
            <CityPicker location={projectLocation} onChange={setProjectLocation} />
            <label className="range-label">
              <span><strong>Time of day</strong><b>{clockLabel(hour)}</b></span>
              <input aria-label="Inspector sun time" type="range" min="0" max="24" step="0.25" value={hour} onChange={(event) => setHour(Number(event.target.value))} />
            </label>
            <div className="season-buttons" aria-label="Season presets">
              <button type="button" className={day === 355 ? 'active' : ''} onClick={() => setDay(355)}>December solstice</button>
              <button type="button" className={day === 80 ? 'active' : ''} onClick={() => setDay(80)}>Equinox</button>
              <button type="button" className={day === 172 ? 'active' : ''} onClick={() => setDay(172)}>June solstice</button>
            </div>
            <label className="range-label">
              <span><strong>Day of year</strong><b>{day}</b></span>
              <input type="range" min="1" max="365" value={day} onChange={(event) => setDay(Number(event.target.value))} />
            </label>
          </section>
          {isAuthoredSample ? <section className="panel-section lighting-schedule">
            <div className="section-title">
              <div><p className="eyebrow">Control schedule</p><h3>Six lighting channels</h3></div>
              <span className="badge">{lightingChannels.reduce((sum, channel) => sum + channel.loadWatts, 0)} W</span>
            </div>
            <div className="scene-buttons" aria-label="Lighting scenes">
              {Object.entries(lightingScenes).map(([scene, levels]) => (
                <button
                  key={scene}
                  type="button"
                  className={activeLightingScene === scene ? 'active' : ''}
                  onClick={() => { setActiveLightingScene(scene); setLightingLevels(levels) }}
                >
                  {scene}
                </button>
              ))}
            </div>
            <div className="channel-list">
              {lightingChannels.map((channel) => (
                <label key={channel.id} className="channel-row">
                  <span className="channel-code">{channel.circuit}</span>
                  <span><strong>{channel.name}</strong><small>{channel.zone} · {channel.loadWatts} W · {channel.control}</small></span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={lightingLevels[channel.id] ?? 0}
                    onChange={(event) => { setActiveLightingScene('Custom'); setLightingLevels((levels) => ({ ...levels, [channel.id]: Number(event.target.value) })) }}
                    aria-label={`${channel.name} level`}
                  />
                  <b>{lightingLevels[channel.id] ?? 0}%</b>
                </label>
              ))}
            </div>
          </section> : (
            <section className="panel-section">
              <div className="section-title">
                <div><p className="eyebrow">Electrical brief</p><h3>Lighting circuits not specified</h3></div>
                <span className="badge">Not modeled</span>
              </div>
              <p className="section-intro">The sun study uses the windows you drew. Add a verified fixture and circuit schedule before claiming electric-light loads, scenes, or controls.</p>
            </section>
          )}
          <section className="insight-card">
            <CloudSun />
            <div>
              {sunnyRooms.length > 0 ? (
                <>
                  <strong>Sun reaches {sunnyRooms.join(', ')}</strong>
                  <p>Drag windows or change the hour to move the light.</p>
                </>
              ) : (
                <>
                  <strong>No direct sun right now</strong>
                  <p>The sun is below the horizon or no window faces it. Try another hour.</p>
                </>
              )}
            </div>
          </section>
          <p className="legal-note">Solar position uses {locationLabel} and local civil time. This interactive model is a design study; a formal sunlight report requires approved analysis software, surrounding obstructions, and local professional sign-off.</p>
          <section className="panel-section">
            <div className="section-title">
              <h3>Openings</h3>
              <span className="badge">{plan.openings.length}</span>
            </div>
            <button className="button secondary full" type="button" onClick={() => setActiveTool('window')}>
              <PanelLeftClose /> Place a window
            </button>
          </section>
        </div>
      )}

      {!settingsOpen && mode === 'wellbeing' && (
        <div className="inspector-content">
          {isAuthoredSample ? <>
            <section className="wellbeing-hero">
            <span><Compass /></span>
            <div>
              <p className="eyebrow">Resident preference overlay</p>
              <h3>South-facing, calm and legible</h3>
              <p>Feng Shui is treated here as a cultural and personal design brief—not as medical or building-science evidence.</p>
            </div>
            </section>

          <section className="panel-section check-schedule">
            <div className="section-title"><div><p className="eyebrow">Feng Shui brief</p><h3>Five preference checks</h3></div><span className="badge">5 / 5</span></div>
            {preferenceChecks.map((item) => (
              <article className="check-row" key={item.title}>
                <Check />
                <div><strong>{item.title}</strong><p>{item.detail}</p><small>{item.status}</small></div>
              </article>
            ))}
          </section>

          <section className="panel-section check-schedule hygiene-schedule">
            <div className="section-title"><div><p className="eyebrow">Hygiene engineering</p><h3>Five technical controls</h3></div><span className="badge">GB/T brief</span></div>
            {hygieneChecks.map((item) => (
              <article className="check-row" key={item.title}>
                <ShieldCheck />
                <div><strong>{item.title}</strong><p>{item.detail}</p></div>
              </article>
            ))}
          </section>

          <section className="panel-section interior-schedule">
            <div className="section-title"><div><p className="eyebrow">Made for this plan</p><h3>Custom interior schedule</h3></div><span className="badge">No flat-pack</span></div>
            {customInteriorSchedule.map((item) => (
              <article key={item.zone}>
                <span>{item.zone}</span>
                <div><strong>{item.element}</strong><p>{item.specification}</p></div>
              </article>
            ))}
          </section>

          </> : <>
            <section className="wellbeing-hero">
              <span><Compass /></span>
              <div>
                <p className="eyebrow">Evidence from this drawing</p>
                <h3>{plan.rooms.length} room{plan.rooms.length === 1 ? '' : 's'} · {plan.openings.length} opening{plan.openings.length === 1 ? '' : 's'}</h3>
                <p>This panel reports what is modeled. It does not infer a resident’s culture, preferences, routines, or installed equipment.</p>
              </div>
            </section>
            <section className="panel-section check-schedule">
              <div className="section-title"><div><p className="eyebrow">Current evidence</p><h3>Living brief inputs</h3></div><span className="badge">Measured</span></div>
              <article className="check-row">
                <Check />
                <div><strong>Plan geometry</strong><p>{plan.rooms.length} measured room{plan.rooms.length === 1 ? '' : 's'} on a {site.w.toFixed(1)} × {site.h.toFixed(1)} m site field.</p><small>{plan.rooms.length > 0 ? 'MODELED' : 'NOT DRAWN'}</small></div>
              </article>
              <article className="check-row">
                <Check />
                <div><strong>Openings</strong><p>{windows} {windows === 1 ? 'window' : 'windows'} and {doors} {doors === 1 ? 'door' : 'doors'} are placed. Performance depends on dimensions, operability, and context.</p><small>{plan.openings.length > 0 ? 'MODELED' : 'NOT DRAWN'}</small></div>
              </article>
              <article className="check-row">
                <Check />
                <div><strong>Furniture and use</strong><p>{plan.furniture.length} {plan.furniture.length === 1 ? 'furniture item' : 'furniture items'} placed. Room names and furniture are evidence for circulation checks—not proof of daily routines.</p><small>{plan.furniture.length > 0 ? 'MODELED' : 'NOT SPECIFIED'}</small></div>
              </article>
              <article className="check-row">
                <Check />
                <div><strong>Resident preferences</strong><p>No resident interview or preference brief is attached to this drawing.</p><small>NOT RECORDED</small></div>
              </article>
            </section>
          </>}

          <p className="legal-note">Cultural checks require discussion with the resident. Hygiene, ventilation, electrical and fire requirements require local professional verification.</p>
        </div>
      )}

      {!settingsOpen && mode === 'climate' && (
        <div className="inspector-content">
          {energySimulation && <EnergySimulationCard energy={energySimulation} airQuality={airQualityReport} />}
          <section className="score-card climate-card">
            <div className="climate-overall">
              <strong>{climateResult.scores.overall}</strong>
              <span>overall</span>
            </div>
            <div className="climate-scores">
              <div><Wind /><strong>{climateResult.scores.ventilation}</strong><span>Ventilation</span></div>
              <div><Sun /><strong>{climateResult.scores.solarGain}</strong><span>Solar balance</span></div>
              <div><Leaf /><strong>{climateResult.scores.shade}</strong><span>Shade</span></div>
            </div>
          </section>

          <section className="design-brief">
            <p className="eyebrow">Design advice</p>
            <h3>{brief.headline}</h3>
            <p className="section-intro">{brief.summary}</p>
            <div className="brief-meta">
              <span>If you take the recommended stack: <strong>−{brief.projectedSavingsPct}%</strong> energy</span>
              <span>Concept score <strong>{climateResult.scores.overall}/100</strong></span>
            </div>
            {brief.items.map((item) => {
              const canApply = item.id === 'insulation' || item.id === 'digital' || item.id === 'solar'
              return (
                <article key={item.id} className={`brief-item ${item.active ? 'is-active' : ''} ${item.recommended ? 'is-recommended' : ''}`}>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.body}</p>
                    {item.energyDeltaPct > 0 && !item.active && <small>≈−{item.energyDeltaPct}% modeled energy</small>}
                  </div>
                  {!item.active && item.recommended && canApply && (
                    <button
                      type="button"
                      className="button primary small"
                      onClick={() => {
                        if (item.id === 'insulation' || item.id === 'digital' || item.id === 'solar') {
                          applyBriefItem(item.id)
                        }
                      }}
                    >
                      Add <ArrowRight />
                    </button>
                  )}
                  {item.active && <span className="brief-done"><Check /> On</span>}
                </article>
              )
            })}
          </section>

          <p className="section-intro">
            Directional model from wall orientation, daily sun exposure, and cross-ventilation at{' '}
            <strong>{climateResult.location}</strong>. Annual overheating samples one day per month, 07:00–19:00.
            Not a substitute for EnergyPlus — but the hot room shows up fast.
          </p>

          <section className="panel-section">
            <div className="section-title">
              <div>
                <p className="eyebrow">Climate response</p>
                <h3>Pick a starting point for the latitude</h3>
              </div>
            </div>
            {(() => {
              const currentId = plan.assemblies?.climateResponseId ?? 'tropical-humid'
              const current = getClimateResponse(currentId)
              return (
                <>
                  <label className="field-label">
                    Response
                    <select
                      value={currentId}
                      onChange={(e) => {
                        const id = e.target.value as ClimateResponseId
                        commit((planState) => ({
                          ...planState,
                          assemblies: applyClimateResponseFn(planState.assemblies ?? DEFAULT_ASSEMBLIES, id),
                        }))
                      }}
                    >
                      {CLIMATE_RESPONSES.map((r) => (
                        <option key={r.id} value={r.id}>{r.label}</option>
                      ))}
                    </select>
                  </label>
                  <p className="section-intro">{current.description}</p>
                  <p className="design-note"><strong>Principle:</strong> {current.defaults.principle}</p>
                  <p className="design-note"><strong>Ventilation:</strong> {current.defaults.ventilationStrategy}</p>
                  <p className="design-note"><strong>Eave depth:</strong> {current.defaults.recommendedEaveDepthM.toFixed(1)} m on south + west</p>
                  <ul className="design-notes-list">
                    {current.designNotes.map((note, i) => <li key={i}>{note}</li>)}
                  </ul>
                </>
              )
            })()}
          </section>

          <section className="panel-section">
            <div className="section-title">
              <div>
                <p className="eyebrow">Envelope assemblies</p>
                <h3>Walls, roof, floor — by layer, not by toggle</h3>
              </div>
            </div>
            {(() => {
              const resolved = resolvePlanAssemblies(plan.assemblies ?? DEFAULT_ASSEMBLIES)
              const items: Array<{ key: 'wall' | 'roof' | 'floor'; label: string; icon: typeof BrickWall }> = [
                { key: 'wall', label: 'Wall', icon: BrickWall },
                { key: 'roof', label: 'Roof', icon: Layers3 },
                { key: 'floor', label: 'Floor', icon: Sprout },
              ]
              const presets = listResolvedAssemblies('wall').concat(
                listResolvedAssemblies('roof'),
                listResolvedAssemblies('floor'),
              )
              return items.map(({ key, label, icon: Icon }) => {
                const r = resolved[key]
                return (
                  <details key={key} className="assembly-card">
                    <summary>
                      <span className="assembly-icon"><Icon /></span>
                      <div className="assembly-head">
                        <strong>{label}: {r.assembly.label}</strong>
                        <div className="assembly-stats">
                          <span><strong>R-{r.totalRValue.toFixed(1)}</strong></span>
                          <span>U {r.uValue.toFixed(2)} W/m²·K</span>
                          <span>{r.totalThicknessMm} mm</span>
                          <span>{r.embodiedCarbonKgPerM2.toFixed(0)} kgCO₂e/m²</span>
                        </div>
                      </div>
                    </summary>
                    <p className="assembly-principle">{r.assembly.principle}</p>
                    <ul className="assembly-layers">
                      {r.assembly.layers.map((l, i) => (
                        <li key={`${l.materialId}-${i}`}>
                          <span>{l.thicknessMm} mm</span>
                          <span>{l.materialId}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="assembly-swap">
                      <span>Swap to:</span>
                      {presets.filter((p) => p.assembly.kind === key && p.assembly.id !== r.assembly.id).map((p) => (
                        <button
                          key={p.assembly.id}
                          type="button"
                          className="button secondary small"
                          onClick={() => {
                            commit((planState) => ({
                              ...planState,
                              assemblies: {
                                ...(planState.assemblies ?? DEFAULT_ASSEMBLIES),
                                [key]: p.assembly.id,
                              },
                            }))
                          }}
                        >
                          {p.assembly.label} · R-{p.totalRValue.toFixed(1)}
                        </button>
                      ))}
                    </div>
                  </details>
                )
              })
            })()}
          </section>

          <section className="panel-section">
            <div className="section-title"><h3>Room diagnostics</h3></div>
            {climateResult.rooms.map((rc) => {
              const sevLabel =
                rc.severity >= 3 ? 'Critical' : rc.severity === 2 ? 'Recommended' : rc.severity === 1 ? 'Nice-to-have' : 'Comfortable'
              const sevClass = rc.severity >= 3 ? 'sev-3' : rc.severity === 2 ? 'sev-2' : rc.severity === 1 ? 'sev-1' : 'sev-0'
              return (
                <div key={rc.room.id} className={`climate-room ${sevClass}`}>
                  <div className="climate-room-head">
                    <strong>{rc.room.name}</strong>
                    <span className={`sev-badge ${sevClass}`}>{sevLabel}</span>
                  </div>
                  <div className="climate-room-stats">
                    <span><Thermometer /> {rc.peakIndoorC.toFixed(0)}°C peak</span>
                    <span><Zap /> +{rc.deltaC.toFixed(1)}°C over outdoor</span>
                    <span><Wind /> {Math.round(rc.crossVentilation * 100)}% vent</span>
                    <span className={rc.overheatingHours > 0 ? 'overheat-stat' : ''}>
                      <Flame /> {rc.overheatingHours > 0 ? `${rc.overheatingHours} h/yr >30°C` : 'No overheating'}
                    </span>
                  </div>
                  <small>{rc.ventilationNote}</small>
                  {(() => {
                    const issuesForRoom = standardsIssues.filter((i) => i.roomId === rc.room.id)
                    if (issuesForRoom.length === 0) return null
                    const seen = new Set<string>()
                    const tags: Array<{ ref: string; sev: 'info' | 'warning' | 'critical'; name: string }> = []
                    for (const issue of issuesForRoom) {
                      if (seen.has(issue.ref)) continue
                      seen.add(issue.ref)
                      tags.push({
                        ref: issue.ref.replace(/^IBC-/, 'IBC ').replace(/^ASHRAE-/, 'ASHRAE ').replace(/^ADA-/, 'ADA ').replace(/^ISO-/, 'ISO '),
                        sev: issue.severity,
                        name: issue.name,
                      })
                    }
                    return (
                      <div className="climate-room-standards">
                        {tags.map((t) => (
                          <StandardsBadge
                            key={t.ref}
                            codeRef={t.ref}
                            severity={t.sev}
                            name={t.name}
                            inline
                          />
                        ))}
                      </div>
                    )
                  })()}
                </div>
              )
            })}
          </section>

          <section className="panel-section">
            <div className="section-title">
              <h3>Suggestions</h3>
              <span className="badge">{climateResult.suggestions.length}</span>
            </div>
            {climateResult.suggestions.length === 0 && (
              <p className="section-intro">No critical issues detected — a solid passive starting point.</p>
            )}
            {climateResult.suggestions.map((suggestion, index) => {
              const icon =
                suggestion.kind === 'ventilation' ? <Wind /> :
                  suggestion.kind === 'shading' ? <Sun /> :
                    suggestion.kind === 'insulation' ? <Thermometer /> :
                      suggestion.kind === 'orientation' ? <Leaf /> :
                        <Lightbulb />
              const sevClass = suggestion.severity === 3 ? 'sev-3' : suggestion.severity === 2 ? 'sev-2' : 'sev-1'
              const roomName = suggestion.roomId ? plan.rooms.find((r) => r.id === suggestion.roomId)?.name : null
              return (
                <div key={`${suggestion.title}-${index}`} className={`suggestion-card ${sevClass}`}>
                  <span className="suggestion-icon">{icon}</span>
                  <div>
                    <strong>{suggestion.title}</strong>
                    <p>{suggestion.body}</p>
                    {roomName && <small>Room: {roomName}</small>}
                  </div>
                  {suggestion.action && (
                    <button type="button" className="button primary small" onClick={() => applySuggestion(suggestion)}>
                      Apply <ArrowRight />
                    </button>
                  )}
                </div>
              )
            })}
          </section>
        </div>
      )}

      {!settingsOpen && mode === 'systems' && (
        <div className="inspector-content">
          <section className="energy-hero">
            <div>
              <p className="eyebrow">{isAuthoredSample ? 'Authored design allowance' : 'Selected assumptions'}</p>
              <strong>{isAuthoredSample ? '4 / 4' : `${selectedSystems} / 4`}</strong>
              <span>{isAuthoredSample ? 'sample systems coordinated' : 'concept options active'}</span>
            </div>
            <div className="energy-bars"><i /><i /><i /><i /><i /></div>
          </section>
          <p className="section-intro">{isAuthoredSample ? 'Apartment-scale systems: clean air, low glare, local control and upgrades that do not assume ownership of the roof.' : 'These switches are scenario assumptions. They do not establish equipment capacity, annual savings, price, or code compliance.'}</p>
          {(isAuthoredSample ? ([
            ['solar', Sun, 'Conditional solar share', '2.2 kWp common roof, subject to approval', '−8%'],
            ['insulation', Layers3, 'Glazing + air sealing', 'Secondary low-e panel + thermal curtains', '−12%'],
            ['climate', Wind, 'Clean-air climate', 'ERV filtration + two heat-pump zones', '−13%'],
            ['lighting', Lightbulb, 'Six-channel lighting', 'Presence, daylight and warm-dim scenes', '−7%'],
          ] as const) : ([
            ['solar', Sun, 'Solar option', 'Capacity, usable roof area and approvals not specified', 'TBD'],
            ['insulation', Layers3, 'Envelope upgrade', 'Uses the wall, roof, floor and glazing assumptions in Advice & climate', 'TBD'],
            ['climate', Wind, 'Ventilation + HVAC option', 'Outdoor-air rate and equipment capacity not specified', 'TBD'],
            ['lighting', Lightbulb, 'Lighting controls option', 'Fixture loads, circuits and control protocol not specified', 'TBD'],
          ] as const)).map(([key, Icon, title, note, saving]) => (
            <section className="system-row" key={key}>
              <span className="system-icon"><Icon /></span>
              <div><strong>{title}</strong><small>{note}</small></div>
              <span className="saving">{saving}</span>
              <Toggle
                label={title}
                checked={plan.systems[key]}
                onChange={() =>
                  commit((current) => ({
                    ...current,
                    systems: { ...current.systems, [key]: !current.systems[key] },
                  }))
                }
              />
            </section>
          ))}
          <section className="insight-card green">
            <Check />
            <div>
              <strong>{isAuthoredSample ? 'Passive before powered' : 'Model before claiming savings'}</strong>
              <p>{isAuthoredSample ? 'South solar access is managed with movable interior shading; filtration, air sealing and efficient equipment follow.' : 'Use a pinned baseline, local weather data, actual assemblies, equipment schedules and tariffs before making a financial or energy claim.'}</p>
            </div>
          </section>
          {isAuthoredSample && <>
            <section className="panel-section system-summary">
            <div className="section-title"><h3>Installed capacity</h3><span className="badge">Coordinated</span></div>
            <div className="system-metrics">
              <span><strong>2.2 kWp</strong><small>conditional roof share</small></span>
              <span><strong>150 m³/h</strong><small>filtered ERV</small></span>
              <span><strong>2 zones</strong><small>heat-pump</small></span>
              <span><strong>6</strong><small>DALI channels</small></span>
            </div>
            </section>
          <section className="panel-section apartment-system-list">
            <div className="section-title"><h3>Coordination schedule</h3><span className="badge">5 systems</span></div>
            {apartmentSystems.map((item) => (
              <div key={item.code}><span>{item.code}</span><p><strong>{item.title}</strong><small>{item.detail}</small></p></div>
            ))}
            </section>
          <section className="panel-section automation-list">
            <div className="section-title"><h3>Automation rules</h3><span className="badge">4 active</span></div>
            {automationRules.map((rule, index) => (
              <div className="automation-row" key={rule.name}>
                <span>0{index + 1}</span>
                <div><strong>{rule.name}</strong><small>{rule.trigger}</small><p>{rule.action}</p></div>
                <i />
              </div>
            ))}
            </section>
          </>}
          {!isAuthoredSample && <p className="legal-note">No installed capacity, equipment schedule or automation sequence is attached to this drawing. Scenario toggles remain editable assumptions until a professional brief replaces them.</p>}
        </div>
      )}

      {!settingsOpen && mode === 'budget' && (
        <div className="inspector-content">
          <section className="budget-hero">
            <p className="eyebrow">{site.w.toFixed(1)} × {site.h.toFixed(1)} m site · {site.unit} m grid · ±15%</p>
            <strong>{formatCurrency(budget.total, budget.currency)}</strong>
            <span>{formatCurrency(budget.total / Math.max(1, budget.area), budget.currency)} / m² <b>incl. {Math.round(budget.contingencyRate * 100)}% contingency</b></span>
          </section>

          <section className="panel-section">
            <div className="section-title">
              <h3>Regional Rate Card & A/B Study</h3>
            </div>
            <label className="field-label" style={{ marginBottom: 10 }}>
              Pricing Region
              <select value={currency} onChange={(e) => setCurrency?.(e.target.value as CurrencyCode)}>
                <option value="CNY">Shanghai / East Asia (RMB ¥)</option>
                <option value="USD">North America (USD $)</option>
                <option value="EUR">Western Europe (EUR €)</option>
              </select>
            </label>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button type="button" className="button secondary full" onClick={onPinBaseline}>
                Pin Plan A
              </button>
              {hasBaselinePin && (
                <button type="button" className="button primary full" onClick={onOpenABComparison}>
                  Compare A vs B
                </button>
              )}
            </div>
          </section>

          <section className="panel-section cost-list">
            <div className="section-title">
              <h3>Bill of quantities</h3>
              <span className="badge">Live</span>
            </div>
            {budget.items.map((item, index) => (
              <div className="cost-row" key={item.label}>
                <i style={{ width: `${(item.amount / Math.max(1, ...budget.items.map((entry) => entry.amount))) * 100}%` }} />
                <span><b>{String(index + 1).padStart(2, '0')}</b><span>{item.label}<small>{item.quantity.toFixed(item.unit === 'm²' ? 1 : 0)} {item.unit} × {formatCurrency(item.rate, budget.currency)}</small></span></span>
                <strong>{formatCurrency(item.amount, budget.currency)}</strong>
              </div>
            ))}
            <div className="cost-subtotal">
              <span>Subtotal</span><strong>{formatCurrency(budget.subtotal, budget.currency)}</strong>
            </div>
          </section>
          <section className="panel-section carbon-list">
            <div className="section-title">
              <h3>Embodied carbon</h3>
              <span className="badge carbon-badge">{(carbon.totalKg / 1000).toFixed(1)} t CO₂e</span>
            </div>
            {carbon.lines.map((line) => (
              <div className="carbon-row" key={line.label}>
                <span>{line.label}<small>{line.basis}</small></span>
                <strong>{line.kgCO2e >= 1000 ? `${(line.kgCO2e / 1000).toFixed(1)} t` : `${Math.round(line.kgCO2e)} kg`}</strong>
              </div>
            ))}
            <div className="cost-subtotal">
              <span>Per m² of floor</span><strong>{Math.round(carbon.kgPerM2)} kg CO₂e</strong>
            </div>
            <p className="legal-note">Concept-level factors in the spirit of the ICE Database. Product-specific EPDs replace these at tender.</p>
          </section>
          <section className="panel-section">
            <div className="section-title">
              <h3>Interior fit-out by room</h3>
              <span className="badge">{interior.categories.length} categories</span>
            </div>
            <p className="section-intro">Measured to the inner wall face, half a 0.15 m wall in from each drawn line. Skirting stops at doors; a door on a shared wall is one door set. Finishes are priced on the order quantity, measured plus waste.</p>
            <div className="interior-boq">
              {interior.rooms.map((r) => (
                <div className="interior-boq-room" key={r.room.id}>
                  <div className="interior-boq-room-head">
                    <strong>{r.room.name}</strong>
                    <span>{r.floorM2.toFixed(1)} m² · {r.openings} openings</span>
                  </div>
                  {r.lines.map((line) => (
                    <div className="interior-boq-line" key={line.label}>
                      <span>
                        {line.label}
                        <small>
                          {line.quantity.toFixed(line.unit === 'units' ? 0 : 1)} {line.unit}
                          {line.waste > 0 && ` · order ${line.orderQuantity.toFixed(1)} (+${Math.round(line.waste * 100)}% waste)`}
                        </small>
                        <small className="interior-boq-basis">{line.basis}</small>
                      </span>
                      <b>{formatCurrency(line.amount, 'THB')}</b>
                    </div>
                  ))}
                  <div className="interior-boq-line">
                    <span><strong style={{ color: 'var(--text-primary)' }}>Room subtotal</strong></span>
                    <b>{formatCurrency(r.subtotal, 'THB')}</b>
                  </div>
                </div>
              ))}
            </div>
            <div className="interior-boq-summary">
              <span>Interior fit-out total</span>
              <span>{formatCurrency(interior.total, 'THB')}</span>
            </div>
            <p className="legal-note">Per-room quantities are transparent; rates are concept-level and replaced by supplier quotes at tender.</p>
          </section>

          <section className="insight-card">
            <CircleDollarSign />
            <div>
              <strong>{budget.area.toFixed(1)} m² is the cost anchor</strong>
              <p>The BOQ is a renovation and fit-out estimate—not a new-build structure—and preserves the measured net floor area.</p>
              <button type="button" onClick={() => applyVariant(2)}>
                Compare work-from-home <ArrowRight />
              </button>
            </div>
          </section>

          <section className="panel-section">
            <label className="field-label">
              Style & finish keywords
              <input
                type="text"
                placeholder="e.g. luxury gold marble, minimalist cozy"
                value={styleKeywords}
                onChange={(e) => setStyleKeywords(e.target.value)}
                style={{ width: '100%', marginTop: 4 }}
              />
            </label>
            <p className="legal-note" style={{ marginTop: 6, fontSize: '10.5px', lineHeight: '1.4' }}>
              {isAuthoredSample
                ? 'Design language feeds concept images. The detailed BOQ remains fixed to the authored Shanghai specification so visual adjectives cannot silently alter quantities.'
                : 'Design language feeds concept images only. Quantities come from current geometry; regional rates are concept allowances and must be replaced by measured scope and supplier quotes.'}
            </p>
          </section>

          <button className="button dark full" type="button" onClick={exportPlan}>
            <Download /> Export project + BOQ
          </button>
          <p className="legal-note">Concept estimate only. Local professionals must verify structure, code, quantities, and procurement before construction.</p>
        </div>
      )}
    </aside>
  )
})
