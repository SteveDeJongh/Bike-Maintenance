import { describe, expect, it } from 'vitest'
import { RESET_OVERRIDE_PAYLOAD, buildOverridePayload, offHints, type OverrideForm, type OverrideTemplate } from './editOverrideModel'

// The Di2 battery default: 1000 km or 6 months, all rides.
const template: OverrideTemplate = {
  distance_meters: 1_000_000,
  moving_time_seconds: null,
  calendar_amount: 6,
  calendar_unit: 'month',
  ride_filter: 'all',
}

// The form as it opens: the effective values, which here are the template's.
const unchanged: OverrideForm = { km: 1000, hours: '', calendarAmount: 6, calendarUnit: 'month', rideFilter: 'all' }

describe('buildOverridePayload', () => {
  it('saving the form unchanged keeps inheriting everything', () => {
    expect(buildOverridePayload(unchanged, template)).toEqual(RESET_OVERRIDE_PAYLOAD)
  })

  it('blank where the template has the dimension turns it off', () => {
    const payload = buildOverridePayload({ ...unchanged, km: '', hours: 10 }, template)
    expect(payload).toMatchObject({ distance_meters: null, distance_off: true, moving_time_seconds: 36_000, moving_time_off: false })
    expect(payload).toMatchObject({ calendar_amount: null, calendar_unit: null, calendar_off: false })
  })

  it("blank where the template doesn't have the dimension is just null", () => {
    expect(buildOverridePayload(unchanged, template)).toMatchObject({ moving_time_seconds: null, moving_time_off: false })
  })

  it('a value different from the template is saved as an override', () => {
    expect(buildOverridePayload({ ...unchanged, km: 800 }, template)).toMatchObject({ distance_meters: 800_000, distance_off: false })
  })

  it('blank calendar turns calendar off, clearing amount and unit', () => {
    expect(buildOverridePayload({ ...unchanged, calendarAmount: '' }, template)).toMatchObject({
      calendar_amount: null,
      calendar_unit: null,
      calendar_off: true,
    })
  })

  it('a calendar differing only in unit is an override', () => {
    expect(buildOverridePayload({ ...unchanged, calendarUnit: 'year' }, template)).toMatchObject({
      calendar_amount: 6,
      calendar_unit: 'year',
      calendar_off: false,
    })
  })

  it('a ride filter equal to the template inherits; a different one overrides', () => {
    expect(buildOverridePayload(unchanged, template).ride_filter).toBeNull()
    expect(buildOverridePayload({ ...unchanged, rideFilter: 'outdoor' }, template).ride_filter).toBe('outdoor')
  })

  it('with no template (deleted), blanks are null with every flag off and values are kept', () => {
    const payload = buildOverridePayload({ km: '', hours: 10, calendarAmount: '', calendarUnit: 'month', rideFilter: 'all' }, undefined)
    expect(payload).toEqual({
      ...RESET_OVERRIDE_PAYLOAD,
      moving_time_seconds: 36_000,
      ride_filter: 'all',
    })
  })
})

describe('offHints', () => {
  it('names the default under each blanked field the template has', () => {
    const hints = offHints({ ...unchanged, km: '', calendarAmount: '' }, template)
    expect(hints.distance).toBe(`Off for this component (default: ${(1000).toLocaleString()} km)`)
    expect(hints.calendar).toBe('Off for this component (default: 6 months)')
    expect(hints.movingTime).toBeNull()
  })

  it('shows nothing for filled fields or without a template', () => {
    expect(offHints(unchanged, template)).toEqual({ distance: null, movingTime: null, calendar: null })
    expect(offHints({ ...unchanged, km: '' }, undefined).distance).toBeNull()
  })
})
