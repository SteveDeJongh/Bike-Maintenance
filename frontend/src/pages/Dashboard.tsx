import { Alert, Box, Flex, Stack } from '@mantine/core'
import { useDashboard } from '../api/queries'
import { useStravaSyncRunner } from '../hooks/useStravaSyncRunner'
import DashboardHeader from '../components/dashboard/DashboardHeader'
import SummaryTiles from '../components/dashboard/SummaryTiles'
import BikeCards from '../components/dashboard/BikeCards'
import UpNext from '../components/dashboard/UpNext'
import WeeklyChartCard from '../components/dashboard/WeeklyChartCard'
import RecentRides from '../components/dashboard/RecentRides'
import RecentService from '../components/dashboard/RecentService'
import PageLoader from '../components/PageLoader'

export default function Dashboard() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const { data, isPending, isError, error } = useDashboard(tz)
  const { sync, syncing, failure, stillRunning } = useStravaSyncRunner({ full: false })

  if (isPending) return <PageLoader />

  if (isError) {
    return (
      <Alert color="red" title="Failed to load dashboard">
        {error.message}
      </Alert>
    )
  }

  return (
    <Stack gap="xl">
      <DashboardHeader sync={data.sync} onSync={sync} syncing={syncing} failure={failure} stillRunning={stillRunning} />
      <SummaryTiles stats={data.stats} attention={data.attention} />
      {/* The weekly chart left (growing, ~560px basis), Up next right
          (~340px), stretched to the same height: the chart's plot grows
          into a taller Up next (up to 420px), and a shorter Up next fills
          the chart's height with its footer at the bottom. Below about
          920px they wrap, chart first, each on its own line at its own
          height (chart 220px). On a phone the chart renders nothing. */}
      <Flex gap="lg" wrap="wrap" align="stretch">
        <WeeklyChartCard style={{ flex: '1 1 560px', minWidth: 0 }} />
        <Box style={{ flex: '1 1 340px', minWidth: 0 }}>
          <UpNext attention={data.attention} upcoming={data.upcoming} />
        </Box>
      </Flex>
      <BikeCards bikes={data.bikes} />
      <Flex gap="xl" wrap="wrap" align="flex-start">
        <RecentRides rides={data.recent_rides} />
        <RecentService items={data.recent_service} />
      </Flex>
    </Stack>
  )
}
