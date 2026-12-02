import { describe, expect, it } from 'vitest'
import { activityUrl, parseActivityUrl } from './activityUrl'

describe('activityUrl', () => {
  it('links to Activity filtered to a bike and kinds', () => {
    expect(activityUrl({ bikeId: 12, kinds: ['ride'] })).toBe('/activity?bike_id=12&kinds=ride')
    expect(activityUrl({ bikeId: 12, kinds: ['service', 'setup'] })).toBe('/activity?bike_id=12&kinds=service%2Csetup')
  })

  it('leaves out what is not given', () => {
    expect(activityUrl({})).toBe('/activity')
    expect(activityUrl({ kinds: ['service'] })).toBe('/activity?kinds=service')
  })
})

describe('parseActivityUrl', () => {
  it('round-trips what activityUrl builds', () => {
    const url = new URL(activityUrl({ bikeId: 12, kinds: ['service', 'setup'] }), 'http://x')
    expect(parseActivityUrl(url.searchParams)).toEqual({ bikeId: 12, kinds: ['service', 'setup'] })
  })

  it('ignores a malformed bike id and unknown kinds', () => {
    expect(parseActivityUrl(new URLSearchParams('bike_id=abc&kinds=ride,bogus'))).toEqual({ bikeId: undefined, kinds: ['ride'] })
    expect(parseActivityUrl(new URLSearchParams('kinds=bogus'))).toEqual({ bikeId: undefined, kinds: undefined })
  })

  it('round-trips a date range', () => {
    const link = activityUrl({ bikeId: 12, kinds: ['ride'], from: '2026-11-23', to: '2026-11-29' })
    expect(link).toBe('/activity?bike_id=12&kinds=ride&from=2026-11-23&to=2026-11-29')
    const url = new URL(link, 'http://x')
    expect(parseActivityUrl(url.searchParams)).toEqual({ bikeId: 12, kinds: ['ride'], from: '2026-11-23', to: '2026-11-29' })
  })

  it('accepts a one-day range', () => {
    expect(parseActivityUrl(new URLSearchParams('from=2026-12-02&to=2026-12-02'))).toMatchObject({ from: '2026-12-02', to: '2026-12-02' })
  })

  it('drops a malformed date range entirely', () => {
    const bad = [
      'from=2026-11-23', // only one end
      'to=2026-11-29',
      'from=2026-11-29&to=2026-11-23', // from after to
      'from=2026-02-30&to=2026-03-02', // not a real date
      'from=23-11-2026&to=2026-11-29', // wrong format
      'from=2026-11-23T00:00&to=2026-11-29',
      'from=&to=2026-11-29',
    ]
    for (const query of bad) {
      const parsed = parseActivityUrl(new URLSearchParams(query))
      expect(parsed.from, query).toBeUndefined()
      expect(parsed.to, query).toBeUndefined()
    }
  })
})

describe('activityUrl dates', () => {
  it('leaves out a range with only one end', () => {
    expect(activityUrl({ from: '2026-11-23' })).toBe('/activity')
  })
})
