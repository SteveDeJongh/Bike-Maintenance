import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Client = typeof import('./client')

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const STALE = { code: 'invalid_csrf_token', base: ['Your session changed. Reload the page and try again.'] }

let fetchMock: ReturnType<typeof vi.fn>
let client: Client
let tokens: number

// Routes /auth/csrf to a fresh token per call; every other request goes to
// the per-test handler, which sees the X-CSRF-Token it was sent.
function stubFetch(handle: (url: string, init: RequestInit, token: string | undefined) => Response) {
  fetchMock.mockImplementation(async (url: string, init: RequestInit = {}) => {
    if (url.endsWith('/auth/csrf')) {
      tokens += 1
      return json(200, { csrf_token: `token-${tokens}` })
    }
    const headers = (init.headers ?? {}) as Record<string, string>
    return handle(url, init, headers['X-CSRF-Token'])
  })
}

const csrfFetches = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/auth/csrf')).length
const writes = () => fetchMock.mock.calls.filter(([url]) => !String(url).endsWith('/auth/csrf'))

beforeEach(async () => {
  vi.resetModules() // fresh module-level token cache per test
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  tokens = 0
  client = await import('./client')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('request CSRF handling', () => {
  it('refetches a rejected token and retries the request once with the same body', async () => {
    stubFetch((_url, _init, token) => (token === 'token-1' ? json(422, STALE) : json(201, { id: 7 })))

    await expect(client.apiPost('/service_sessions', { notes: 'waxed' })).resolves.toEqual({ id: 7 })

    expect(csrfFetches()).toBe(2)
    const [first, retry] = writes()
    expect(retry[1].body).toBe(first[1].body)
    expect(JSON.parse(retry[1].body)).toEqual({ notes: 'waxed' })
    expect((retry[1].headers as Record<string, string>)['X-CSRF-Token']).toBe('token-2')
  })

  it('throws a second rejection without a third attempt', async () => {
    stubFetch(() => json(422, STALE))

    const error = await client.apiPost('/bikes', { bike: { name: 'Soloist' } }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(client.ApiError)
    expect((error as InstanceType<Client['ApiError']>).body).toEqual(STALE)
    expect(writes()).toHaveLength(2)
  })

  it("doesn't retry a validation 422", async () => {
    stubFetch(() => json(422, { name: ["can't be blank"] }))

    const error = await client.apiPost('/bikes', { bike: { name: '' } }).catch((e: unknown) => e)

    expect((error as InstanceType<Client['ApiError']>).body).toEqual({ name: ["can't be blank"] })
    expect(writes()).toHaveLength(1)
    expect(csrfFetches()).toBe(1)
  })

  it('fetches the token once for simultaneous first writes', async () => {
    stubFetch(() => json(201, {}))

    await Promise.all([client.apiPost('/a', {}), client.apiPatch('/b', {}), client.apiDelete('/c')])

    expect(csrfFetches()).toBe(1)
    for (const [, init] of writes()) {
      expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('token-1')
    }
  })

  it("doesn't cache a failed token fetch", async () => {
    let csrfCalls = 0
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('/auth/csrf')) {
        csrfCalls += 1
        return csrfCalls === 1 ? json(500, {}) : json(200, { csrf_token: 'ok' })
      }
      return json(201, {})
    })

    await expect(client.apiPost('/a', {})).rejects.toBeInstanceOf(client.ApiError)
    await expect(client.apiPost('/a', {})).resolves.toEqual({})
    expect(csrfCalls).toBe(2)
  })

  it('fetches a new token after clearCsrfToken', async () => {
    stubFetch(() => json(201, {}))

    await client.apiPost('/auth/login', {})
    client.clearCsrfToken()
    await client.apiPost('/bikes', {})

    expect((writes()[1][1].headers as Record<string, string>)['X-CSRF-Token']).toBe('token-2')
  })
})
