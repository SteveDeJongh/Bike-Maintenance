import { formatDate } from '../../../utils/datetime'
import { formatDistance } from '../../../utils/distance'
import { formatDuration } from '../../../utils/duration'
import type {
  RequirementDimension,
  RequirementHistoryCycle,
  RequirementHistorySeries,
  ServiceRequirementHistory,
  ServiceStatus,
} from '../../../types/models'

// The component page's service chart, as pure functions over
// GET /component_service_requirements/:id/history (docs/service-requirements.md,
// "Service chart"). The server sends every cycle over the component's life;
// everything view-specific (clipping to This installation, stats, the
// stepped guide, markers, labels) is worked out here.

const DAY_MS = 86_400_000

export type ChartView = 'installation' | 'lifetime'

// One plotted point: x is epoch ms; used and allowance are in the
// dimension's raw unit (meters, seconds or days).
export interface ChartDatum {
  x: number
  used: number
  allowance: number
}

export interface ChartWindow {
  from: number
  to: number
}

export interface ChartMarker {
  eventId: number
  x: number
  reset: boolean
  // How far the cycle in force had got when this was done.
  usedBefore: number
  serviceTypeName: string
  performedAt: string
}

const DIMENSION_UNITS: Record<RequirementDimension, string> = {
  distance: 'km',
  moving_time: 'hours',
  days: 'days',
}

// The chart's dimension: the picked one while the requirement still has it,
// else the driving one.
export function pickDimension(history: ServiceRequirementHistory, choice: RequirementDimension | null): RequirementDimension {
  return choice && history.dimensions[choice] ? choice : history.requirement.driving_dimension
}

// "Chain lube · km since service".
export function chartTitle(name: string, dimension: RequirementDimension): string {
  return `${name} · ${DIMENSION_UNITS[dimension]} since service`
}

