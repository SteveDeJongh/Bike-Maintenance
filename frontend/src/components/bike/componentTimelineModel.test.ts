import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  barContent,
  barDetail,
  buildTimeline,
  defaultDetailBar,
  legendItems,
  readTimelineView,
  serviceMarkers,
  servicesByAssignment,
  timelineSummary,
  unchangedLead,
  type TimelineAssignment,
  type TimelineInput,
  type TimelineRange,
  type TimelineSlot,
} from './componentTimelineModel'
import { BIKE_TIMELINE_STORAGE_KEYS } from './bikeSectionsModel'
import type { TimelineService } from '../../types/models'

const originalTz = process.env.TZ
beforeEach(() => {
  process.env.TZ = 'UTC'
})
afterEach(() => {
  process.env.TZ = originalTz
})

const NOW = new Date('2026-12-22T12:00:00Z') // 6 mo starts Jun 22, 1 yr Dec 22, 2025
const ORDER = ['chain', 'cassette', 'tire_front', 'tire_rear', 'brake_pads_front']

let nextId = 1
function install(
  label: string,
  category: string,
  started: string,
  ended: string | null = null,
  { context = 'both', componentId, km = 100 }: { context?: TimelineAssignment['ride_context']; componentId?: number; km?: number } = {},
): TimelineAssignment {
  const id = nextId++
  return {
    id,
    component_id: componentId ?? id * 100,
    started_at: `${started}T12:00:00.000Z`,
    ended_at: ended ? `${ended}T12:00:00.000Z` : null,
    ride_context: context,
    distance_meters: km * 1000,
    component: { label, category },
  }
}

const slot = (category: string, ride_context: TimelineSlot['ride_context'] = 'both'): TimelineSlot => ({ category, ride_context })

function timeline(
  assignments: TimelineAssignment[],
  range: TimelineRange,
  { slots = [slot('chain')], rotating = ['chain'], retiredOn = null }: { slots?: TimelineSlot[]; rotating?: string[]; retiredOn?: string | null } = {},
) {
  const input: TimelineInput = { assignments, slots, categoryOrder: ORDER, rotatingCategories: new Set(rotating), retiredOn }
  return buildTimeline(input, range, NOW)
}

const titles = (rows: { title: string }[]) => rows.map((row) => row.title)
const changesOf = (t: ReturnType<typeof timeline>, title: string) => [...t.changed, ...t.unchanged].find((r) => r.title === title)?.changes

// S1 is the original chain; S1 and S2 then swap back and forth.
const S1 = 1
const S2 = 2
function chainSwaps() {
  return [
    install('Chain S1', 'chain', '2025-03-01', '2025-11-01', { componentId: S1 }),
    install('Chain S2', 'chain', '2025-11-01', '2026-08-22', { componentId: S2 }),
    install('Chain S1', 'chain', '2026-08-22', '2026-10-03', { componentId: S1 }),
    install('Chain S2', 'chain', '2026-10-03', null, { componentId: S2 }),
  ]
}

describe('changed and unchanged rows', () => {
  it('counts a swap once', () => {
    // Two swaps inside 6 months: Aug 22 and Oct 3.
    expect(changesOf(timeline(chainSwaps(), '6m'), 'Chain')).toBe(2)
  })

  it('counts a change just inside the range, not one at or before its start', () => {
    const inside = [install('A', 'chain', '2025-01-01', '2026-06-23'), install('B', 'chain', '2026-06-23')]
    expect(changesOf(timeline(inside, '6m'), 'Chain')).toBe(1)

    const atStart = [install('A', 'chain', '2025-01-01', '2026-06-22'), install('B', 'chain', '2026-06-22')]
    expect(changesOf(timeline(atStart, '6m'), 'Chain')).toBe(0)
  })

  it('counts a change at the right edge, but not an open installation', () => {
    const atNow = [install('A', 'chain', '2025-01-01', '2026-12-22'), install('B', 'chain', '2026-12-22')]
    expect(changesOf(timeline(atNow, '6m'), 'Chain')).toBe(1)

    const open = [install('A', 'chain', '2025-01-01')]
    expect(changesOf(timeline(open, '6m'), 'Chain')).toBe(0)
  })

  it('counts a removal with nothing after it', () => {
    const removed = [install('A', 'chain', '2025-01-01', '2026-09-01')]
    const t = timeline(removed, '6m')
    expect(changesOf(t, 'Chain')).toBe(1)
    expect(t.changed[0].bars).toHaveLength(1)
  })

  it("doesn't count the original parts on All", () => {
    const original = [install('Chain S1', 'chain', '2025-03-01'), install('Front tire', 'tire_front', '2025-03-01')]
    const t = timeline(original, 'all', { slots: [slot('chain'), slot('tire_front')] })
    expect(t.totalChanges).toBe(0)
    // ...but the swaps after them do.
    expect(changesOf(timeline(chainSwaps(), 'all'), 'Chain')).toBe(3)
  })

  it('counts the first part in a slot added later, except on All', () => {
    const later = [install('Chain S1', 'chain', '2025-03-01'), install('Pads', 'brake_pads_front', '2026-09-01')]
    const slots = [slot('chain'), slot('brake_pads_front')]
    expect(changesOf(timeline(later, '6m', { slots }), 'Front Brake Pads')).toBe(1)
    expect(changesOf(timeline(later, 'all', { slots }), 'Front Brake Pads')).toBe(0)
  })
})

