import { useEffect, useRef } from 'react'
import { useSyncStrava } from '../api/mutations'
import { useStravaStatus } from '../api/queries'
import { shouldRequestAutoSync } from '../utils/autoSync'

// Automatic Strava sync (docs/strava.md, "Automatic sync"). Mounted once, in
// Layout beside useSyncCompletionWatcher -- never per page, for the same
// reason. Once the app has loaded Strava's status for a signed-in user, and
// whenever the page becomes visible again (visibilitychange only: focus
// fires alongside it and would double up), it asks POST /strava/sync with
// auto: true. The server decides whether a sync actually starts.
//
// Silent: no toast for a started or skipped sync. useSyncStrava's onSuccess
// refetches GET /strava/status, which is what switches on the completion
// watcher's polling. This observer of ['strava', 'status'] has no interval
// of its own (CLAUDE.md), and no completion logic lives here.
export function useAutoSync() {
  const { data: status, isError } = useStravaStatus()
  const { mutate } = useSyncStrava()
  const lastRequestAt = useRef<number | null>(null)
  // The latest status and mutate, for the visibilitychange listener.
  const latest = useRef({ status, mutate })
  useEffect(() => {
    latest.current = { status, mutate }
  })

  // On load: wait for the first status read (ask anyway if it failed), so a
  // recent sync is skipped without a request.
  const ready = status !== undefined || isError
  const askedOnLoad = useRef(false)

  useEffect(() => {
    function maybeSync() {
      const now = Date.now()
      if (!shouldRequestAutoSync({ status: latest.current.status, now, lastRequestAt: lastRequestAt.current })) return
      lastRequestAt.current = now
      latest.current.mutate({ auto: true })
    }

    if (ready && !askedOnLoad.current) {
      askedOnLoad.current = true
      maybeSync()
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible') maybeSync()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [ready])
}
