import { describe, expect, it } from 'vitest'
import {
  categoryAlertLine,
  categorySettingsPath,
  formatRequirementInterval,
  isCustomCategory,
  partCountLabel,
  partCountsByCategory,
  requirementsByCategory,
} from './categorySettingsModel'
import type { CategoryServiceRequirement } from '../../../types/models'

const none = { distance_meters: null, moving_time_seconds: null, calendar_amount: null, calendar_unit: null }

describe('the requirement interval', () => {
  it('reads one dimension as "Every …"', () => {
    expect(formatRequirementInterval({ ...none, distance_meters: 200_000 })).toBe('Every 200 km')
    expect(formatRequirementInterval({ ...none, calendar_amount: 6, calendar_unit: 'month' })).toBe('Every 6 months')
    expect(formatRequirementInterval({ ...none, calendar_amount: 1, calendar_unit: 'year' })).toBe('Every 1 year')
    expect(formatRequirementInterval({ ...none, moving_time_seconds: 36_000 })).toBe('Every 10 hrs')
  })

  it('joins several with "or", whichever comes first', () => {
    expect(formatRequirementInterval({ ...none, distance_meters: 200_000, calendar_amount: 6, calendar_unit: 'month' })).toBe('200 km or 6 months')
    expect(formatRequirementInterval(none)).toBe('No interval set')
  })
})

describe("a category's alert line", () => {
  const global = { notifications_enabled: true, warning_threshold_percent: 5 }

  it('shows its own threshold against the default', () => {
    expect(categoryAlertLine('chain', { notifications_enabled: null, warning_threshold_percent: 10 }, global)).toBe(
      'Alerts for chains: warn at 10% left (default 5%)',
    )
  })

  it('is off when the category, or the global setting it inherits, is off', () => {
    expect(categoryAlertLine('chain', { notifications_enabled: false, warning_threshold_percent: 10 }, global)).toBe('Alerts off')
    expect(categoryAlertLine('chain', undefined, { ...global, notifications_enabled: false })).toBe('Alerts off')
  })

  it('uses the default when it overrides nothing, and says so when forced on', () => {
    expect(categoryAlertLine('chain', undefined, global)).toBe('Uses the default (5%)')
    expect(categoryAlertLine('chain', { notifications_enabled: null, warning_threshold_percent: null }, global)).toBe('Uses the default (5%)')
    expect(categoryAlertLine('chain', { notifications_enabled: true, warning_threshold_percent: null }, { ...global, notifications_enabled: false })).toBe(
      'Alerts on · warn at 5% left',
    )
  })
})

describe('part counts and requirement groups', () => {
  const bike = { id: 1, name: 'Soloist', ride_context: 'both' as const }

  it('counts installed and spare parts, not retired ones', () => {
    const counts = partCountsByCategory([
      { category: 'chain', retired_on: null, current_bikes: [bike] },
      { category: 'chain', retired_on: null, current_bikes: [] },
      { category: 'chain', retired_on: '2026-01-01', current_bikes: [] },
      { category: 'chain', retired_on: null, effectively_retired: true, current_bikes: [bike] },
      { category: 'cassette', retired_on: null, current_bikes: [] },
    ])
    expect(counts).toEqual({ chain: 2, cassette: 1 })
    expect(partCountLabel(1)).toBe('1 part')
    expect(partCountLabel(3)).toBe('3 parts')
  })

  it('groups templates by category in name order', () => {
    const template = (id: number, category: string, name: string) => ({ id, category, name }) as CategoryServiceRequirement
    const grouped = requirementsByCategory([template(1, 'chain', 'Wax'), template(2, 'chain', 'Replace'), template(3, 'tire_rear', 'Sealant')])
    expect(grouped.chain.map((t) => t.name)).toEqual(['Replace', 'Wax'])
    expect(grouped.tire_rear).toHaveLength(1)
  })

  it('knows custom categories, and links to one open', () => {
    expect(isCustomCategory('chain')).toBe(false)
    expect(isCustomCategory('dropper_post')).toBe(true)
    expect(categorySettingsPath('chain')).toBe('/settings/component-categories?open=chain')
    expect(categorySettingsPath()).toBe('/settings/component-categories')
  })
})
