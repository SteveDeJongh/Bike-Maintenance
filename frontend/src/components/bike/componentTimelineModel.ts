// The bike page's component timeline (docs/frontend-ui.md, "Bike page"):
// one row per slot with a bar per installation, built from the bike's
// assignments and slots (GET /bikes/:id) and, for markers and the detail
// strip, GET /bikes/:id/timeline_services. Pure: everything takes `now`.
//
// Only rows that changed in the range get a full row; the rest fold into
// one line, since a bike can track 15 or more slots and most never change.
import { categoryLabel } from '../../constants'
import { formatShortDate } from '../../utils/datetime'
import { formatDistance } from '../../utils/distance'
import { readDeviceChoice } from '../../utils/deviceChoice'
import type { CollapseStorage } from '../../utils/collapseState'
import { BIKE_TIMELINE_STORAGE_KEYS } from './bikeSectionsModel'
import { rotatingColorIndexes } from './timelineColors'
import type { BikeComponentSlot, ComponentAssignmentWithStats, TimelineService } from '../../types/models'

export type TimelineRange = '6m' | '1y' | 'all'
export const TIMELINE_RANGES: TimelineRange[] = ['6m', '1y', 'all']
export const TIMELINE_RANGE_LABELS: Record<TimelineRange, string> = { '6m': '6 mo', '1y': '1 yr', all: 'All' }
export const DEFAULT_TIMELINE_RANGE: TimelineRange = '6m'

export function isTimelineRange(value: unknown): value is TimelineRange {
  return (TIMELINE_RANGES as unknown[]).includes(value)
}

const isOnOff = (value: unknown): value is 'on' | 'off' => value === 'on' || value === 'off'

// The range and the services switch, remembered on this device (shared by
// every bike); 6 months and off when missing or invalid.
export function readTimelineView(storage?: CollapseStorage | null): { range: TimelineRange; services: boolean } {
  return {
    range: readDeviceChoice(BIKE_TIMELINE_STORAGE_KEYS.range, isTimelineRange, DEFAULT_TIMELINE_RANGE, storage),
    services: readDeviceChoice(BIKE_TIMELINE_STORAGE_KEYS.services, isOnOff, 'off', storage) === 'on',
  }
}

export type TimelineAssignment = Pick<
  ComponentAssignmentWithStats,
  'id' | 'component_id' | 'started_at' | 'ended_at' | 'ride_context' | 'distance_meters'
> & { component: { label: string; category: string } }

export type TimelineSlot = Pick<BikeComponentSlot, 'category' | 'ride_context'>

// --- range ---

// `months` calendar months before `ms`, the day clamped to the month's end
// (Aug 31 - 6 months is Feb 28, not Mar 3).
function monthsBefore(ms: number, months: number): number {
  const date = new Date(ms)
  const target = new Date(date)
  target.setDate(1)
  target.setMonth(target.getMonth() - months)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(date.getDate(), lastDay))
  return target.getTime()
}

// The right edge: now, or for a retired bike the end of its retirement day
// (local), where its open installations stop.
export function timelineEnd(retiredOn: string | null, now: Date): number {
  if (!retiredOn) return now.getTime()
  const [year, month, day] = retiredOn.split('-').map(Number)
  return Math.min(new Date(year, month - 1, day + 1).getTime(), now.getTime())
}

// 6 months or a year back from the right edge; All from the bike's
// earliest installation.
export function timelineRange(
  range: TimelineRange,
  assignments: readonly Pick<TimelineAssignment, 'started_at'>[],
  retiredOn: string | null,
  now: Date,
): { from: number; to: number } {
  const to = timelineEnd(retiredOn, now)
  if (range === '6m') return { from: monthsBefore(to, 6), to }
  if (range === '1y') return { from: monthsBefore(to, 12), to }
  const earliest = Math.min(...assignments.map((a) => Date.parse(a.started_at)))
  const from = Number.isFinite(earliest) && earliest < to ? earliest : monthsBefore(to, 6)
  return { from, to }
}

