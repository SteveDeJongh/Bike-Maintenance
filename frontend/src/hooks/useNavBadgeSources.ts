import { useStravaStatus } from '../api/queries'
import { navBadgeSources, type NavBadgeSources } from '../components/navDestinations'

// The nav badges' counts, from the Strava status query Layout already
// mounts on every page (useSyncCompletionWatcher) -- no second request, no
// second poll; the `gear` invalidation group (ignores, gear decisions, sync
// completion) refreshes it.
export function useNavBadgeSources(): NavBadgeSources {
  const { data } = useStravaStatus()
  return navBadgeSources(data)
}
