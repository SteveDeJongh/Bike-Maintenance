import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  bikeBucketUrl,
  bikeChartAverage,
  bikeChartEmptyMessage,
  bikeChartRequest,
  bikeChartTitle,
  rangeOfResponse,
  readBikeChartView,
} from './bikeDistanceChartModel'
import { BIKE_CHART_STORAGE_KEYS } from './bikeSectionsModel'
import type { ActivityChartBucket, ActivityChartResponse } from '../../types/models'

// Local dates come from the process's time zone, as in the browser.
const originalTz = process.env.TZ
beforeEach(() => {
  process.env.TZ = 'UTC'
})
afterEach(() => {
  process.env.TZ = originalTz
})

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12)
const OLD_BIKE = '2020-03-14T09:00:00Z'

describe('bikeChartRequest', () => {
  it('asks for each range, ending today', () => {
    const now = at(2026, 12, 22)
    expect(bikeChartRequest('week', OLD_BIKE, now)).toEqual({ from: '2026-12-16', to: '2026-12-22', bucket: 'day' })
    expect(bikeChartRequest('month', OLD_BIKE, now)).toEqual({ from: '2026-11-23', to: '2026-12-22', bucket: 'day' })
    expect(bikeChartRequest('year', OLD_BIKE, now)).toEqual({ from: '2026-01-01', to: '2026-12-22', bucket: 'month' })
    expect(bikeChartRequest('all', OLD_BIKE, now)).toEqual({ from: '2020-03-01', to: '2026-12-22', bucket: 'month' })
  })

  it('crosses a year boundary', () => {
    const now = at(2027, 1, 3)
    expect(bikeChartRequest('week', OLD_BIKE, now).from).toBe('2026-12-28')
    expect(bikeChartRequest('month', OLD_BIKE, now).from).toBe('2026-12-05')
    expect(bikeChartRequest('year', OLD_BIKE, now).from).toBe('2026-02-01')
  })

  it('works on the 1st of a month', () => {
    const now = at(2026, 3, 1)
    expect(bikeChartRequest('week', OLD_BIKE, now).from).toBe('2026-02-23')
    expect(bikeChartRequest('month', OLD_BIKE, now).from).toBe('2026-01-31')
    expect(bikeChartRequest('year', OLD_BIKE, now)).toEqual({ from: '2025-04-01', to: '2026-03-01', bucket: 'month' })
  })

  it('works on the 31st of a month', () => {
    const now = at(2026, 5, 31)
    expect(bikeChartRequest('month', OLD_BIKE, now).from).toBe('2026-05-02')
    expect(bikeChartRequest('year', OLD_BIKE, now)).toEqual({ from: '2025-06-01', to: '2026-05-31', bucket: 'month' })
  })

  it('starts Year and All at the first ride month for a bike first ridden last month', () => {
    const now = at(2026, 12, 22)
    const firstRide = '2026-11-15T08:00:00Z'
    expect(bikeChartRequest('year', firstRide, now).from).toBe('2026-11-01')
    expect(bikeChartRequest('all', firstRide, now).from).toBe('2026-11-01')
    expect(bikeChartRequest('week', firstRide, now).from).toBe('2026-12-16')
  })

  it("takes the first ride's month in local time", () => {
    process.env.TZ = 'America/Vancouver' // UTC-7 in July: still June 30
    expect(bikeChartRequest('year', '2026-07-01T03:00:00Z', at(2026, 12, 22)).from).toBe('2026-06-01')

    process.env.TZ = 'Pacific/Auckland' // UTC+12 in June: already July 1
    expect(bikeChartRequest('all', '2026-06-30T13:00:00Z', at(2026, 12, 22)).from).toBe('2026-07-01')
  })

  it('falls back to 12 months without a first ride', () => {
    expect(bikeChartRequest('all', null, at(2026, 12, 22)).from).toBe('2026-01-01')
  })
})

describe('rangeOfResponse', () => {
  it('names the range a response was asked for', () => {
    const now = at(2026, 12, 22)
    expect(rangeOfResponse({ from: '2026-11-23', to: '2026-12-22', bucket: 'day' }, OLD_BIKE, now)).toBe('month')
    expect(rangeOfResponse({ from: '2020-03-01', to: '2026-12-22', bucket: 'month' }, OLD_BIKE, now)).toBe('all')
    expect(rangeOfResponse({ from: '2026-12-01', to: '2026-12-22', bucket: 'day' }, OLD_BIKE, now)).toBeNull()
  })
})

