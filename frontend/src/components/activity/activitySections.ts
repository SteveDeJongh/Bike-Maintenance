// The Activity page's folded state, remembered per device (useCollapsed's
// storageKey; never per account) -- the same mechanism as the component
// page's sections (component/componentSections.ts).
export const ACTIVITY_SECTION_STORAGE_KEYS = {
  // The chart card's "Hide".
  chart: 'activityPage.collapsed.chart',
} as const
