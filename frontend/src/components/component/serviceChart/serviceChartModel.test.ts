import { describe, expect, it } from 'vitest'
import {
  chartMarkers,
  chartTitle,
  chartWindow,
  clipData,
  currentLabel,
  cycleStats,
  cycleSummary,
  dimensionOptions,
  dimensionStatus,
  gapDimension,
  gapText,
  installationBands,
  markerTooltip,
  offBikeStretches,
  seriesData,
  warningBands,
} from './serviceChartModel'
import type { RequirementHistorySeries, ServiceRequirementHistory } from '../../../types/models'

const iso = (day: number) => new Date(Date.UTC(2026, 0, day, 12)).toISOString()
const ms = (day: number) => Date.parse(iso(day))

// Hot wax (500 km) at day 1, drip wax (250 km, no reset) at day 5, hot wax
// again at day 10 after 600 km (late), then 40 km. Installed on a second
// bike from day 8.
const distance: RequirementHistorySeries = {
  points: [
    { at: iso(1), position: 0, used: 0 },
    { at: iso(1), position: 0, used: 0 },
    { at: iso(1), position: 0, used: 0 },
    { at: iso(4), position: 100_000, used: 100_000 },
    { at: iso(9), position: 600_000, used: 600_000 },
    { at: iso(10), position: 600_000, used: 600_000 },
    { at: iso(10), position: 600_000, used: 0 },
    { at: iso(12), position: 640_000, used: 40_000 },
    { at: iso(14), position: 640_000, used: 40_000 },
  ],
  cycles: [
    { start_at: iso(1), start_position: 0, allowance: 500_000, setting_event_id: null, end_at: iso(1), peak_used: 0, late: false },
    { start_at: iso(1), start_position: 0, allowance: 500_000, setting_event_id: 1, end_at: iso(10), peak_used: 600_000, late: true },
    { start_at: iso(10), start_position: 600_000, allowance: 250_000, setting_event_id: 3, end_at: null, peak_used: 40_000, late: false },
  ],
  current: { used: 40_000, allowance: 250_000, remaining: 210_000 },
}

const history: ServiceRequirementHistory = {
  requirement: { id: 7, name: 'Chain lube', warning_threshold_percent: 5, dimensions: ['distance'], driving_dimension: 'distance' },
  installations: [
    { id: 1, bike: { id: 1, name: 'Soloist' }, ride_context: 'both', started_at: iso(1), ended_at: iso(8) },
    { id: 2, bike: { id: 2, name: 'Libre' }, ride_context: 'both', started_at: iso(8), ended_at: null },
  ],
  baseline_at: iso(1),
  now: iso(14),
  retired_on: null,
  dimensions: { distance },
  events: [
    { event_id: 1, performed_at: iso(1), service_type_id: 1, service_type_name: 'Hot wax', dimensions: { distance: { position: 0, reset: true, since_previous: null } } },
    { event_id: 2, performed_at: iso(5), service_type_id: 2, service_type_name: 'Drip wax', dimensions: { distance: { position: 100_000, reset: false, since_previous: 100_000 } } },
    { event_id: 3, performed_at: iso(10), service_type_id: 2, service_type_name: 'Drip wax', dimensions: { distance: { position: 600_000, reset: true, since_previous: 500_000 } } },
  ],
}

describe('seriesData: the stepped guide', () => {
  it("steps the allowance at a reset's after point, not its before point", () => {
    const data = seriesData(distance)
    expect(data.map((d) => d.allowance)).toEqual([500_000, 500_000, 500_000, 500_000, 500_000, 500_000, 250_000, 250_000, 250_000])
  })
})

