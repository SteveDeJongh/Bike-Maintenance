import type { UseFormReturnType } from '@mantine/form'
import { ApiError } from './client'

export interface ParsedApiErrors {
  fieldErrors: Record<string, string[]>
  baseErrors: string[]
}

export const FALLBACK_ERROR_MESSAGE = 'Something went wrong. Please try again.'

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

// Only string-array values are error messages ({ field: [...] }, { base: [...] }).
// Anything else in the body is ignored: the API's `code`, and Rails' own
// error pages (status, error, exception, traces), which would otherwise reach
// the screen as raw exception text and "[object Object]".
export function parseApiError(error: unknown): ParsedApiErrors {
  if (error instanceof ApiError) {
    const fieldErrors: Record<string, string[]> = {}
    let baseErrors: string[] = []
    if (error.body && typeof error.body === 'object' && !Array.isArray(error.body)) {
      for (const [key, value] of Object.entries(error.body)) {
        if (!isStringArray(value) || value.length === 0) continue
        if (key === 'base') baseErrors = value
        else fieldErrors[key] = value
      }
    }
    if (baseErrors.length === 0 && Object.keys(fieldErrors).length === 0) {
      baseErrors = [FALLBACK_ERROR_MESSAGE]
    }
    return { fieldErrors, baseErrors }
  }
  return {
    fieldErrors: {},
    baseErrors: [error instanceof Error ? error.message : 'Something went wrong.'],
  }
}

// Flattens field-level and base errors into one display string, for the
// plain-Alert forms in this feature that don't wire per-field errors
// through @mantine/form's setErrors (see applyApiErrors for the ones that
// do). parseApiError alone drops field errors -- e.g. a uniqueness
// violation on service_type_id isn't a :base error, so baseErrors alone
// would render an empty string.
export function formatApiError(error: unknown): string {
  const { fieldErrors, baseErrors } = parseApiError(error)
  return [...Object.values(fieldErrors).flat(), ...baseErrors].join(', ')
}

// Applies field-level errors onto a @mantine/form instance and returns the
// base (form-level, cross-field) errors for the caller to render separately.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyApiErrors(form: UseFormReturnType<any>, error: unknown): string[] {
  const { fieldErrors, baseErrors } = parseApiError(error)
  form.setErrors(
    Object.fromEntries(
      Object.entries(fieldErrors).map(([field, messages]) => [field, messages.join(', ')]),
    ),
  )
  return baseErrors
}
