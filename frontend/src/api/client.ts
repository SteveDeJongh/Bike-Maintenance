export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000'

export class ApiError extends Error {
  status: number
  body: unknown

  constructor(status: number, body: unknown) {
    super(`Request failed: ${status}`)
    this.status = status
    this.body = body
  }
}

// Cached in memory, not persisted -- fetched lazily on the first non-GET
// request of a page load. Tied to the session, not to a signed-in user, so
// this works before login too (see Auth::CsrfController). Every sign-in and
// sign-out resets the session and with it the token, so the auth mutations
// call clearCsrfToken() once they succeed. A token that goes stale some other
// way (signing in or out in another tab) gets one refetch-and-retry in
// request(), keyed off the API's `invalid_csrf_token` code.
let csrfToken: string | null = null
// Shared by simultaneous first writes so they fetch the token once. Never
// holds a failed fetch: it's cleared when the fetch settles.
let csrfTokenRequest: Promise<string> | null = null

export function clearCsrfToken() {
  csrfToken = null
}

function getCsrfToken(): Promise<string> {
  if (csrfToken) return Promise.resolve(csrfToken)
  csrfTokenRequest ??= fetchCsrfToken().finally(() => {
    csrfTokenRequest = null
  })
  return csrfTokenRequest
}

async function fetchCsrfToken(): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/auth/csrf`, { credentials: 'include' })
  const body = await readJson(res)
  if (!res.ok) throw new ApiError(res.status, body)
  const token = (body as { csrf_token?: unknown } | null)?.csrf_token
  if (typeof token !== 'string' || !token) throw new ApiError(res.status, body)
  csrfToken = token
  return token
}

function isInvalidCsrfToken(res: Response, body: unknown): boolean {
  return (
    res.status === 422 &&
    typeof body === 'object' &&
    body !== null &&
    (body as { code?: unknown }).code === 'invalid_csrf_token'
  )
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    // non-JSON or empty error body (e.g. a 404 with no rescue_from)
    return null
  }
}

// Registered once by RequireAuth so a 401 on any request (session expired,
// logged out in another tab, etc.) clears cached data and bounces to
// /login -- except for the auth endpoints themselves, where a 401 just
// means "wrong password," not "your session is gone."
let onUnauthorized: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  const isWrite = method !== 'GET'

  const send = async () => {
    const token = isWrite ? await getCsrfToken() : null
    return fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'X-CSRF-Token': token } : {}),
        ...options.headers,
      },
    })
  }

  let res = await send()
  let body = res.ok ? null : await readJson(res)

  // Rails rejects a stale token before the action runs, so nothing was
  // written and retrying once with a fresh token is safe. A second
  // rejection is thrown like any other error.
  if (isWrite && isInvalidCsrfToken(res, body)) {
    clearCsrfToken()
    res = await send()
    body = res.ok ? null : await readJson(res)
  }

  if (res.status === 401 && !path.startsWith('/auth/')) {
    onUnauthorized?.()
  }

  if (!res.ok) {
    throw new ApiError(res.status, body)
  }

  return parseSuccess<T>(res)
}

function parseSuccess<T>(res: Response): Promise<T> {
  if (res.status === 204 || res.status === 202) {
    return Promise.resolve(undefined as T)
  }
  return res.json() as Promise<T>
}

export const apiGet = <T,>(path: string) => request<T>(path)

export const apiPost = <T,>(path: string, body: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) })

export const apiPatch = <T,>(path: string, body: unknown) =>
  request<T>(path, { method: 'PATCH', body: JSON.stringify(body) })

export const apiPut = <T,>(path: string, body: unknown) =>
  request<T>(path, { method: 'PUT', body: JSON.stringify(body) })

export const apiDelete = <T = void,>(path: string, body?: unknown) =>
  request<T>(path, { method: 'DELETE', ...(body !== undefined ? { body: JSON.stringify(body) } : {}) })