// --- rows ---

export type TimelineLane = 'all' | 'outdoor' | 'indoor'

export interface TimelineBar {
  assignmentId: number
  componentId: number
  label: string
  // The whole installation (end null while open), and its distance on this
  // bike, even when the range cuts it.
  start: number
  end: number | null
  distanceMeters: number
  // Where it sits in the track, clipped to the range: percentages.
  leftPct: number
  widthPct: number
  // A rotating component's palette slot (timelineColors), null for grey.
  colorIndex: number | null
}

export interface TimelineRow {
  key: string
  category: string
  lane: TimelineLane
  title: string
  // Has a slot on the bike (false: history in a category no longer tracked).
  tracked: boolean
  changes: number
  bars: TimelineBar[]
}

export interface Timeline {
  from: number
  to: number
  changed: TimelineRow[]
  unchanged: TimelineRow[]
  totalChanges: number
}

const LANE_LABELS: Record<TimelineLane, string | null> = { all: null, outdoor: 'Outdoor', indoor: 'Indoor' }
const LANE_ORDER: Record<TimelineLane, number> = { all: 0, outdoor: 0, indoor: 1 }

// A category is split into Outdoor and Indoor rows when it has both an
// indoor side (an indoor_only installation or slot) and an outdoor one (a
// both or outdoor_only installation, or an outdoor_only slot), over all
// time so the rows don't change with the range. A both installation from
// before the split goes in the Outdoor row; the assignment validations keep
// a row's bars from overlapping.
function splitCategories(assignments: readonly TimelineAssignment[], slots: readonly TimelineSlot[]): Set<string> {
  const indoor = new Set<string>()
  const outdoor = new Set<string>()
  for (const a of assignments) (a.ride_context === 'indoor_only' ? indoor : outdoor).add(a.component.category)
  for (const slot of slots) {
    if (slot.ride_context === 'indoor_only') indoor.add(slot.category)
    if (slot.ride_context === 'outdoor_only') outdoor.add(slot.category)
  }
  return new Set([...indoor].filter((category) => outdoor.has(category)))
}

function laneOf(category: string, rideContext: TimelineSlot['ride_context'], split: Set<string>): TimelineLane {
  if (!split.has(category)) return 'all'
  return rideContext === 'indoor_only' ? 'indoor' : 'outdoor'
}

export function rowTitle(category: string, lane: TimelineLane): string {
  const suffix = LANE_LABELS[lane]
  return suffix ? `${categoryLabel(category)} · ${suffix}` : categoryLabel(category)
}

export interface TimelineInput {
  assignments: readonly TimelineAssignment[]
  slots: readonly TimelineSlot[]
  // The bike page's category order (useAllCategories).
  categoryOrder: readonly string[]
  rotatingCategories: ReadonlySet<string>
  retiredOn: string | null
}

