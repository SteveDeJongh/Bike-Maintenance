// The one place the Strava settings page's path lives (Settings → Strava):
// /settings/strava, with ?tab=gear|rides, and &gear=<id> to open one
// gear's row on the Gear tab.
export function stravaSettingsPath({ tab, gear }: { tab?: 'gear' | 'rides'; gear?: string | null } = {}): string {
  const params = new URLSearchParams()
  if (tab) params.set('tab', tab)
  if (gear) params.set('gear', gear)
  const query = params.toString()
  return query ? `/settings/strava?${query}` : '/settings/strava'
}
