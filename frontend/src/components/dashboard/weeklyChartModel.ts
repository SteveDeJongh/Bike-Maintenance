// The home page's weekly chart (docs/dashboard.md, "Weekly chart"): the
// last 12 weeks from GET /activity/chart, through the Activity chart's
// helpers (activityChartModel) with home's own wording.
import { lastWeeksRange } from '../activity/dateRanges'
import { chartSubtitle, MEASURES, type ActivityChartMeasure } from '../activity/chart/activityChartModel'
import type { ActivityChartResponse, ActivityChartSplit } from '../../types/models'

export const WEEKLY_CHART_WEEKS = 12
export const DEFAULT_WEEKLY_MEASURE: ActivityChartMeasure = 'distance'
export const DEFAULT_WEEKLY_SPLIT: ActivityChartSplit = 'indoor'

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
