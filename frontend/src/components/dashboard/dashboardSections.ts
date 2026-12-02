// The home page's per-device choices (localStorage, never per account),
// beside the other areas' key files (activity/activitySections.ts,
// component/componentSections.ts).
export const DASHBOARD_STORAGE_KEYS = {
  // The weekly chart's Measure and Split. Separate from Activity's saved
  // chart_measure / chart_split: changing one page doesn't change the other.
  weeklyChartMeasure: 'homePage.weeklyChart.measure',
  weeklyChartSplit: 'homePage.weeklyChart.split',
} as const
