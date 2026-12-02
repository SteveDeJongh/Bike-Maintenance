// A small UI choice (a chart's measure or split) remembered per device in
// localStorage, beside the folded-section state (collapseState); the
// caller holds it in state and writes it on change. The same
// guarded access, so private windows, blocked site data and tests without
// storage all just fall back. A stored value that isn't one of the
// choices also falls back.

import type { CollapseStorage } from './collapseState'

function browserStorage(): CollapseStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function readDeviceChoice<T extends string>(
  key: string,
  isValid: (value: unknown) => value is T,
  fallback: T,
  storage: CollapseStorage | null = browserStorage(),
): T {
  try {
    const value = storage?.getItem(key)
    return isValid(value) ? value : fallback
  } catch {
    return fallback
  }
}

export function writeDeviceChoice(key: string, value: string, storage: CollapseStorage | null = browserStorage()): void {
  try {
    storage?.setItem(key, value)
  } catch {
    // Not remembered this time; the choice still applies.
  }
}
