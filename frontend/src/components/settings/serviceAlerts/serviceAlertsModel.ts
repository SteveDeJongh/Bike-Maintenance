import type { CategoryServiceRequirement, ComponentCategorySetting } from '../../../types/models'

const DAYS_PER_UNIT = { day: 1, week: 7, month: 30, year: 365 } as const

export interface ServiceAlertExample {
  // "Example: wax every 200 km"
  label: string
  unit: 'km' | 'days'
  interval: number
  // Where "soon" starts, in the same unit.
  soonAt: number
  // soonAt / interval, for the bar's teal part.
  soonFraction: number
  // "0 km · Soon from 190 km · Due at 200 km"
  scale: string
}

type Template = Pick<CategoryServiceRequirement, 'category' | 'name' | 'distance_meters' | 'calendar_amount' | 'calendar_unit'>

function firstBy(templates: Template[], categoryOrder: string[]): Template[] {
  const rank = (category: string) => {
    const index = categoryOrder.indexOf(category)
    return index === -1 ? Number.MAX_SAFE_INTEGER : index
  }
  return [...templates].sort((a, b) => rank(a.category) - rank(b.category) || a.name.localeCompare(b.name))
}

// Service alerts' "Warn me early" example, from the user's own requirements:
// the first distance-based one (in the app's category order, then name),
// else the first calendar one in days (a month as 30), else none. "Soon"
// starts once pct% of the interval is left -- RequirementStatus's rule
// (warning when the remaining fraction <= pct / 100).
export function serviceAlertExample(templates: Template[], categoryOrder: string[], pct: number): ServiceAlertExample | null {
  const ordered = firstBy(templates, categoryOrder)
  const distance = ordered.find((template) => template.distance_meters != null && template.distance_meters > 0)
  const calendar = ordered.find((template) => template.calendar_amount != null && template.calendar_unit != null && template.calendar_amount > 0)
  const chosen = distance ?? calendar
  if (!chosen) return null

  const unit = distance ? 'km' : 'days'
  const interval = distance ? Math.round(distance.distance_meters! / 1000) : calendar!.calendar_amount! * DAYS_PER_UNIT[calendar!.calendar_unit!]
  const clamped = Math.min(100, Math.max(0, pct))
  const soonAt = Math.round(interval * (1 - clamped / 100))
  const amount = (value: number) => `${value.toLocaleString()} ${unit === 'days' && value === 1 ? 'day' : unit}`

  return {
    label: `Example: ${chosen.name.toLowerCase()} every ${amount(interval)}`,
    unit,
    interval,
    soonAt,
    soonFraction: interval > 0 ? soonAt / interval : 0,
    scale: `${amount(0)} · Soon from ${amount(soonAt)} · Due at ${amount(interval)}`,
  }
}

export interface CategoryOverrideRow {
  category: string
  text: string
}

// The categories with their own alert setting (either field set), and what
// each says: "Warn at 10% left", "Alerts off", "Alerts off · warn at 10%",
// "Alerts on" (forced on), or "Alerts on · warn at 10% left".
export function categoryOverrides(
  settings: Pick<ComponentCategorySetting, 'category' | 'notifications_enabled' | 'warning_threshold_percent'>[],
  categoryOrder: string[],
): CategoryOverrideRow[] {
  const rows: CategoryOverrideRow[] = []
  for (const setting of settings) {
    const { notifications_enabled: enabled, warning_threshold_percent: pct } = setting
    if (enabled == null && pct == null) continue
    let text: string
    if (enabled === false) text = pct != null ? `Alerts off · warn at ${pct}%` : 'Alerts off'
    else if (enabled === true) text = pct != null ? `Alerts on · warn at ${pct}% left` : 'Alerts on'
    else text = `Warn at ${pct}% left`
    rows.push({ category: setting.category, text })
  }
  const rank = (category: string) => {
    const index = categoryOrder.indexOf(category)
    return index === -1 ? Number.MAX_SAFE_INTEGER : index
  }
  return rows.sort((a, b) => rank(a.category) - rank(b.category))
}

// Today's rule: a whole number from 0 to 100 (NotificationSetting's
// validation), or an inline error instead of saving.
export function thresholdError(value: number | ''): string | null {
  if (value === '' || !Number.isInteger(value) || value < 0 || value > 100) return 'Enter a whole number from 0 to 100'
  return null
}