describe('rows', () => {
  it('puts changed rows first by changes, then category order; unchanged rows in category order', () => {
    const assignments = [
      ...chainSwaps(),
      install('Rear 1', 'tire_rear', '2025-01-01', '2026-09-01'),
      install('Rear 2', 'tire_rear', '2026-09-01'),
      install('Front 1', 'tire_front', '2025-01-01', '2026-09-01'),
      install('Front 2', 'tire_front', '2026-09-01'),
      install('Cassette', 'cassette', '2025-01-01'),
    ]
    const slots = [slot('tire_rear'), slot('cassette'), slot('chain'), slot('tire_front'), slot('brake_pads_front')]
    const t = timeline(assignments, '6m', { slots })
    expect(titles(t.changed)).toEqual(['Chain', 'Front Tire', 'Rear Tire'])
    expect(titles(t.unchanged)).toEqual(['Cassette', 'Front Brake Pads'])
  })

  it('shows an empty slot as an unchanged row with no bars', () => {
    const t = timeline([], '6m', { slots: [slot('tire_front')] })
    expect(t.unchanged).toHaveLength(1)
    expect(t.unchanged[0]).toMatchObject({ title: 'Front Tire', tracked: true, bars: [] })
  })

  it('adds a row for a category with history in range that is no longer tracked', () => {
    const t = timeline([install('Old pads', 'brake_pads_front', '2025-01-01', '2026-08-01')], '6m', { slots: [slot('chain')] })
    expect(t.changed).toHaveLength(1)
    expect(t.changed[0]).toMatchObject({ title: 'Front Brake Pads', tracked: false, changes: 1 })
    // Out of range, it's not shown at all.
    expect(timeline([install('Old pads', 'brake_pads_front', '2024-01-01', '2025-01-01')], '6m').changed).toHaveLength(0)
  })

  it('splits a category with indoor and outdoor installations, a both from before the split going Outdoor', () => {
    const assignments = [
      install('Road 1', 'cassette', '2025-01-01', '2026-08-01'),
      install('Road 2', 'cassette', '2026-08-01', null, { context: 'outdoor_only' }),
      install('Trainer', 'cassette', '2026-08-01', null, { context: 'indoor_only' }),
    ]
    const slots = [slot('cassette', 'outdoor_only'), slot('cassette', 'indoor_only')]
    const t = timeline(assignments, '6m', { slots })
    const outdoor = t.changed.find((r) => r.title === 'Cassette · Outdoor')!
    const indoor = t.changed.find((r) => r.title === 'Cassette · Indoor')!
    expect(outdoor.bars.map((b) => b.label)).toEqual(['Road 1', 'Road 2'])
    expect(outdoor.changes).toBe(1)
    expect(indoor.bars.map((b) => b.label)).toEqual(['Trainer'])
  })

  it("doesn't split a category with only an indoor installation in a plain slot", () => {
    const t = timeline([install('Trainer', 'cassette', '2025-01-01', null, { context: 'indoor_only' })], '6m', {
      slots: [slot('cassette')],
    })
    expect(titles(t.unchanged)).toEqual(['Cassette'])
    expect(t.unchanged[0].bars).toHaveLength(1)
  })
})

describe('bars', () => {
  it('clip to the range but keep the whole installation and its distance', () => {
    const t = timeline([install('Chain S1', 'chain', '2025-03-01', '2026-09-22', { km: 2400 })], '6m')
    const bar = t.changed[0].bars[0]
    expect(bar.leftPct).toBe(0)
    expect(bar.widthPct).toBeCloseTo((92 / 183) * 100, 1) // Jun 22 – Sep 22 of Jun 22 – Dec 22
    expect(bar.start).toBe(Date.parse('2025-03-01T12:00:00Z'))
    expect(bar.distanceMeters).toBe(2_400_000)
  })

  it('end at the retirement day on a retired bike, where open installations stop', () => {
    const t = timeline([install('A', 'chain', '2025-01-01', '2026-05-01'), install('B', 'chain', '2026-05-01')], '6m', {
      retiredOn: '2026-06-30',
    })
    expect(t.to).toBe(Date.parse('2026-07-01T00:00:00Z'))
    expect(t.from).toBe(Date.parse('2026-01-01T00:00:00Z'))
    expect(t.changed[0].changes).toBe(1) // the May swap; the retirement clip isn't a change
    const last = t.changed[0].bars[1]
    expect(last.leftPct + last.widthPct).toBeCloseTo(100)
    expect(last.end).toBeNull()
  })
})

