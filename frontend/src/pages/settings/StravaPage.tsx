import { useSearchParams } from 'react-router-dom'
import { Alert, Stack } from '@mantine/core'
import { useStravaStatus, useUnmappedGear } from '../../api/queries'
import { useStravaSyncRunner } from '../../hooks/useStravaSyncRunner'
import { useIsMobile } from '../../hooks/useIsMobile'
import RidesTab from '../../components/strava/rides/RidesTab'
import GearTab from '../../components/strava/gear/GearTab'
import StravaConnectionCard from '../../components/strava/StravaConnectionCard'
import StravaTiles from '../../components/strava/StravaTiles'
import StravaTabs, { type StravaTab } from '../../components/strava/StravaTabs'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'
import PageLoader from '../../components/PageLoader'

// Settings → Strava (/settings/strava; docs/strava.md, "Settings → Strava"):
// the connection card, the four tiles, then the Gear and Rides tabs
// (?tab=gear|rides). The page owns the two sync runners; the Rides tab
// borrows the full one for its "Refresh all rides instead".
export default function StravaPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const connected = searchParams.get('connected')
  const error = searchParams.get('error')
  const tab: StravaTab = searchParams.get('tab') === 'rides' ? 'rides' : 'gear'

  const { data: status, isPending, isError, error: statusError } = useStravaStatus()
  const regularSync = useStravaSyncRunner({ full: false })
  const fullSync = useStravaSyncRunner({ full: true })
  const { data: unmappedGear } = useUnmappedGear()
  const phone = useIsMobile()

  function handleTabChange(value: StravaTab) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (value === 'rides') next.set('tab', 'rides')
      else next.delete('tab')
      return next
    }, { preventScrollReset: true })
  }

  return (
    <Stack>
      <SettingsPageHeader section="strava" />

      {connected && <Alert color="teal">Connected to Strava.</Alert>}
      {error && (
        <Alert color="red">
          {error === 'access_denied' ? 'Strava connection was declined.' : `Connection failed: ${error}`}
        </Alert>
      )}

      {isPending && <PageLoader />}

      {isError && (
        <Alert color="red" title="Failed to load Strava status">
          {statusError.message}
        </Alert>
      )}

      {status && <StravaConnectionCard status={status} regularSync={regularSync} fullSync={fullSync} />}

      {status?.connected && (
        <>
          <StravaTiles status={status} />
          <StravaTabs value={tab} onChange={handleTabChange} gearCount={unmappedGear?.length ?? 0} ridesCount={status.attention_count} fullWidth={phone} />

          {tab === 'gear' ? (
            <GearTab />
          ) : (
            <RidesTab fullSync={fullSync} />
          )}
        </>
      )}
    </Stack>
  )
}