describe('readBikeChartView', () => {
  const storage = (values: Record<string, string>) => ({
    getItem: (key: string) => values[key] ?? null,
    setItem: () => {},
    removeItem: () => {},
  })

  it('reads valid stored choices', () => {
    const stored = storage({ [BIKE_CHART_STORAGE_KEYS.measure]: 'rides', [BIKE_CHART_STORAGE_KEYS.range]: 'all' })
    expect(readBikeChartView(stored)).toEqual({ measure: 'rides', range: 'all' })
  })

  it('falls back to Distance and Year for invalid ones', () => {
    // Climbing is an Activity measure, but not one of this card's.
    const stored = storage({ [BIKE_CHART_STORAGE_KEYS.measure]: 'climbing', [BIKE_CHART_STORAGE_KEYS.range]: 'decade' })
    expect(readBikeChartView(stored)).toEqual({ measure: 'distance', range: 'year' })
  })

  it('falls back to Distance and Year when missing', () => {
    expect(readBikeChartView(storage({}))).toEqual({ measure: 'distance', range: 'year' })
    expect(readBikeChartView(null)).toEqual({ measure: 'distance', range: 'year' })
  })
})

describe('titles and empty messages', () => {
  it('titles each measure by day or month', () => {
    expect(bikeChartTitle('distance', 'day')).toBe('Distance by day')
    expect(bikeChartTitle('time', 'month')).toBe('Moving time by month')
    expect(bikeChartTitle('rides', 'month')).toBe('Rides by month')
  })

  it('says how far back there were no rides', () => {
    expect(bikeChartEmptyMessage('week')).toBe('No rides on this bike in the last 7 days')
    expect(bikeChartEmptyMessage('month')).toBe('No rides on this bike in the last 30 days')
    expect(bikeChartEmptyMessage('year')).toBe('No rides on this bike in the last 12 months')
    expect(bikeChartEmptyMessage('all')).toBe('No rides on this bike')
  })
})

const values = (km: number) => ({ distance_meters: km * 1000, moving_time_seconds: km * 120, elevation_gain_meters: 0, ride_count: km > 0 ? 1 : 0 })

function monthly(kms: number[], { lastPartial = true } = {}): ActivityChartResponse {
  const buckets: ActivityChartBucket[] = kms.map((km, i) => ({
    start: `2026-${String(i + 1).padStart(2, '0')}-01`,
    end: i === 11 ? '2027-01-01' : `2026-${String(i + 2).padStart(2, '0')}-01`,
    partial: lastPartial && i === kms.length - 1,
    values: km > 0 ? { 'bike:7': values(km) } : {},
  }))
  const total = kms.reduce((sum, km) => sum + km, 0)
  return {
    bucket: 'month',
    auto_bucket: 'month',
    split: 'bike',
    from: buckets[0].start,
    to: '2026-12-22',
    range_source: 'explicit',
    series: [{ key: 'bike:7', label: 'Soloist', bike_id: 7, retired: false }],
    buckets,
    totals: values(total),
  }
}

describe('bikeChartAverage', () => {
  it('averages complete months, leaving out the partial current one', () => {
    expect(bikeChartAverage(monthly([100, 300, 20]), 'distance')).toBe(200_000)
  })

  it('is absent with no complete month', () => {
    expect(bikeChartAverage(monthly([40]), 'distance')).toBeNull()
  })

  it('is absent for daily bars', () => {
    expect(bikeChartAverage({ ...monthly([100, 300, 20]), bucket: 'day' }, 'distance')).toBeNull()
  })
})

describe('bikeBucketUrl', () => {
  const data = monthly([100, 300, 20])

  it('opens a day on this bike', () => {
    const day = { start: '2026-12-20', end: '2026-12-21', partial: false, values: {} }
    expect(bikeBucketUrl(day, 7, data)).toBe('/activity?bike_id=7&kinds=ride&from=2026-12-20&to=2026-12-20')
  })

  it('opens a full month on this bike', () => {
    expect(bikeBucketUrl(data.buckets[1], 7, data)).toBe('/activity?bike_id=7&kinds=ride&from=2026-02-01&to=2026-02-28')
  })

  it('ends the current partial month today', () => {
    const current = { start: '2026-12-01', end: '2027-01-01', partial: true, values: {} }
    expect(bikeBucketUrl(current, 7, data)).toBe('/activity?bike_id=7&kinds=ride&from=2026-12-01&to=2026-12-22')
  })
})
