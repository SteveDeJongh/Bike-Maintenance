// The home page's weekly chart (docs/dashboard.md, "Weekly chart"): the
// last 12 weeks from GET /activity/chart, through the Activity chart's
// helpers (activityChartModel) with home's own wording.
import { lastWeeksRange } from '../activity/dateRanges'
import {
  chartSubtitle,
  isChartMeasure,
  isChartSplit,
  MEASURES,
  type ActivityChartMeasure,
} from '../activity/chart/activityChartModel'
import { readDeviceChoice } from '../../utils/deviceChoice'
import type { CollapseStorage } from '../../utils/collapseState'
import { DASHBOARD_STORAGE_KEYS } from './dashboardSections'
import type { ActivityChartResponse, ActivityChartSplit } from '../../types/models'

export const WEEKLY_CHART_WEEKS = 12
export const DEFAULT_WEEKLY_MEASURE: ActivityChartMeasure = 'distance'
export const DEFAULT_WEEKLY_SPLIT: ActivityChartSplit = 'indoor'
// Indoor–Outdoor first: it's the default here.
export const WEEKLY_SPLIT_ORDER: ActivityChartSplit[] = ['indoor', 'bike']

// The measure and split remembered on this device (DASHBOARD_STORAGE_KEYS),
// defaults when missing or not a valid choice. Not Activity's saved ones.
export function readWeeklyChartView(storage?: CollapseStorage | null): { measure: ActivityChartMeasure; split: ActivityChartSplit } {
  return {
    measure: readDeviceChoice(DASHBOARD_STORAGE_KEYS.weeklyChartMeasure, isChartMeasure, DEFAULT_WEEKLY_MEASURE, storage),
    split: readDeviceChoice(DASHBOARD_STORAGE_KEYS.weeklyChartSplit, isChartSplit, DEFAULT_WEEKLY_SPLIT, storage),
  }
}

// The plot's height: 220px on its own, growing with the row when Up next
// beside it is taller, up to 420px (past that, bars would just stretch).
export const WEEKLY_CHART_MIN_HEIGHT = 220
export const WEEKLY_CHART_MAX_HEIGHT = 420

// The measured plot box's height, clamped; the minimum before it's measured.
export function weeklyPlotHeight(measured: number): number {
  if (!(measured > 0)) return WEEKLY_CHART_MIN_HEIGHT
  return Math.round(Math.min(Math.max(measured, WEEKLY_CHART_MIN_HEIGHT), WEEKLY_CHART_MAX_HEIGHT))
}

// The card's tallest: everything but the plot (header, legend, padding,
// borders: card minus plot box) plus the tallest plot. Undefined before
// both are measured. A taller Up next then leaves the card at this height
// instead of stretching it.
export function weeklyCardMaxHeight(cardHeight: number, plotBoxHeight: number): number | undefined {
  if (!(cardHeight > 0) || !(plotBoxHeight > 0)) return undefined
  return Math.round(cardHeight - plotBoxHeight + WEEKLY_CHART_MAX_HEIGHT)
}

// This week and the 11 before it: Monday 11 weeks back to today.
export function weeklyChartRange(now: Date = new Date()): { from: string; to: string } {
  return lastWeeksRange(WEEKLY_CHART_WEEKS, now)
}

// "Weekly distance", "Weekly rides"
export function weeklyChartTitle(measure: ActivityChartMeasure): string {
  return `Weekly ${MEASURES[measure].label.toLowerCase()}`
}

// "Last 12 weeks · avg 214 km/wk": averaged over the complete weeks only,
// since the current one is partial (the "This week" tile covers it).
export function weeklyChartSubtitle(data: ActivityChartResponse, measure: ActivityChartMeasure): string {
  return chartSubtitle(data, measure, new Date(), {
    rangeText: `Last ${WEEKLY_CHART_WEEKS} weeks`,
    withoutTotal: true,
    per: 'wk',
    completeOnly: true,
  })
}
