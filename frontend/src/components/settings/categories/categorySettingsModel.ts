import { categoryLabel, COMPONENT_CATEGORIES } from '../../../constants'
import { componentState } from '../../../utils/componentState'
import { formatDistance } from '../../../utils/distance'
import { formatDuration } from '../../../utils/duration'
import type { CategoryServiceRequirement, ComponentCategorySetting, ComponentListItem } from '../../../types/models'

type Interval = Pick<CategoryServiceRequirement, 'distance_meters' | 'moving_time_seconds' | 'calendar_amount' | 'calendar_unit'>

// A requirement's interval as one phrase: "Every 200 km", "Every 6
// months", or every set dimension joined with "or" ("200 km or 6 months")
// -- whichever comes first makes it due.
export function formatRequirementInterval(requirement: Interval): string {
  const parts: string[] = []
  if (requirement.distance_meters != null) parts.push(formatDistance(requirement.distance_meters))
  if (requirement.moving_time_seconds != null) parts.push(formatDuration(requirement.moving_time_seconds))
  if (requirement.calendar_amount != null && requirement.calendar_unit != null) {
    parts.push(`${requirement.calendar_amount} ${requirement.calendar_unit}${requirement.calendar_amount === 1 ? '' : 's'}`)
  }
  if (parts.length === 0) return 'No interval set'
  return parts.length === 1 ? `Every ${parts[0]}` : parts.join(' or ')
}

// "chain" → "chains"; a label already ending in s stays as it is.
export function categoryPlural(category: string): string {
  const label = categoryLabel(category).toLowerCase()
  return label.endsWith('s') ? label : `${label}s`
}

export function categorySingular(category: string): string {
  return categoryLabel(category).toLowerCase()
}

type Override = Pick<ComponentCategorySetting, 'notifications_enabled' | 'warning_threshold_percent'>
type Global = { notifications_enabled: boolean; warning_threshold_percent: number }

// The expanded row's alert line: the category's own setting against the
// global default (NotificationSetting.effective_for's rule: a null field
// inherits).
export function categoryAlertLine(category: string, override: Override | undefined, global: Global): string {
  const enabled = override?.notifications_enabled ?? global.notifications_enabled
  if (!enabled) return 'Alerts off'
  const threshold = override?.warning_threshold_percent
  if (threshold != null) return `Alerts for ${categoryPlural(category)}: warn at ${threshold}% left (default ${global.warning_threshold_percent}%)`
  if (override?.notifications_enabled === true && !global.notifications_enabled) {
    return `Alerts on · warn at ${global.warning_threshold_percent}% left`
  }
  return `Uses the default (${global.warning_threshold_percent}%)`
}

// Non-retired parts per category (componentState's rule, so parts left on
// a retired bike don't count), from the Components list.
export function partCountsByCategory(
  components: (Pick<ComponentListItem, 'category' | 'retired_on' | 'current_bikes'> & { effectively_retired?: boolean })[],
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const component of components) {
    if (componentState(component) === 'retired') continue
    counts[component.category] = (counts[component.category] ?? 0) + 1
  }
  return counts
}

export function partCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'part' : 'parts'}`
}

export function isCustomCategory(category: string): boolean {
  return !(COMPONENT_CATEGORIES as readonly string[]).includes(category)
}

// Each category's requirement templates, in name order.
export function requirementsByCategory(templates: CategoryServiceRequirement[]): Record<string, CategoryServiceRequirement[]> {
  const byCategory: Record<string, CategoryServiceRequirement[]> = {}
  for (const template of [...templates].sort((a, b) => a.name.localeCompare(b.name))) {
    ;(byCategory[template.category] ??= []).push(template)
  }
  return byCategory
}

// /settings/component-categories, optionally with one category open.
export function categorySettingsPath(category?: string): string {
  return category ? `/settings/component-categories?open=${encodeURIComponent(category)}` : '/settings/component-categories'
}

export function slugifyCategory(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export type SwitchField = 'trackable' | 'allows_multiple_assignments' | 'rotates'

// The list's three switch columns: the header's label over its hint, and
// the word each switch's accessible name uses ("Chain rotates").
export const SWITCH_COLUMNS: { field: SwitchField; label: string; hint: string; name: string }[] = [
  { field: 'trackable', label: 'Tracked', hint: 'Offered on bike setup', name: 'tracked' },
  { field: 'allows_multiple_assignments', label: 'Several at once', hint: 'e.g. two tires', name: 'several at once' },
  { field: 'rotates', label: 'Rotates', hint: 'Rotation strip on Home', name: 'rotates' },
]

// A missing settings row behaves as its DB defaults (CLAUDE.md); a new
// custom category is created with these.
export const CATEGORY_DEFAULTS = {
  default_ride_context: 'both' as const,
  trackable: true,
  allows_multiple_assignments: false,
  rotates: false,
  notifications_enabled: null,
  warning_threshold_percent: null,
  common_brands: [] as string[],
}