describe('clipping to This installation', () => {
  it('starts at the installation with the interpolated value and the allowance in force', () => {
    const window = chartWindow(history, 'installation', 'distance')
    expect(window).toEqual({ from: ms(8), to: ms(14) })

    const clipped = clipData(seriesData(distance), window.from)
    // Day 8 is 4/5 of the way from day 4 (100 km) to day 9 (600 km).
    expect(clipped[0]).toEqual({ x: ms(8), used: 500_000, allowance: 500_000 })
    expect(clipped.slice(1).map((d) => d.x)).toEqual([ms(9), ms(10), ms(10), ms(12), ms(14)])
  })

  it('uses the whole life for Lifetime, and for a part on no bike', () => {
    expect(chartWindow(history, 'lifetime', 'distance').from).toBe(ms(1))
    const spare = { ...history, installations: history.installations.map((i) => ({ ...i, ended_at: iso(9) })) }
    expect(chartWindow(spare, 'installation', 'distance').from).toBe(ms(1))
  })

  it('clips each warning band to the window', () => {
    const bands = warningBands(distance, { from: ms(8), to: ms(14) }, 5)
    expect(bands).toEqual([
      { x1: ms(8), x2: ms(10), y1: 475_000, y2: 500_000 },
      { x1: ms(10), x2: ms(14), y1: 237_500, y2: 250_000 },
    ])
  })
})

describe('cycleStats', () => {
  it('Lifetime counts every real cycle, skipping the empty baseline', () => {
    const stats = cycleStats(distance.cycles, 'lifetime', { from: ms(1), to: ms(14) })
    expect(stats).toEqual({ count: 2, average: 600_000, late: 1 })
    expect(cycleSummary(stats, 'distance')).toBe('2 cycles · avg 600 km · 1 late')
  })

  it('This installation counts only cycles that started during it', () => {
    const stats = cycleStats(distance.cycles, 'installation', { from: ms(8), to: ms(14) })
    expect(stats).toEqual({ count: 1, average: null, late: 0 })
    expect(cycleSummary(stats, 'distance')).toBe('1 cycle · 0 late')
  })
})

describe('markers and their tooltips', () => {
  const markers = chartMarkers(history, 'distance', { from: ms(1), to: ms(14) })

  it('measures each marker from the cycle in force before it', () => {
    expect(markers.map((m) => [m.eventId, m.reset, m.usedBefore])).toEqual([
      [1, true, 0],
      [2, false, 100_000],
      [3, true, 600_000],
    ])
  })

  it('a reset marker', () => {
    const tooltip = markerTooltip(markers[2], 'distance')
    expect(tooltip.title).toBe('Drip wax')
    expect(tooltip.lines.slice(1)).toEqual(['600 km since the last reset'])
  })

  it("a marker that didn't reset says so", () => {
    expect(markerTooltip(markers[1], 'distance').lines.slice(1)).toEqual([
      '100 km since the last reset',
      "Didn't extend the due point",
    ])
  })

  it('counts days between dates on the days dimension', () => {
    const days: ServiceRequirementHistory = {
      ...history,
      dimensions: {
        days: {
          points: [],
          cycles: [{ start_at: iso(1), start_position: '2026-01-01', allowance: 90, setting_event_id: null, end_at: null, peak_used: 13, late: false }],
          current: { used: 13, allowance: 90, remaining: 77 },
        },
      },
      events: [{ event_id: 9, performed_at: iso(11), service_type_id: 1, service_type_name: 'Hot wax', dimensions: { days: { position: '2026-01-11', reset: false, since_previous: null } } }],
    }
    expect(chartMarkers(days, 'days', { from: ms(1), to: ms(14) })[0].usedBefore).toBe(10)
  })
})

describe('labels', () => {
  it('titles by dimension', () => {
    expect(chartTitle('Chain lube', 'distance')).toBe('Chain lube · km since service')
    expect(chartTitle('Fork', 'moving_time')).toBe('Fork · hours since service')
    expect(chartTitle('Sealant', 'days')).toBe('Sealant · days since service')
  })

  it('the current point: left, or over', () => {
    expect(currentLabel({ used: 196_000, allowance: 200_000, remaining: 4_000 }, 'distance')).toBe('196 km · 4 km left')
    expect(currentLabel({ used: 212_000, allowance: 200_000, remaining: -12_000 }, 'distance')).toBe('12 km over')
  })

  it('status matches compute_status', () => {
    expect(dimensionStatus({ used: 189_000, allowance: 200_000, remaining: 11_000 }, 5)).toBe('ok')
    expect(dimensionStatus({ used: 191_000, allowance: 200_000, remaining: 9_000 }, 5)).toBe('warning')
    expect(dimensionStatus({ used: 200_000, allowance: 200_000, remaining: 0 }, 5)).toBe('due')
  })
})