// The rows for a range. A row is a tracked slot, or a category with
// installations in range that's no longer tracked. It changed when an
// installation starts or ends inside the range (from, to], counting
// distinct moments so a swap is one change; on All the start of each row's
// first installation (the original part) isn't a change. Changed rows come
// first, most changes first, then in the bike page's category order;
// unchanged rows in category order.
export function buildTimeline(input: TimelineInput, range: TimelineRange, now: Date): Timeline {
  const { assignments, slots, categoryOrder, rotatingCategories, retiredOn } = input
  const { from, to } = timelineRange(range, assignments, retiredOn, now)
  const span = Math.max(to - from, 1)
  const split = splitCategories(assignments, slots)
  const colors = rotatingColorIndexes(assignments, rotatingCategories)

  const rows = new Map<string, TimelineRow>()
  const rowFor = (category: string, lane: TimelineLane, tracked: boolean) => {
    const key = `${category}:${lane}`
    let row = rows.get(key)
    if (!row) {
      row = { key, category, lane, title: rowTitle(category, lane), tracked, changes: 0, bars: [] }
      rows.set(key, row)
    }
    if (tracked) row.tracked = true
    return row
  }

  for (const slot of slots) rowFor(slot.category, laneOf(slot.category, slot.ride_context, split), true)

  const laneAssignments = new Map<string, TimelineAssignment[]>()
  for (const a of assignments) {
    const key = `${a.component.category}:${laneOf(a.component.category, a.ride_context, split)}`
    laneAssignments.set(key, [...(laneAssignments.get(key) ?? []), a])
  }

  for (const [key, list] of laneAssignments) {
    const inRange = list.filter((a) => Date.parse(a.started_at) < to && (a.ended_at === null || Date.parse(a.ended_at) > from))
    const category = list[0].component.category
    const lane = laneOf(category, list[0].ride_context, split)
    if (inRange.length === 0 && !rows.has(key)) continue
    const row = rowFor(category, lane, false)

    row.bars = inRange
      .map((a) => {
        const start = Date.parse(a.started_at)
        const end = a.ended_at === null ? null : Date.parse(a.ended_at)
        const left = Math.max(start, from)
        const right = Math.min(end ?? to, to)
        return {
          assignmentId: a.id,
          componentId: a.component_id,
          label: a.component.label,
          start,
          end,
          distanceMeters: a.distance_meters,
          leftPct: ((left - from) / span) * 100,
          widthPct: (Math.max(right - left, 0) / span) * 100,
          colorIndex: colors.get(a.component_id) ?? null,
        }
      })
      .sort((a, b) => a.start - b.start)

    const firstStart = Math.min(...list.map((a) => Date.parse(a.started_at)))
    const moments = new Set<number>()
    for (const a of list) {
      for (const moment of [Date.parse(a.started_at), a.ended_at === null ? null : Date.parse(a.ended_at)]) {
        if (moment === null || moment <= from || moment > to) continue
        if (range === 'all' && moment === firstStart && moment === Date.parse(a.started_at)) continue
        moments.add(moment)
      }
    }
    row.changes = moments.size
  }

  const categoryRank = (category: string) => {
    const index = categoryOrder.indexOf(category)
    return index === -1 ? categoryOrder.length : index
  }
  const byCategory = (a: TimelineRow, b: TimelineRow) =>
    categoryRank(a.category) - categoryRank(b.category) ||
    a.category.localeCompare(b.category) ||
    LANE_ORDER[a.lane] - LANE_ORDER[b.lane]

  const all = [...rows.values()]
  const changed = all.filter((row) => row.changes > 0).sort((a, b) => b.changes - a.changes || byCategory(a, b))
  const unchanged = all.filter((row) => row.changes === 0).sort(byCategory)
  return { from, to, changed, unchanged, totalChanges: changed.reduce((sum, row) => sum + row.changes, 0) }
}

// --- wording ---

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function longDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

// "8 changes in 3 of 14 slots since Jun 22, 2026".
export function timelineSummary(timeline: Timeline): string {
  const slots = timeline.changed.length + timeline.unchanged.length
  const since = `since ${longDate(timeline.from)}`
  if (timeline.totalChanges === 0) return `No changes in ${count(slots, 'slot')} ${since}`
  return `${count(timeline.totalChanges, 'change')} in ${timeline.changed.length} of ${count(slots, 'slot')} ${since}`
}

// The fold line's lead: "11 slots unchanged".
export function unchangedLead(rows: readonly TimelineRow[]): string {
  return `${count(rows.length, 'slot')} unchanged`
}

// The detail strip: "Chain S2 · Aug 22 – Oct 3 · 940 km on this bike · 5 services".
export function barDetail(bar: TimelineBar, services: number, now: Date): string {
  const start = formatShortDate(new Date(bar.start).toISOString(), now)
  const end = bar.end === null ? 'now' : formatShortDate(new Date(bar.end).toISOString(), now)
  const servicesText = services === 0 ? 'no services' : count(services, 'service')
  return `${bar.label} · ${start} – ${end} · ${formatDistance(bar.distanceMeters)} on this bike · ${servicesText}`
}

