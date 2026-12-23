import { describe, expect, it } from 'vitest'
import {
  averagePerBucket,
  bucketActivityUrl,
  bucketCount,
  chartSubtitle,
  chartTitle,
  disabledBuckets,
  effectiveBucket,
  legendItems,
  partialLabel,
  rangeLabel,
  readActivityChartView,
  thinTicks,
  tooltipRows,
  tooltipTitle,
  barValueLabel,
  valueLabelsFit,
} from './activityChartModel'
import { bikeColor, NO_BIKE_COLOR } from '../../charts/bikeColor'
import type { ActivityChartBucket, ActivityChartResponse, ActivityChartSeries } from '../../../types/models'

const values = (distance: number, rides = 1) => ({
  distance_meters: distance,
  moving_time_seconds: 0,
  elevation_gain_meters: 0,
  ride_count: rides,
})

const soloist: ActivityChartSeries = { key: 'bike:12', label: 'Soloist', bike_id: 12, retired: false }
const oldBike: ActivityChartSeries = { key: 'bike:3', label: 'Allez', bike_id: 3, retired: true }
const colorOf = (id: number) => bikeColor(id, [3, 12])
const noBike: ActivityChartSeries = { key: 'no_bike', label: 'No bike', bike_id: null, retired: false }
const outdoor: ActivityChartSeries = { key: 'outdoor', label: 'Outdoor', bike_id: null, retired: false }
const indoor: ActivityChartSeries = { key: 'indoor', label: 'Indoor', bike_id: null, retired: false }

describe('bucketCount and disabledBuckets', () => {
  it('counts days, Monday weeks and calendar months like the server', () => {
    expect(bucketCount('2026-11-04', '2026-11-25', 'day')).toBe(22)
    expect(bucketCount('2026-11-04', '2026-11-25', 'week')).toBe(4) // Wed..Wed touches 4 weeks
    expect(bucketCount('2026-11-02', '2026-11-08', 'week')).toBe(1) // Mon..Sun
    expect(bucketCount('2026-11-08', '2026-11-09', 'week')).toBe(2) // Sun, then Mon
    expect(bucketCount('2025-12-31', '2026-01-01', 'month')).toBe(2)
  })

  it('counts across a DST change without losing a day', () => {
    expect(bucketCount('2026-03-01', '2026-03-31', 'day')).toBe(31)
  })

  it('disables only the choices that go over 400 buckets', () => {
    expect(disabledBuckets('2026-01-01', '2026-12-02')).toEqual([])
    expect(disabledBuckets('2025-01-01', '2026-12-02')).toEqual(['day'])
    expect(disabledBuckets('2025-01-01', '2026-02-04')).toEqual([]) // exactly 400 days
    expect(disabledBuckets('2025-01-01', '2026-02-05')).toEqual(['day'])
    expect(disabledBuckets('1990-01-01', '2026-12-02')).toEqual(['day', 'week', 'month'])
  })
})

describe('thinTicks', () => {
  it('labels every bucket when they fit', () => {
    expect(thinTicks(5, 600)).toEqual([0, 1, 2, 3, 4])
  })

  it('keeps labels about 72px apart', () => {
    // 31 days in 300px: 31 * 72 / 300 = 7.44 -> every 8th
    expect(thinTicks(31, 300)).toEqual([0, 8, 16, 24])
  })

  it('handles no buckets and a zero width', () => {
    expect(thinTicks(0, 500)).toEqual([])
    expect(thinTicks(3, 0)).toEqual([0])
  })
})

describe('tooltip', () => {
  const bucket: ActivityChartBucket = {
    start: '2026-11-02',
    end: '2026-11-09',
    partial: true,
    values: { 'bike:12': values(20_000), 'bike:3': values(50_000), no_bike: values(0, 0) },
  }

  it('lists non-zero series, largest first, with colours and retired marked', () => {
    const rows = tooltipRows(bucket, [soloist, oldBike, noBike], 'distance', colorOf)
    expect(rows.map((row) => [row.label, row.value, row.color])).toEqual([
      ['Allez (retired)', 50_000, colorOf(3)],
      ['Soloist', 20_000, colorOf(12)],
    ])
    expect(rows[0].formatted).toBe('50 km')
  })

  it('drops series missing from the bucket', () => {
    expect(tooltipRows({ ...bucket, values: {} }, [soloist, noBike], 'distance', colorOf)).toEqual([])
  })

  it('titles the bucket and says when it is partial', () => {
    expect(tooltipTitle(bucket, 'week')).toBe('Week of Nov 2')
    expect(tooltipTitle({ ...bucket, start: '2026-03-01' }, 'month')).toBe('March 2026')
    expect(partialLabel(bucket, 'week')).toBe('partial week')
    expect(partialLabel({ ...bucket, partial: false }, 'week')).toBeNull()
  })
})

