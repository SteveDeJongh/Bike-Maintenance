import type { User } from '../../../types/models'

// The Email label's status: verified, or not verified with today's Resend
// action; none without an email.
export function emailStatus(user: Pick<User, 'email' | 'email_verified'>): 'verified' | 'unverified' | null {
  if (!user.email) return null
  return user.email_verified ? 'verified' : 'unverified'
}

// The Password panel's button. There's no password timestamp stored, so no
// "Last changed" line.
export function passwordRow(user: Pick<User, 'has_password'>): { action: string; modalTitle: string } {
  return user.has_password ? { action: 'Change password', modalTitle: 'Change password' } : { action: 'Set password', modalTitle: 'Set a password' }
}

const PROVIDER_LABELS: Record<string, string> = { google: 'Google', strava: 'Strava' }

export interface SignInRow {
  provider: string
  label: string
  // The dimmed line: the linked account's email, "Linked", or "Not linked".
  detail: string
  linked: boolean
  // Unlink disabled, with why: the last way to sign in can't go.
  unlinkDisabledReason: string | null
  // Strava's sign-in and the sync connection are separate records
  // (UserIdentity vs StravaCredential): unlinking sign-in never stops
  // syncing, so there's no "also used for ride sync" line.
  syncNote: string | null
}

export const LAST_METHOD_REASON = "It's your only way to sign in. Set a password or link another account first."

// One row per sign-in provider: every linked identity, plus Strava to link
// when it isn't (Google sign-in isn't built yet, so it has no Link).
export function signInRows(user: Pick<User, 'identities' | 'has_password'>): SignInRow[] {
  const methodCount = user.identities.length + (user.has_password ? 1 : 0)
  const rows: SignInRow[] = user.identities.map((identity) => ({
    provider: identity.provider,
    label: PROVIDER_LABELS[identity.provider] ?? identity.provider,
    detail: identity.email ?? 'Linked',
    linked: true,
    unlinkDisabledReason: methodCount <= 1 ? LAST_METHOD_REASON : null,
    syncNote: null,
  }))
  if (!user.identities.some((identity) => identity.provider === 'strava')) {
    rows.push({ provider: 'strava', label: 'Strava', detail: 'Not linked', linked: false, unlinkDisabledReason: null, syncNote: null })
  }
  const order = (provider: string) => (provider === 'google' ? 0 : provider === 'strava' ? 1 : 2)
  return rows.sort((a, b) => order(a.provider) - order(b.provider))
}
