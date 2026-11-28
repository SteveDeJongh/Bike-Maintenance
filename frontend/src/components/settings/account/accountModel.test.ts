import { describe, expect, it } from 'vitest'
import { LAST_METHOD_REASON, emailStatus, passwordRow, signInRows } from './accountModel'

describe('the email status', () => {
  it('is verified, unverified (with resend), or absent without an email', () => {
    expect(emailStatus({ email: 'a@example.com', email_verified: true })).toBe('verified')
    expect(emailStatus({ email: 'a@example.com', email_verified: false })).toBe('unverified')
    expect(emailStatus({ email: null, email_verified: false })).toBeNull()
  })
})

describe('the password row', () => {
  it('sets or changes, with no last-changed date stored', () => {
    expect(passwordRow({ has_password: true })).toEqual({ action: 'Change password', modalTitle: 'Change password' })
    expect(passwordRow({ has_password: false })).toEqual({ action: 'Set password', modalTitle: 'Set a password' })
  })
})

describe('the sign-in rows', () => {
  const strava = { provider: 'strava', email: null }
  const google = { provider: 'google', email: 'a@gmail.com' }

  it('disables Unlink on the last way to sign in, with why', () => {
    const [row] = signInRows({ identities: [strava], has_password: false })
    expect(row).toMatchObject({ label: 'Strava', linked: true, detail: 'Linked', unlinkDisabledReason: LAST_METHOD_REASON })
  })

  it('allows Unlink when a password or another identity remains', () => {
    expect(signInRows({ identities: [strava], has_password: true })[0].unlinkDisabledReason).toBeNull()
    expect(signInRows({ identities: [strava, google], has_password: false }).every((row) => row.unlinkDisabledReason === null)).toBe(true)
  })

  it('offers Strava to link when it is not, lists Google only when linked, Google first', () => {
    expect(signInRows({ identities: [], has_password: true })).toEqual([
      { provider: 'strava', label: 'Strava', detail: 'Not linked', linked: false, unlinkDisabledReason: null, syncNote: null },
    ])
    expect(signInRows({ identities: [strava, google], has_password: true }).map((row) => [row.label, row.detail])).toEqual([
      ['Google', 'a@gmail.com'],
      ['Strava', 'Linked'],
    ])
  })

  it('has no ride-sync line on Strava: sign-in and sync are separate', () => {
    expect(signInRows({ identities: [strava], has_password: true })[0].syncNote).toBeNull()
  })
})
