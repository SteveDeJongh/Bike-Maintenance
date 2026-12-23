// The bike page's distance chart (docs/frontend-ui.md, "Bike page"): which
// dates and bars each Date range asks GET /activity/chart for, the
// remembered switches, and the card's wording. Everything else (measures,
// the range label, the click-through) is the Activity chart's
// (activityChartModel).
import { toIsoDate } from '../activity/dateRanges'
import {
  averagePerBucket,
  bucketActivityUrl,
  MEASURES,
  rangeLabel,
  type ActivityChartMeasure,
} from '../activity/chart/activityChartModel'
import { readDeviceChoice } from '../../utils/deviceChoice'
import type { CollapseStorage } from '../../utils/collapseState'
import { BIKE_CHART_STORAGE_KEYS } from './bikeSectionsModel'
import type { ActivityChartBucket, ActivityChartResponse, ChartBucketUnit } from '../../types/models'

export type BikeChartMeasure = Extract<ActivityChartMeasure, 'distance' | 'time' | 'rides'>
export type BikeChartRange = 'week' | 'month' | 'year' | 'all'

export const BIKE_CHART_MEASURES: BikeChartMeasure[] = ['distance', 'time', 'rides']
export const BIKE_CHART_RANGES: BikeChartRange[] = ['week', 'month', 'year', 'all']
export const DEFAULT_BIKE_CHART_MEASURE: BikeChartMeasure = 'distance'
export const DEFAULT_BIKE_CHART_RANGE: BikeChartRange = 'year'

export const BIKE_CHART_RANGE_LABELS: Record<BikeChartRange, string> = { week: 'Week', month: 'Month', year: 'Year', all: 'All' }

export function isBikeChartMeasure(value: unknown): value is BikeChartMeasure {
  return (BIKE_CHART_MEASURES as unknown[]).includes(value)
}

export function isBikeChartRange(value: unknown): value is BikeChartRange {
  return (BIKE_CHART_RANGES as unknown[]).includes(value)
}

// The switches remembered on this device (shared by every bike), the
// defaults when missing or not a valid choice.
export function readBikeChartView(storage?: CollapseStorage | null): { measure: BikeChartMeasure; range: BikeChartRange } {
  return {
    measure: readDeviceChoice(BIKE_CHART_STORAGE_KEYS.measure, isBikeChartMeasure, DEFAULT_BIKE_CHART_MEASURE, storage),
    range: readDeviceChoice(BIKE_CHART_STORAGE_KEYS.range, isBikeChartRange, DEFAULT_BIKE_CHART_RANGE, storage),
  }
}

export interface BikeChartRequest {
  from: string
  to: string
  bucket: ChartBucketUnit
}

// A range's dates and bars, in the viewer's local time, always ending today:
// Week and Month are the last 7 and 30 days by day; Year is the 12 months
// ending with this one, by month, but never before the month of the bike's
// first ride (empty months before the bike existed would drag the average
// down); All is by month from the first ride's month. `firstRideOn` is an
// instant, so its month is taken in local time.
export function bikeChartRequest(range: BikeChartRange, firstRideOn: string | null, now: Date = new Date()): BikeChartRequest {
  const to = toIsoDate(now)
  const daysAgo = (days: number) => toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days))
  if (range === 'week') return { from: daysAgo(6), to, bucket: 'day' }
  if (range === 'month') return { from: daysAgo(29), to, bucket: 'day' }

  const yearStart = new Date(now.getFullYear(), now.getMonth() - 11, 1)
  const first = firstRideOn ? new Date(firstRideOn) : null
  const firstMonth = first && !Number.isNaN(first.getTime()) ? new Date(first.getFullYear(), first.getMonth(), 1) : null
  if (range === 'all' && firstMonth) return { from: toIsoDate(firstMonth), to, bucket: 'month' }
  const from = firstMonth && firstMonth > yearStart ? firstMonth : yearStart
  return { from: toIsoDate(from), to, bucket: 'month' }
}

// Which range a response was asked for: the first whose request matches its
// dates and bars. While a new range loads, the card shows the previous
// response, so its wording comes from the data, not the switch. (Year and
// All match the same request on a bike newer than a year; either reads the
// same.)
export function rangeOfResponse(
  data: Pick<ActivityChartResponse, 'from' | 'to' | 'bucket'>,
  firstRideOn: string | null,
  now: Date = new Date(),
): BikeChartRange | null {
  return (
    BIKE_CHART_RANGES.find((range) => {
      const request = bikeChartRequest(range, firstRideOn, now)
      return request.from === data.from && request.to === data.to && request.bucket === data.bucket
    }) ?? null
  )
}

const TITLE_MEASURE: Record<BikeChartMeasure, string> = { distance: 'Distance', time: 'Moving time', rides: 'Rides' }

// "Distance by month", "Moving time by day".
export function bikeChartTitle(measure: BikeChartMeasure, bucket: ChartBucketUnit): string {
  return `${TITLE_MEASURE[measure]} by ${bucket}`
}

// "Jan 1 – Dec 22 · 6,240 km": the range and its total. No average: the
// chart draws it.
export function bikeChartSubtitle(data: ActivityChartResponse, measure: BikeChartMeasure, now: Date = new Date()): string {
  const { format, valueKey } = MEASURES[measure]
  return `${rangeLabel(data, now)} · ${format(data.totals[valueKey])}`
}

const EMPTY_SPAN: Record<BikeChartRange, string | null> = { week: '7 days', month: '30 days', year: '12 months', all: null }

// The plot area's text when the range has no rides on this bike.
export function bikeChartEmptyMessage(range: BikeChartRange | null): string {
  const span = range ? EMPTY_SPAN[range] : null
  return span ? `No rides on this bike in the last ${span}` : 'No rides on this bike'
}

// Monthly bars only: the average over complete months (the current one is
// partial), or null with no complete month. With daily bars there are too
// many rest days for an average to mean anything.
export function bikeChartAverage(data: ActivityChartResponse, measure: BikeChartMeasure): number | null {
  if (data.bucket !== 'month' || !data.buckets.some((bucket) => !bucket.partial)) return null
  const average = averagePerBucket(data, measure, { completeOnly: true })
  return average > 0 ? average : null
}

export const bikeSeriesKey = (bikeId: number) => `bike:${bikeId}`

// Activity on a bar's day or month of rides on this bike. Always this
// bike's series, so a click beside the segment or Enter still filters.
export function bikeBucketUrl(bucket: ActivityChartBucket, bikeId: number, data: Pick<ActivityChartResponse, 'series' | 'to'>): string {
  return bucketActivityUrl(bucket, bikeSeriesKey(bikeId), data)
}