describe('colours', () => {
  it('keeps a component in the same colour across ranges', () => {
    const colours = (range: TimelineRange) =>
      Object.fromEntries(timeline(chainSwaps(), range).changed[0].bars.map((b) => [b.componentId, b.colorIndex]))
    expect(colours('all')).toEqual({ [S1]: 0, [S2]: 1 })
    expect(colours('6m')).toEqual({ [S1]: 0, [S2]: 1 })
    expect(colours('1y')).toEqual({ [S1]: 0, [S2]: 1 })
  })

  it('leaves non-rotating categories grey, with no legend when nothing rotates', () => {
    const t = timeline([install('Front 1', 'tire_front', '2025-01-01', '2026-09-01')], '6m', { slots: [slot('tire_front')], rotating: ['chain'] })
    expect(t.changed[0].bars[0].colorIndex).toBeNull()
    expect(legendItems(t.changed)).toEqual([])
    expect(legendItems(timeline(chainSwaps(), '6m').changed).map((item) => item.label)).toEqual(['Chain S1', 'Chain S2'])
  })
})

describe('barContent', () => {
  const measure = (text: string) => text.length * 7

  it('shows the label and distance, the label alone, or neither', () => {
    // "Chain S2" 56px, "940 km" 42px; 12px padding, 6px gap.
    expect(barContent(116, 'Chain S2', '940 km', measure)).toBe('both')
    expect(barContent(115, 'Chain S2', '940 km', measure)).toBe('label')
    expect(barContent(68, 'Chain S2', '940 km', measure)).toBe('label')
    expect(barContent(67, 'Chain S2', '940 km', measure)).toBe('none')
  })
})

describe('wording', () => {
  it('summarises the changes, the slots and the range', () => {
    const t = timeline(chainSwaps(), '6m', { slots: [slot('chain'), slot('cassette'), slot('tire_front')] })
    expect(timelineSummary(t)).toBe(`2 changes in 1 of 3 slots since ${new Date(t.from).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`)
    expect(timelineSummary(timeline([], '6m', { slots: [slot('chain')] }))).toMatch(/^No changes in 1 slot since /)
    expect(unchangedLead(t.unchanged)).toBe('2 slots unchanged')
  })

  it('describes a bar, starting on the top row’s latest installation', () => {
    const t = timeline(chainSwaps(), '6m')
    const bar = defaultDetailBar(t)!
    expect(bar.label).toBe('Chain S2')
    expect(bar.end).toBeNull()
    expect(barDetail(bar, 0, NOW)).toBe('Chain S2 · Oct 3 – now · 100 km on this bike · no services')
    const s1 = t.changed[0].bars.find((b) => b.label === 'Chain S1')!
    expect(barDetail(s1, 5, NOW)).toBe('Chain S1 · Aug 22 – Oct 3 · 100 km on this bike · 5 services')
  })
})

describe('services', () => {
  it('counts per installation and marks those in range on their row', () => {
    const t = timeline(chainSwaps(), '6m')
    const s2Now = t.changed[0].bars.find((b) => b.label === 'Chain S2' && b.end === null)!
    const s2Old = chainSwaps()[1]
    const services: TimelineService[] = [
      { id: 1, component_id: S2, component_assignment_id: s2Now.assignmentId, performed_at: '2026-11-01T10:00:00.000Z', service_type_name: 'Wax' },
      { id: 2, component_id: S2, component_assignment_id: s2Now.assignmentId, performed_at: '2026-12-01T10:00:00.000Z', service_type_name: 'Wax' },
      { id: 3, component_id: S2, component_assignment_id: s2Old.id, performed_at: '2026-01-01T10:00:00.000Z', service_type_name: 'Wax' },
    ]
    expect(servicesByAssignment(services).get(s2Now.assignmentId)).toBe(2)
    // The old S2 stint is out of this test's timeline (fresh ids), so only the two in range.
    const markers = serviceMarkers(services, t).get(t.changed[0].key)!
    expect(markers.map((m) => m.id)).toEqual([1, 2])
    expect(markers[0].leftPct).toBeGreaterThan(0)
  })
})

describe('readTimelineView', () => {
  const storage = (values: Record<string, string>) => ({ getItem: (key: string) => values[key] ?? null, setItem: () => {}, removeItem: () => {} })

  it('reads valid choices and falls back to 6 months, services off', () => {
    expect(readTimelineView(storage({ [BIKE_TIMELINE_STORAGE_KEYS.range]: 'all', [BIKE_TIMELINE_STORAGE_KEYS.services]: 'on' }))).toEqual({ range: 'all', services: true })
    expect(readTimelineView(storage({ [BIKE_TIMELINE_STORAGE_KEYS.range]: '5y', [BIKE_TIMELINE_STORAGE_KEYS.services]: 'yes' }))).toEqual({ range: '6m', services: false })
    expect(readTimelineView(null)).toEqual({ range: '6m', services: false })
  })
})