// An amount on a dimension, for labels: "200 km", "12.5 hrs", "28 days".
export function formatAmount(value: number, dimension: RequirementDimension): string {
  if (dimension === 'distance') return formatDistance(value)
  if (dimension === 'moving_time') return formatDuration(value)
  const days = Math.round(value)
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

// The y-axis's tick label: the number alone (the title names the unit).
export function formatAxisValue(value: number, dimension: RequirementDimension): string {
  const amount = dimension === 'distance' ? value / 1000 : dimension === 'moving_time' ? value / 3600 : value
  return amount.toLocaleString(undefined, { maximumFractionDigits: 1 })
}

// The installation open now (the latest without an end), or null.
export function currentInstallation(history: ServiceRequirementHistory) {
  return [...history.installations].reverse().find((installation) => installation.ended_at == null) ?? null
}

// The x-range: This installation runs from the open installation's start;
// Lifetime from the baseline (or the earliest point, if a service was
// logged before the first installation). Both end at the server's now.
export function chartWindow(history: ServiceRequirementHistory, view: ChartView, dimension: RequirementDimension): ChartWindow {
  const to = Date.parse(history.now)
  const installation = view === 'installation' ? currentInstallation(history) : null
  if (installation) return { from: Date.parse(installation.started_at), to }
  const points = history.dimensions[dimension]?.points ?? []
  const earliest = Math.min(Date.parse(history.baseline_at), ...points.map((p) => Date.parse(p.at)))
  return { from: earliest, to }
}

// The plotted series, each point carrying the allowance of the cycle in
// force -- the stepped guide. A reset's before/after pair shares x: the
// "before" point still belongs to the old cycle, the "after" (used 0) to
// the new one.
export function seriesData(series: RequirementHistorySeries): ChartDatum[] {
  const starts = series.cycles.map((cycle) => Date.parse(cycle.start_at))
  let cycle = 0
  return series.points.map((point, index) => {
    const x = Date.parse(point.at)
    const previousX = index > 0 ? Date.parse(series.points[index - 1].at) : null
    while (
      cycle + 1 < starts.length &&
      (x > starts[cycle + 1] || (x === starts[cycle + 1] && previousX === x && point.used === 0))
    ) {
      cycle += 1
    }
    return { x, used: point.used, allowance: series.cycles[cycle]?.allowance ?? 0 }
  })
}

// Drops everything before `from`, starting the line at `from` with the value
// it had there (interpolated, as the line is drawn) and the allowance in
// force -- so a cycle that began before the installation keeps its height.
export function clipData(data: ChartDatum[], from: number): ChartDatum[] {
  const index = data.findIndex((datum) => datum.x >= from)
  if (index === 0) return data
  if (index === -1) {
    const last = data[data.length - 1]
    return last ? [{ ...last, x: from }] : []
  }
  const before = data[index - 1]
  const after = data[index]
  const used = after.x === before.x ? after.used : before.used + ((after.used - before.used) * (from - before.x)) / (after.x - before.x)
  return [{ x: from, used, allowance: before.allowance }, ...data.slice(index)]
}

// Each cycle's extent inside the window, for the warning band: from the
// warning line (where the status turns "Soon": warning_threshold_percent
// of the allowance left) up to the guide.
export function warningBands(series: RequirementHistorySeries, window: ChartWindow, warningThresholdPercent: number) {
  return series.cycles
    .map((cycle) => ({
      x1: Math.max(Date.parse(cycle.start_at), window.from),
      x2: Math.min(cycle.end_at ? Date.parse(cycle.end_at) : window.to, window.to),
      y1: warningLine(cycle.allowance, warningThresholdPercent),
      y2: cycle.allowance,
    }))
    .filter((band) => band.x2 > band.x1)
}

export function warningLine(allowance: number, warningThresholdPercent: number): number {
  return allowance * (1 - warningThresholdPercent / 100)
}

// A cycle of zero length: the baseline when the first service was logged
// at installation. Not a real cycle, so never counted.
function isEmptyBaseline(cycle: RequirementHistoryCycle): boolean {
  return cycle.setting_event_id == null && cycle.end_at != null && cycle.peak_used === 0
}

// The summary's numbers. Lifetime counts every cycle; This installation
// only those that started during it. The average is over completed cycles.
export function cycleStats(cycles: RequirementHistoryCycle[], view: ChartView, window: ChartWindow) {
  const counted = cycles.filter(
    (cycle) => !isEmptyBaseline(cycle) && (view === 'lifetime' || Date.parse(cycle.start_at) >= window.from),
  )
  const completed = counted.filter((cycle) => cycle.end_at != null)
  const average = completed.length ? completed.reduce((sum, cycle) => sum + cycle.peak_used, 0) / completed.length : null
  return { count: counted.length, average, late: counted.filter((cycle) => cycle.late).length }
}

// "4 cycles · avg 200 km · 0 late".
export function cycleSummary(stats: ReturnType<typeof cycleStats>, dimension: RequirementDimension): string {
  return [
    `${stats.count} ${stats.count === 1 ? 'cycle' : 'cycles'}`,
    stats.average != null ? `avg ${formatAmount(stats.average, dimension)}` : null,
    `${stats.late} late`,
  ]
    .filter(Boolean)
    .join(' · ')
}

// The same rule as RequirementStatus#compute_status, for one dimension.
export function dimensionStatus(current: RequirementHistorySeries['current'], warningThresholdPercent: number): ServiceStatus {
  const fraction = current.allowance > 0 ? current.used / current.allowance : 1
  if (fraction >= 1) return 'due'
  if (1 - fraction <= warningThresholdPercent / 100) return 'warning'
  return 'ok'
}

// The current point's label: "196 km · 4 km left", or "12 km over".
export function currentLabel(current: RequirementHistorySeries['current'], dimension: RequirementDimension): string {
  if (current.remaining < 0) return `${formatAmount(-current.remaining, dimension)} over`
  return `${formatAmount(current.used, dimension)} · ${formatAmount(current.remaining, dimension)} left`
}

// Service markers inside the window. usedBefore is the event's distance
// into the cycle in force just before it (its position minus that cycle's
// start) -- what the tooltip's "since the last reset" reports.
export function chartMarkers(
  history: ServiceRequirementHistory,
  dimension: RequirementDimension,
  window: ChartWindow,
): ChartMarker[] {
  const series = history.dimensions[dimension]
  if (!series) return []
  return history.events.flatMap((event) => {
    const dim = event.dimensions[dimension]
    const x = Date.parse(event.performed_at)
    if (!dim || x < window.from || x > window.to) return []
    const inForce = [...series.cycles].reverse().find((cycle) => Date.parse(cycle.start_at) < x) ?? series.cycles[0]
    return [
      {
        eventId: event.event_id,
        x,
        reset: dim.reset,
        usedBefore: positionDifference(dim.position, inForce.start_position),
        serviceTypeName: event.service_type_name,
        performedAt: event.performed_at,
      },
    ]
  })
}

// Numbers subtract; dates (the days dimension) give whole days.
function positionDifference(position: number | string, start: number | string): number {
  if (typeof position === 'number' && typeof start === 'number') return position - start
  return Math.round((Date.parse(String(position)) - Date.parse(String(start))) / DAY_MS)
}

// A marker's tooltip: the service, its date, how far into the cycle it
// came, and -- for a hollow marker -- that it didn't move the due point.
export function markerTooltip(marker: ChartMarker, dimension: RequirementDimension) {
  return {
    title: marker.serviceTypeName,
    lines: [
      formatDate(marker.performedAt),
      `${formatAmount(marker.usedBefore, dimension)} since the last reset`,
      ...(marker.reset ? [] : ["Didn't extend the due point"]),
    ],
  }
}

// The y-axis's top: the highest point or guide, with a little headroom for
// the current point's label.
export function yMax(data: ChartDatum[]): number {
  const top = Math.max(0, ...data.map((datum) => Math.max(datum.used, datum.allowance)))
  return top > 0 ? top * 1.12 : 1
}

const DIMENSION_LABELS: Record<RequirementDimension, string> = {
  distance: 'Distance',
  moving_time: 'Hours',
  days: 'Days',
}

// The dimension switch's options, in the requirement's own order; empty
// (no switch) with a single active dimension.
export function dimensionOptions(dimensions: RequirementDimension[]) {
  if (dimensions.length < 2) return []
  return dimensions.map((dimension) => ({ value: dimension, label: DIMENSION_LABELS[dimension] }))
}

// The Lifetime strip above the plot: one band per installation inside the
// window, labelled with the bike ("Libre · indoor" for an indoor-only
// slot).
export function installationBands(history: ServiceRequirementHistory, window: ChartWindow) {
  return history.installations
    .map((installation) => ({
      id: installation.id,
      x1: Math.max(Date.parse(installation.started_at), window.from),
      x2: Math.min(installation.ended_at ? Date.parse(installation.ended_at) : window.to, window.to),
      label: installation.ride_context === 'indoor_only' ? `${installation.bike.name} · indoor` : installation.bike.name,
    }))
    .filter((band) => band.x2 > band.x1)
}

// Stretches inside the window with the part on no bike -- between
// installations, and after the last one ended. Overlapping installations
// (an indoor cassette on two bikes) are merged first.
export function offBikeStretches(history: ServiceRequirementHistory, window: ChartWindow) {
  const spans = history.installations
    .map((installation) => ({
      start: Date.parse(installation.started_at),
      end: installation.ended_at ? Date.parse(installation.ended_at) : Infinity,
    }))
    .sort((a, b) => a.start - b.start)
  const stretches: { x1: number; x2: number }[] = []
  let coveredUntil: number | null = null
  for (const span of spans) {
    if (coveredUntil != null && span.start > coveredUntil) stretches.push({ x1: coveredUntil, x2: span.start })
    coveredUntil = coveredUntil == null ? span.end : Math.max(coveredUntil, span.end)
  }
  if (coveredUntil != null && coveredUntil < window.to) stretches.push({ x1: coveredUntil, x2: window.to })
  return stretches
    .map((stretch) => ({ x1: Math.max(stretch.x1, window.from), x2: Math.min(stretch.x2, window.to) }))
    .filter((stretch) => stretch.x2 > stretch.x1)
}

// Maintenance history's gap line under a requirement filter: the distance,
// time or days since the previous satisfying event on the chart's
// dimension ("+200 km", "+12.5 hrs", "+28 days"), or "first". `reset:
// false` (a hollow marker) is shown dimmed with "Didn't extend the due
// point".
export function gapText(
  event: ServiceRequirementHistory['events'][number] | undefined,
  dimension: RequirementDimension,
): { text: string; reset: boolean } | null {
  const dim = event?.dimensions[dimension]
  if (!dim) return null
  return {
    text: dim.since_previous == null ? 'first' : `+${formatAmount(dim.since_previous, dimension)}`,
    reset: dim.reset,
  }
}

// The gap column's dimension: the chart's own while the filter is the
// charted requirement, else the filtered requirement's driving one.
export function gapDimension(
  history: ServiceRequirementHistory,
  chartedRequirementId: number | null,
  dimensionChoice: RequirementDimension | null,
): RequirementDimension {
  return history.requirement.id === chartedRequirementId
    ? pickDimension(history, dimensionChoice)
    : history.requirement.driving_dimension
}