// A bar button's full name for screen readers.
export function barAriaLabel(row: TimelineRow, bar: TimelineBar, now: Date): string {
  const start = formatShortDate(new Date(bar.start).toISOString(), now)
  const end = bar.end === null ? 'still installed' : formatShortDate(new Date(bar.end).toISOString(), now)
  const slot = row.tracked ? row.title : `${row.title} (no longer tracked)`
  return `${slot}: ${bar.label}, ${start} to ${end}, ${formatDistance(bar.distanceMeters)} on this bike`
}

// The bar the detail strip starts on: the top row's latest installation.
export function defaultDetailBar(timeline: Timeline): TimelineBar | null {
  const row = [...timeline.changed, ...timeline.unchanged].find((r) => r.bars.length > 0)
  if (!row) return null
  return row.bars.reduce((latest, bar) => (bar.start > latest.start ? bar : latest))
}

// Every bar on the card, wherever it is.
export function findBar(timeline: Timeline, assignmentId: number): TimelineBar | null {
  for (const row of [...timeline.changed, ...timeline.unchanged]) {
    const bar = row.bars.find((b) => b.assignmentId === assignmentId)
    if (bar) return bar
  }
  return null
}

// --- what fits in a bar ---

const BAR_PADDING = 12 // px, both sides together
const LABEL_GAP = 6

// What a bar of `barPx` can show without cutting text: the label and the
// distance, the label alone, or nothing (just its colour). `measure` gives
// a string's width at the bar's font.
export function barContent(barPx: number, label: string, distance: string, measure: (text: string) => number): 'both' | 'label' | 'none' {
  const labelWidth = measure(label)
  if (BAR_PADDING + labelWidth + LABEL_GAP + measure(distance) <= barPx) return 'both'
  if (BAR_PADDING + labelWidth <= barPx) return 'label'
  return 'none'
}

// --- services ---

export function servicesByAssignment(services: readonly TimelineService[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (const s of services) counts.set(s.component_assignment_id, (counts.get(s.component_assignment_id) ?? 0) + 1)
  return counts
}

export interface ServiceMarker {
  id: number
  leftPct: number
}

// Each row's service markers: services on its installations inside the
// range, positioned like the bars.
export function serviceMarkers(services: readonly TimelineService[], timeline: Timeline): Map<string, ServiceMarker[]> {
  const span = Math.max(timeline.to - timeline.from, 1)
  const rowByAssignment = new Map<number, string>()
  for (const row of [...timeline.changed, ...timeline.unchanged]) for (const bar of row.bars) rowByAssignment.set(bar.assignmentId, row.key)
  const markers = new Map<string, ServiceMarker[]>()
  for (const s of services) {
    const rowKey = rowByAssignment.get(s.component_assignment_id)
    const at = Date.parse(s.performed_at)
    if (!rowKey || at < timeline.from || at > timeline.to) continue
    markers.set(rowKey, [...(markers.get(rowKey) ?? []), { id: s.id, leftPct: ((at - timeline.from) / span) * 100 }])
  }
  return markers
}

// --- legend ---

export interface TimelineLegendItem {
  componentId: number
  label: string
  colorIndex: number
}

// The rotating components with a bar in the rows shown, by colour; empty
// when nothing rotates (then there's no legend).
export function legendItems(rows: readonly TimelineRow[]): TimelineLegendItem[] {
  const seen = new Map<number, TimelineLegendItem>()
  for (const row of rows) {
    for (const bar of row.bars) {
      if (bar.colorIndex !== null && !seen.has(bar.componentId)) {
        seen.set(bar.componentId, { componentId: bar.componentId, label: bar.label, colorIndex: bar.colorIndex })
      }
    }
  }
  return [...seen.values()].sort((a, b) => a.colorIndex - b.colorIndex)
}
