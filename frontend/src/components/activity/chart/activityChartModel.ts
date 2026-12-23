// The Activity chart's pure logic (docs/rides-and-activity.md, "Activity
// chart"): measures, bucket counts and the 400-bucket cap, axis labels and
// their thinning, the tooltip's rows, the legend and the header text. The
// data is GET /activity/chart's payload as it comes.
import { formatDistance } from '../../../utils/distance'
import { formatDuration } from '../../../utils/duration'
import { formatElevation } from '../../../utils/elevation'
import { MIN_TICK_SPACING } from '../../charts/timeAxis'
import { activityUrl } from '../activityUrl'
import { toIsoDate } from '../dateRanges'
import { INDOOR_COLOR, NO_BIKE_COLOR, OTHER_BIKES_COLOR, OUTDOOR_COLOR, type BikeColorOf } from '../../charts/bikeColor'
import type {
  ActivityChartBucket,
  ActivityChartResponse,
  ActivityChartSeries,
  ActivityChartSplit,
  ActivityChartValues,
  ChartBucketUnit,
  TableViewPreferenceData,
} from '../../../types/models'

export type ActivityChartMeasure = 'distance' | 'time' | 'climbing' | 'rides'

export const ACTIVITY_CHART_MEASURES: ActivityChartMeasure[] = ['distance', 'time', 'climbing', 'rides']
export const ACTIVITY_CHART_SPLITS: ActivityChartSplit[] = ['bike', 'indoor']
export const CHART_BUCKET_UNITS: ChartBucketUnit[] = ['day', 'week', 'month']
export const DEFAULT_CHART_MEASURE: ActivityChartMeasure = 'distance'
export const DEFAULT_CHART_SPLIT: ActivityChartSplit = 'bike'

// Activity::Chart::MAX_BUCKETS: the server refuses more, so the picker
// disables any bucket that would go over.
export const MAX_CHART_BUCKETS = 400

export function isChartMeasure(value: unknown): value is ActivityChartMeasure {
  return (ACTIVITY_CHART_MEASURES as unknown[]).includes(value)
}

export function isChartSplit(value: unknown): value is ActivityChartSplit {
  return (ACTIVITY_CHART_SPLITS as unknown[]).includes(value)
}

// The chart's saved measure and split, from the activity_log preference
// (chart_measure / chart_split), defaults when unset or unknown.
export function readActivityChartView(data: TableViewPreferenceData): { measure: ActivityChartMeasure; split: ActivityChartSplit } {
  return {
    measure: isChartMeasure(data.chart_measure) ? data.chart_measure : DEFAULT_CHART_MEASURE,
    split: isChartSplit(data.chart_split) ? data.chart_split : DEFAULT_CHART_SPLIT,
  }
}

// A picked bucket, remembered with the date filter it was picked under.
export interface BucketChoice {
  unit: ChartBucketUnit
  from?: string
  to?: string
}

// The bucket to ask for: the pick while the date filter is the one it was
// made under, otherwise none (the server's auto pick) -- so changing the
// date filter goes back to auto.
export function effectiveBucket(choice: BucketChoice | null, from?: string, to?: string): ChartBucketUnit | undefined {
  return choice && choice.from === from && choice.to === to ? choice.unit : undefined
}

function formatRides(count: number): string {
  const text = count.toLocaleString(undefined, { maximumFractionDigits: 1 })
  return `${text} ${count === 1 ? 'ride' : 'rides'}`
}

interface MeasureDef {
  label: string
  valueKey: keyof ActivityChartValues
  format: (value: number) => string
  axis: (value: number) => string
}

export const MEASURES: Record<ActivityChartMeasure, MeasureDef> = {
  distance: { label: 'Distance', valueKey: 'distance_meters', format: formatDistance, axis: formatDistance },
  time: { label: 'Time', valueKey: 'moving_time_seconds', format: formatDuration, axis: formatDuration },
  climbing: { label: 'Climbing', valueKey: 'elevation_gain_meters', format: formatElevation, axis: formatElevation },
  rides: { label: 'Rides', valueKey: 'ride_count', format: formatRides, axis: (value) => value.toLocaleString() },
}

export const BUCKET_LABELS: Record<ChartBucketUnit, string> = { day: 'Day', week: 'Week', month: 'Month' }

// --- dates (local YYYY-MM-DD, as the API sends them) ---