describe('legendItems', () => {
  it('makes bikes clickable, but not No bike', () => {
    const { items, showAllBikes } = legendItems([soloist, noBike], 'bike', undefined, colorOf)
    expect(items.map((item) => [item.label, item.filterBikeId])).toEqual([
      ['Soloist', 12],
      ['No bike', null],
    ])
    expect(items[1].color).toBe(NO_BIKE_COLOR)
    expect(showAllBikes).toBe(false)
  })

  it('offers Show all bikes, and no clicks, while a bike filter is set', () => {
    const { items, showAllBikes } = legendItems([soloist], 'bike', 12, colorOf)
    expect(items.map((item) => item.filterBikeId)).toEqual([null])
    expect(showAllBikes).toBe(true)
  })

  it('never makes indoor/outdoor clickable', () => {
    const { items } = legendItems([outdoor, indoor], 'indoor', undefined, colorOf)
    expect(items.every((item) => item.filterBikeId === null)).toBe(true)
  })
})

describe('header', () => {
  const data: ActivityChartResponse = {
    bucket: 'month',
    auto_bucket: 'month',
    split: 'bike',
    from: '2026-01-01',
    to: '2026-12-02',
    range_source: 'explicit',
    series: [soloist],
    buckets: Array.from({ length: 12 }, (_, i) => ({
      start: `2026-${String(i + 1).padStart(2, '0')}-01`,
      end: '',
      partial: i === 11,
      values: {},
    })),
    totals: { distance_meters: 5_180_000, moving_time_seconds: 0, elevation_gain_meters: 0, ride_count: 150 },
  }
  const now = new Date(2026, 11, 2)

  it('titles by measure and split', () => {
    expect(chartTitle('distance', 'bike')).toBe('Distance by bike')
    expect(chartTitle('time', 'indoor')).toBe('Time, indoor vs outdoor')
  })

  it('averages over every bucket, partial and empty ones included', () => {
    expect(averagePerBucket(data, 'distance')).toBeCloseTo(5_180_000 / 12)
    expect(chartSubtitle(data, 'distance', now)).toBe('Jan 1 – Dec 2 · 5,180 km · avg 431.7 km/month')
    expect(chartSubtitle(data, 'rides', now)).toBe('Jan 1 – Dec 2 · 150 rides · avg 12.5 rides/month')
  })

  it('averages over complete buckets only when asked', () => {
    const weekly: ActivityChartResponse = {
      ...data,
      bucket: 'week',
      buckets: [
        { start: '2026-11-16', end: '2026-11-23', partial: false, values: { 'bike:12': values(200_000), no_bike: values(10_000) } },
        { start: '2026-11-23', end: '2026-11-30', partial: false, values: {} },
        { start: '2026-11-30', end: '2026-12-07', partial: true, values: { 'bike:12': values(30_000) } },
      ],
      totals: { distance_meters: 240_000, moving_time_seconds: 0, elevation_gain_meters: 0, ride_count: 3 },
    }
    expect(averagePerBucket(weekly, 'distance', { completeOnly: true })).toBe(105_000)
    expect(averagePerBucket(weekly, 'rides', { completeOnly: true })).toBe(1)
    expect(averagePerBucket(weekly, 'distance')).toBe(80_000)
    expect(averagePerBucket({ ...weekly, buckets: [weekly.buckets[2]] }, 'distance', { completeOnly: true })).toBe(0)
    expect(chartSubtitle(weekly, 'distance', now, { rangeText: 'Last 12 weeks', withoutTotal: true, per: 'wk', completeOnly: true })).toBe(
      'Last 12 weeks · avg 105 km/wk',
    )
  })

  it('says Last 12 months for All time, and adds years outside this year', () => {
    expect(rangeLabel({ ...data, range_source: 'all_time' }, now)).toBe('Last 12 months')
    expect(rangeLabel({ ...data, from: '2025-12-01', to: '2026-01-31' }, now)).toBe('Dec 1, 2025 – Jan 31, 2026')
    expect(rangeLabel({ ...data, from: '2025-03-01', to: '2025-06-30' }, now)).toBe('Mar 1 – Jun 30, 2025')
  })
})

