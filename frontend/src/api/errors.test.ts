import { describe, expect, it } from 'vitest'
import { ApiError } from './client'
import { FALLBACK_ERROR_MESSAGE, formatApiError, parseApiError } from './errors'

describe('parseApiError', () => {
  it('falls back to a generic message for a Rails exception body', () => {
    const error = new ApiError(422, {
      status: 422,
      error: 'Unprocessable Content',
      exception: "#<ActionController::InvalidAuthenticityToken: Can't verify CSRF token authenticity.>",
      traces: { 'Application Trace': [], 'Framework Trace': [{ id: 0, trace: 'actionpack ...' }] },
    })

    expect(parseApiError(error)).toEqual({ fieldErrors: {}, baseErrors: [FALLBACK_ERROR_MESSAGE] })
    expect(formatApiError(error)).toBe(FALLBACK_ERROR_MESSAGE)
  })

  it('ignores the API code and keeps the base message', () => {
    const error = new ApiError(422, { code: 'invalid_csrf_token', base: ['Your session changed.'] })

    expect(parseApiError(error)).toEqual({ fieldErrors: {}, baseErrors: ['Your session changed.'] })
  })

  it('falls back for an empty or non-JSON body', () => {
    expect(parseApiError(new ApiError(500, null)).baseErrors).toEqual([FALLBACK_ERROR_MESSAGE])
  })

  it('keeps field and base errors unchanged', () => {
    const error = new ApiError(422, { name: ["can't be blank"], email: ['is taken', 'is invalid'], base: ['Nope'] })

    expect(parseApiError(error)).toEqual({
      fieldErrors: { name: ["can't be blank"], email: ['is taken', 'is invalid'] },
      baseErrors: ['Nope'],
    })
    expect(formatApiError(error)).toBe("can't be blank, is taken, is invalid, Nope")
  })

  it('keeps field errors alone without adding the fallback', () => {
    expect(parseApiError(new ApiError(422, { password: ['is required'] }))).toEqual({
      fieldErrors: { password: ['is required'] },
      baseErrors: [],
    })
  })

  it("uses a non-API error's message", () => {
    expect(parseApiError(new TypeError('Failed to fetch')).baseErrors).toEqual(['Failed to fetch'])
  })
})