export function parseLocalDate(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

// Whole days from a to b, ignoring DST (counted on UTC calendar days).
function dayDiff(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

// Days back to that date's Monday (the list's week bands start Monday).
function mondayOffset(iso: string): number {
  const day = parseLocalDate(iso).getDay() // 0 Sun .. 6 Sat
  return day === 0 ? 6 : day - 1
}

// How many buckets from..to makes -- Activity::TimeBuckets.count.
export function bucketCount(from: string, to: string, unit: ChartBucketUnit): number {
  if (unit === 'day') return dayDiff(from, to) + 1
  if (unit === 'week') return (dayDiff(from, to) + mondayOffset(from) - mondayOffset(to)) / 7 + 1
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  return ty * 12 + tm - (fy * 12 + fm) + 1
}

// The bucket choices that would go over the cap for this range.
export function disabledBuckets(from: string, to: string): ChartBucketUnit[] {
  return CHART_BUCKET_UNITS.filter((unit) => bucketCount(from, to, unit) > MAX_CHART_BUCKETS)
}

// --- x-axis ---

// The indexes of the buckets that get a label: every nth, so labels sit
// at least `spacing` px apart across the plot's width.
export function thinTicks(count: number, plotWidth: number, spacing = MIN_TICK_SPACING): number[] {
  if (count <= 0) return []
  const step = Math.max(1, Math.ceil((count * spacing) / Math.max(plotWidth, 1)))
  const ticks: number[] = []
  for (let i = 0; i < count; i += step) ticks.push(i)
  return ticks
}

// "Nov 3" for a day or a week (its start); "Mar" for a month, with the
// year on January and, when the range spans years, on the first label.
export function axisLabel(start: string, unit: ChartBucketUnit, { withYear = false } = {}): string {
  const date = parseLocalDate(start)
  if (unit !== 'month') return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const year = withYear || date.getMonth() === 0
  return date.toLocaleDateString(undefined, year ? { month: 'short', year: 'numeric' } : { month: 'short' })
}

export function spansYears(data: Pick<ActivityChartResponse, 'from' | 'to'>): boolean {
  return data.from.slice(0, 4) !== data.to.slice(0, 4)
}

// --- values above the bars (an optional mode, in place of the y-axis) ---

// Each bar needs about this much room for its value; narrower bars (All on
// an old bike, or a phone) get the y-axis instead.
export const MIN_VALUE_LABEL_SLOT = 36

export function valueLabelsFit(plotWidth: number, bucketCount: number): boolean {
  return bucketCount > 0 && plotWidth / bucketCount >= MIN_VALUE_LABEL_SLOT
}

// A bar's value with no unit ("780"): km, hours or rides, whole numbers
// except hours on daily bars (one decimal) and anything under 1. Nothing
// for zero.
export function barValueLabel(value: number, measure: ActivityChartMeasure, unit: ChartBucketUnit): string {
  if (!(value > 0)) return ''
  const amount = measure === 'distance' ? value / 1000 : measure === 'time' ? value / 3600 : value
  const decimals = (measure === 'time' && unit === 'day') || amount < 1 ? 1 : 0
  return amount.toLocaleString(undefined, { maximumFractionDigits: decimals })
}

// --- tooltip ---

export function tooltipTitle(bucket: ActivityChartBucket, unit: ChartBucketUnit): string {
  const date = parseLocalDate(bucket.start)
  if (unit === 'day') return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  if (unit === 'week') return `Week of ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

// "partial week" when the range cuts the bucket; null otherwise.
export function partialLabel(bucket: ActivityChartBucket, unit: ChartBucketUnit): string | null {
  return bucket.partial ? `partial ${unit}` : null
}

// `colorOf`: useBikeColor()'s per-user bike colour.
export function seriesColor(series: ActivityChartSeries, colorOf: BikeColorOf): string {
  if (series.bike_id != null) return colorOf(series.bike_id)
  if (series.key === 'outdoor') return OUTDOOR_COLOR
  if (series.key === 'indoor') return INDOOR_COLOR
  if (series.key === 'other_bikes') return OTHER_BIKES_COLOR
  return NO_BIKE_COLOR
}

export function seriesLabel(series: ActivityChartSeries): string {
  return series.retired ? `${series.label} (retired)` : series.label
}

export function bucketValue(bucket: ActivityChartBucket, key: string, measure: ActivityChartMeasure): number {
  return bucket.values[key]?.[MEASURES[measure].valueKey] ?? 0
}

export interface TooltipRow {
  key: string
  label: string
  color: string
  value: number
  formatted: string
}

// Each series with a value in this bucket, largest first.
export function tooltipRows(
  bucket: ActivityChartBucket,
  series: ActivityChartSeries[],
  measure: ActivityChartMeasure,
  colorOf: BikeColorOf,
): TooltipRow[] {
  return series
    .map((s) => ({ key: s.key, label: seriesLabel(s), color: seriesColor(s, colorOf), value: bucketValue(bucket, s.key, measure) }))
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value)
    .map((row) => ({ ...row, formatted: MEASURES[measure].format(row.value) }))
}

export function bucketTotal(bucket: ActivityChartBucket, series: ActivityChartSeries[], measure: ActivityChartMeasure): number {
  return series.reduce((sum, s) => sum + bucketValue(bucket, s.key, measure), 0)
}

// One row per bucket for the bar chart: its start plus each series' value.
export function chartRows(data: ActivityChartResponse, measure: ActivityChartMeasure): Record<string, string | number>[] {
  return data.buckets.map((bucket) => {
    const row: Record<string, string | number> = { start: bucket.start }
    for (const s of data.series) row[s.key] = bucketValue(bucket, s.key, measure)
    return row
  })
}

// --- legend ---

export interface LegendItem {
  key: string
  label: string
  color: string
  // Set when clicking the item filters the page to that bike.
  filterBikeId: number | null
}

// The legend under the chart. A bike filters the page when clicked; with
// a bike filter set the chart shows only that bike, and the legend offers
// "Show all bikes" instead. No bike, Other bikes and indoor/outdoor are
// never clickable.
export function legendItems(
  series: ActivityChartSeries[],
  split: ActivityChartSplit,
  bikeFilterId: number | undefined,
  colorOf: BikeColorOf,
): { items: LegendItem[]; showAllBikes: boolean } {
  const filtered = bikeFilterId != null
  return {
    items: series.map((s) => ({
      key: s.key,
      label: seriesLabel(s),
      color: seriesColor(s, colorOf),
      filterBikeId: split === 'bike' && !filtered && s.bike_id != null ? s.bike_id : null,
    })),
    showAllBikes: filtered,
  }
}

// --- header ---

export function chartTitle(measure: ActivityChartMeasure, split: ActivityChartSplit): string {
  const label = MEASURES[measure].label
  return split === 'bike' ? `${label} by bike` : `${label}, indoor vs outdoor`
}

// "Jan 1 – Dec 2", with years when the range isn't all this year, or
// "Last 12 months" when it came from All time.
export function rangeLabel(data: Pick<ActivityChartResponse, 'from' | 'to' | 'range_source'>, now: Date = new Date()): string {
  if (data.range_source === 'all_time') return 'Last 12 months'
  const from = parseLocalDate(data.from)
  const to = parseLocalDate(data.to)
  const short: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  const long: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }
  const sameYear = from.getFullYear() === to.getFullYear()
  const thisYear = sameYear && to.getFullYear() === now.getFullYear()
  const fromText = from.toLocaleDateString(undefined, sameYear ? short : long)
  const toText = to.toLocaleDateString(undefined, thisYear ? short : long)
  return fromText === toText ? fromText : `${fromText} – ${toText}`
}

export interface AverageOptions {
  // Average over complete buckets only, leaving out partial ones (the
  // home card's current week, which "This week" already covers and which
  // drags the average down early in the week).
  completeOnly?: boolean
}

// The average per bucket: by default the total over every bucket shown,
// partial and empty ones included.
export function averagePerBucket(
  data: Pick<ActivityChartResponse, 'buckets' | 'totals'>,
  measure: ActivityChartMeasure,
  { completeOnly = false }: AverageOptions = {},
): number {
  const { valueKey } = MEASURES[measure]
  if (!completeOnly) return data.buckets.length > 0 ? data.totals[valueKey] / data.buckets.length : 0
  const complete = data.buckets.filter((bucket) => !bucket.partial)
  const sum = complete.reduce(
    (total, bucket) => total + Object.values(bucket.values).reduce((acc, values) => acc + (values?.[valueKey] ?? 0), 0),
    0,
  )
  return complete.length > 0 ? sum / complete.length : 0
}

export interface SubtitleOptions extends AverageOptions {
  // Replaces the range ("Last 12 weeks").
  rangeText?: string
  // Leave out the total.
  withoutTotal?: boolean
  // The unit after "avg X/" (default: the bucket, "week").
  per?: string
}

// "Jan 1 – Dec 2 · 5,180 km · avg 431.7 km/month", or with options, the
// home card's "Last 12 weeks · avg 214 km/wk".
export function chartSubtitle(
  data: ActivityChartResponse,
  measure: ActivityChartMeasure,
  now: Date = new Date(),
  { rangeText, withoutTotal = false, per, completeOnly }: SubtitleOptions = {},
): string {
  const { format, valueKey } = MEASURES[measure]
  return [
    rangeText ?? rangeLabel(data, now),
    withoutTotal ? null : format(data.totals[valueKey]),
    `avg ${format(averagePerBucket(data, measure, { completeOnly }))}/${per ?? data.bucket}`,
  ]
    .filter((part) => part != null)
    .join(' · ')
}

// --- click-through ---

// The Activity page showing a bucket's rides: its days (the last one
// clipped to the chart's range, so the current week ends today), plus the
// bike when the click was on a real bike's segment (not No bike, Other
// bikes or indoor/outdoor).
export function bucketActivityUrl(
  bucket: ActivityChartBucket,
  seriesKey: string | null,
  data: Pick<ActivityChartResponse, 'series' | 'to'>,
): string {
  const lastDay = parseLocalDate(bucket.end)
  lastDay.setDate(lastDay.getDate() - 1)
  const lastIso = toIsoDate(lastDay)
  const bikeId = seriesKey ? data.series.find((s) => s.key === seriesKey)?.bike_id : null
  return activityUrl({
    from: bucket.start,
    to: lastIso < data.to ? lastIso : data.to,
    kinds: ['ride'],
    bikeId: bikeId ?? undefined,
  })
}
