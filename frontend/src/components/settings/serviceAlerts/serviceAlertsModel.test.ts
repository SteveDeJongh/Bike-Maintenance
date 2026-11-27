import { describe, expect, it } from 'vitest'
import { categoryOverrides, serviceAlertExample, thresholdError } from './serviceAlertsModel'

const order = ['chain', 'cassette', 'tire_rear']
const template = (category: string, name: string, changes: Record<string, unknown> = {}) => ({
  category,
  name,
  distance_meters: null,
  calendar_amount: null,
  calendar_unit: null,
  ...changes,
})

describe('the Service alerts example', () => {
  const wax = template('chain', 'Wax', { distance_meters: 200_000 })

  it('uses the first distance-based requirement, and moves with the threshold', () => {
    const example = serviceAlertExample([template('cassette', 'Replace', { distance_meters: 9_000_000 }), wax], order, 5)
    expect(example).toMatchObject({ label: 'Example: wax every 200 km', unit: 'km', interval: 200, soonAt: 190 })
    expect(example!.scale).toBe('0 km · Soon from 190 km · Due at 200 km')

    expect(serviceAlertExample([wax], order, 0)).toMatchObject({ soonAt: 200, soonFraction: 1 })
    expect(serviceAlertExample([wax], order, 10)).toMatchObject({ soonAt: 180, scale: '0 km · Soon from 180 km · Due at 200 km' })
    expect(serviceAlertExample([wax], order, 50)).toMatchObject({ soonAt: 100, soonFraction: 0.5 })
  })

  it('falls back to a calendar requirement, in days', () => {
    const sealant = template('tire_rear', 'Sealant', { calendar_amount: 6, calendar_unit: 'month' })
    expect(serviceAlertExample([sealant], order, 5)).toMatchObject({
      label: 'Example: sealant every 180 days',
      unit: 'days',
      soonAt: 171,
      scale: '0 days · Soon from 171 days · Due at 180 days',
    })
  })

  it('prefers distance over a calendar requirement earlier in the order', () => {
    const chainCalendar = template('chain', 'Inspect', { calendar_amount: 1, calendar_unit: 'month' })
    const tireDistance = template('tire_rear', 'Rotate', { distance_meters: 3_000_000 })
    expect(serviceAlertExample([chainCalendar, tireDistance], order, 5)?.label).toBe('Example: rotate every 3,000 km')
  })

  it('is hidden with no distance or calendar requirement', () => {
    expect(serviceAlertExample([], order, 5)).toBeNull()
    expect(serviceAlertExample([template('chain', 'Hours only')], order, 5)).toBeNull()
  })
})

describe('the categories with their own setting', () => {
  it('lists each override in category order, and skips categories that inherit both', () => {
    expect(
      categoryOverrides(
        [
          { category: 'tire_rear', notifications_enabled: false, warning_threshold_percent: null },
          { category: 'chain', notifications_enabled: null, warning_threshold_percent: 10 },
          { category: 'cassette', notifications_enabled: null, warning_threshold_percent: null },
          { category: 'custom_thing', notifications_enabled: false, warning_threshold_percent: 10 },
        ],
        order,
      ),
    ).toEqual([
      { category: 'chain', text: 'Warn at 10% left' },
      { category: 'tire_rear', text: 'Alerts off' },
      { category: 'custom_thing', text: 'Alerts off · warn at 10%' },
    ])
    expect(categoryOverrides([{ category: 'chain', notifications_enabled: true, warning_threshold_percent: null }], order)).toEqual([{ category: 'chain', text: 'Alerts on' }])
    expect(categoryOverrides([], order)).toEqual([])
  })
})

describe('the threshold', () => {
  it('takes a whole number from 0 to 100', () => {
    expect(thresholdError(5)).toBeNull()
    expect(thresholdError(0)).toBeNull()
    expect(thresholdError(100)).toBeNull()
    expect(thresholdError(101)).not.toBeNull()
    expect(thresholdError(-1)).not.toBeNull()
    expect(thresholdError(2.5)).not.toBeNull()
    expect(thresholdError('')).not.toBeNull()
  })
})