describe('Lifetime: installations and off-bike stretches', () => {
  const gapped: ServiceRequirementHistory = {
    ...history,
    installations: [
      { id: 1, bike: { id: 1, name: 'Soloist' }, ride_context: 'both', started_at: iso(1), ended_at: iso(5) },
      { id: 2, bike: { id: 2, name: 'Trainer' }, ride_context: 'indoor_only', started_at: iso(8), ended_at: iso(11) },
    ],
  }
  const window = { from: ms(1), to: ms(14) }

  it('labels a band per installation, marking indoor-only slots', () => {
    expect(installationBands(gapped, window).map((b) => [b.label, b.x1, b.x2])).toEqual([
      ['Soloist', ms(1), ms(5)],
      ['Trainer · indoor', ms(8), ms(11)],
    ])
  })

  it('dims the gap between installations and the time since the last ended', () => {
    expect(offBikeStretches(gapped, window)).toEqual([
      { x1: ms(5), x2: ms(8) },
      { x1: ms(11), x2: ms(14) },
    ])
  })

  it('merges overlapping installations, and has no stretch while installed', () => {
    const overlapping = {
      ...history,
      installations: [
        { id: 1, bike: { id: 1, name: 'A' }, ride_context: 'indoor_only' as const, started_at: iso(1), ended_at: null },
        { id: 2, bike: { id: 2, name: 'B' }, ride_context: 'indoor_only' as const, started_at: iso(3), ended_at: iso(6) },
      ],
    }
    expect(offBikeStretches(overlapping, window)).toEqual([])
  })
})

describe('dimensionOptions', () => {
  it('offers a switch only with more than one dimension', () => {
    expect(dimensionOptions(['distance'])).toEqual([])
    expect(dimensionOptions(['moving_time', 'days']).map((o) => o.label)).toEqual(['Hours', 'Days'])
  })
})

describe('gapText', () => {
  const event = (dimensions: ServiceRequirementHistory['events'][number]['dimensions']) => ({
    event_id: 1, performed_at: iso(1), service_type_id: 1, service_type_name: 'Wax', dimensions,
  })

  it('formats each dimension', () => {
    expect(gapText(event({ distance: { position: 0, reset: true, since_previous: 200_000 } }), 'distance')).toEqual({ text: '+200 km', reset: true })
    expect(gapText(event({ moving_time: { position: 0, reset: true, since_previous: 45_000 } }), 'moving_time')?.text).toBe('+12.5 hrs')
    expect(gapText(event({ days: { position: '2026-01-01', reset: true, since_previous: 28 } }), 'days')?.text).toBe('+28 days')
  })

  it('says "first" for the first one', () => {
    expect(gapText(event({ distance: { position: 0, reset: true, since_previous: null } }), 'distance')?.text).toBe('first')
  })

  it('keeps the value for a service that did not reset, flagged', () => {
    expect(gapText(event({ distance: { position: 0, reset: false, since_previous: 30_000 } }), 'distance')).toEqual({ text: '+30 km', reset: false })
  })

  it('has nothing for an event outside the filter, or a missing dimension', () => {
    expect(gapText(undefined, 'distance')).toBeNull()
    expect(gapText(event({}), 'days')).toBeNull()
  })

  it("uses the chart's dimension only for the charted requirement", () => {
    const twoDims = { ...history, requirement: { ...history.requirement, dimensions: ['distance', 'days'] as ('distance' | 'days')[] }, dimensions: { ...history.dimensions, days: distance } }
    expect(gapDimension(twoDims, 7, 'days')).toBe('days')
    expect(gapDimension(twoDims, 8, 'days')).toBe('distance')
  })
})