describe('readActivityChartView', () => {
  it('reads the saved measure and split', () => {
    expect(readActivityChartView({ chart_measure: 'climbing', chart_split: 'indoor' })).toEqual({ measure: 'climbing', split: 'indoor' })
  })

  it('falls back to Distance by bike when unset or unknown', () => {
    expect(readActivityChartView({})).toEqual({ measure: 'distance', split: 'bike' })
    expect(readActivityChartView({ chart_measure: 'watts', chart_split: 'sport' })).toEqual({ measure: 'distance', split: 'bike' })
  })
})

describe('effectiveBucket', () => {
  it('keeps a pick while the date filter is unchanged', () => {
    expect(effectiveBucket({ unit: 'week', from: '2026-01-01', to: '2026-12-02' }, '2026-01-01', '2026-12-02')).toBe('week')
    expect(effectiveBucket({ unit: 'day' }, undefined, undefined)).toBe('day')
  })

  it('goes back to auto when the date filter changes', () => {
    expect(effectiveBucket({ unit: 'week', from: '2026-01-01', to: '2026-12-02' }, '2026-11-01', '2026-12-02')).toBeUndefined()
    expect(effectiveBucket({ unit: 'week' }, '2026-11-01', undefined)).toBeUndefined()
    expect(effectiveBucket(null, undefined, undefined)).toBeUndefined()
  })
})

describe('bucketActivityUrl', () => {
  const weekly = { series: [soloist, oldBike, noBike], to: '2026-12-02' }
  const full: ActivityChartBucket = { start: '2026-11-23', end: '2026-11-30', partial: false, values: {} }
  const current: ActivityChartBucket = { start: '2026-11-30', end: '2026-12-07', partial: true, values: {} }

  it('opens the week, rides only, through its last day', () => {
    expect(bucketActivityUrl(full, null, weekly)).toBe('/activity?kinds=ride&from=2026-11-23&to=2026-11-29')
  })

  it('ends the current partial week today', () => {
    expect(bucketActivityUrl(current, null, weekly)).toBe('/activity?kinds=ride&from=2026-11-30&to=2026-12-02')
  })

  it('adds the bike for a real bike segment, retired ones included', () => {
    expect(bucketActivityUrl(full, 'bike:12', weekly)).toBe('/activity?bike_id=12&kinds=ride&from=2026-11-23&to=2026-11-29')
    expect(bucketActivityUrl(full, 'bike:3', weekly)).toBe('/activity?bike_id=3&kinds=ride&from=2026-11-23&to=2026-11-29')
  })

  it('adds nothing for No bike, Other bikes or indoor/outdoor', () => {
    const other: ActivityChartSeries = { key: 'other_bikes', label: 'Other bikes (2)', bike_id: null, retired: false }
    const plain = '/activity?kinds=ride&from=2026-11-23&to=2026-11-29'
    expect(bucketActivityUrl(full, 'no_bike', weekly)).toBe(plain)
    expect(bucketActivityUrl(full, 'other_bikes', { ...weekly, series: [soloist, other] })).toBe(plain)
    expect(bucketActivityUrl(full, 'indoor', { series: [outdoor, indoor], to: '2026-12-02' })).toBe(plain)
    expect(bucketActivityUrl(current, 'outdoor', { series: [outdoor, indoor], to: '2026-12-02' })).toBe(
      '/activity?kinds=ride&from=2026-11-30&to=2026-12-02',
    )
  })

  it('crosses a month and a year', () => {
    const newYear: ActivityChartBucket = { start: '2025-12-29', end: '2026-01-05', partial: false, values: {} }
    expect(bucketActivityUrl(newYear, null, weekly)).toBe('/activity?kinds=ride&from=2025-12-29&to=2026-01-04')
  })
})

describe('values above the bars', () => {
  it('fit at 36px a bar or more', () => {
    expect(valueLabelsFit(12 * 36, 12)).toBe(true)
    expect(valueLabelsFit(12 * 35, 12)).toBe(false)
    expect(valueLabelsFit(500, 0)).toBe(false)
  })

  it('shows km, hours and rides without a unit, and nothing for zero', () => {
    expect(barValueLabel(780_400, 'distance', 'month')).toBe('780')
    expect(barValueLabel(1_240_000, 'distance', 'month')).toBe((1240).toLocaleString())
    expect(barValueLabel(0, 'distance', 'day')).toBe('')
    expect(barValueLabel(450, 'distance', 'day')).toBe((0.5).toLocaleString())
    expect(barValueLabel(5 * 3600 + 1800, 'time', 'day')).toBe((5.5).toLocaleString())
    expect(barValueLabel(42 * 3600 + 1800, 'time', 'month')).toBe('43')
    expect(barValueLabel(3, 'rides', 'month')).toBe('3')
  })
})
