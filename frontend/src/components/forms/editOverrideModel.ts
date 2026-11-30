import { formatDistance } from '../../utils/distance'
import { formatDuration } from '../../utils/duration'
import { hoursToSeconds, kmToMeters } from './serviceRequirementHelpers'
import type { CalendarUnit, RideFilter } from '../../types/models'

// The Edit … override modal's pure logic. A linked requirement's override
// columns mean "inherit the template" when null, so a blank field can't
// say "no distance here" on its own: that's what the *_off flags are for.
// The form starts from the effective values (what's actually in force), and
// on save each dimension becomes exactly one of: inherit (null, off false),
// off (null, off true) or its own value (value, off false).

export interface OverrideForm {
  km: number | ''
  hours: number | ''
  calendarAmount: number | ''
  calendarUnit: CalendarUnit
  rideFilter: RideFilter
}

// The template's own values -- undefined when it has since been deleted.
export interface OverrideTemplate {
  distance_meters: number | null
  moving_time_seconds: number | null
  calendar_amount: number | null
  calendar_unit: CalendarUnit | null
  ride_filter: RideFilter
}

export interface OverridePayload {
  distance_meters: number | null
  moving_time_seconds: number | null
  calendar_amount: number | null
  calendar_unit: CalendarUnit | null
  ride_filter: RideFilter | null
  distance_off: boolean
  moving_time_off: boolean
  calendar_off: boolean
}

// Reset to default: inherit every dimension and ride filter again.
export const RESET_OVERRIDE_PAYLOAD: OverridePayload = {
  distance_meters: null,
  moving_time_seconds: null,
  calendar_amount: null,
  calendar_unit: null,
  ride_filter: null,
  distance_off: false,
  moving_time_off: false,
  calendar_off: false,
}

// One numeric dimension: blank turns it off only when the template has it
// (otherwise there's nothing to turn off); a value equal to the template's
// keeps inheriting, so later template edits still flow through.
function numericOverride(value: number | null, templateValue: number | null | undefined) {
  if (value == null) return { value: null, off: templateValue != null }
  if (value === templateValue) return { value: null, off: false }
  return { value, off: false }
}

export function buildOverridePayload(form: OverrideForm, template: OverrideTemplate | undefined): OverridePayload {
  const distance = numericOverride(kmToMeters(form.km), template?.distance_meters)
  const movingTime = numericOverride(hoursToSeconds(form.hours), template?.moving_time_seconds)

  const templateHasCalendar = template?.calendar_amount != null && template.calendar_unit != null
  let calendar: { amount: number | null; unit: CalendarUnit | null; off: boolean }
  if (form.calendarAmount === '') {
    calendar = { amount: null, unit: null, off: templateHasCalendar }
  } else if (templateHasCalendar && form.calendarAmount === template.calendar_amount && form.calendarUnit === template.calendar_unit) {
    calendar = { amount: null, unit: null, off: false }
  } else {
    calendar = { amount: form.calendarAmount, unit: form.calendarUnit, off: false }
  }

  return {
    distance_meters: distance.value,
    moving_time_seconds: movingTime.value,
    calendar_amount: calendar.amount,
    calendar_unit: calendar.unit,
    ride_filter: template && form.rideFilter === template.ride_filter ? null : form.rideFilter,
    distance_off: distance.off,
    moving_time_off: movingTime.off,
    calendar_off: calendar.off,
  }
}

export interface OffHints {
  distance: string | null
  movingTime: string | null
  calendar: string | null
}

// "Off for this component (default: 1,000 km)" under each blanked field the
// template has -- what saving the form as it stands will turn off.
export function offHints(form: OverrideForm, template: OverrideTemplate | undefined): OffHints {
  const hint = (value: string) => `Off for this component (default: ${value})`
  const calendarAmount = template?.calendar_amount
  const calendarUnit = template?.calendar_unit
  return {
    distance: form.km === '' && template?.distance_meters != null ? hint(formatDistance(template.distance_meters)) : null,
    movingTime:
      form.hours === '' && template?.moving_time_seconds != null ? hint(formatDuration(template.moving_time_seconds)) : null,
    calendar:
      form.calendarAmount === '' && calendarAmount != null && calendarUnit != null
        ? hint(`${calendarAmount} ${calendarUnit}${calendarAmount === 1 ? '' : 's'}`)
        : null,
  }
}
