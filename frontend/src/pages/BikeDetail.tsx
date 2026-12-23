import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Alert, Anchor, Stack, Text } from '@mantine/core'
import { ApiError } from '../api/client'
import { useBike } from '../api/queries'
import BikeDistanceCard from '../components/bike/BikeDistanceCard'
import BikeOverviewRow from '../components/bike/BikeOverviewRow'
import BikePageHeader from '../components/bike/BikePageHeader'
import BikeRidesSection from '../components/bike/BikeRidesSection'
import BikeServiceHistorySection from '../components/bike/BikeServiceHistorySection'
import BikeStatTiles from '../components/bike/BikeStatTiles'
import InstalledComponentsCard from '../components/bike/InstalledComponentsCard'
import AssignmentDetailModal from '../components/forms/AssignmentDetailModal'
import BatchServiceModal from '../components/forms/BatchServiceModal'
import MaintenanceAlertBanners from '../components/MaintenanceAlertBanners'
import PageLoader from '../components/PageLoader'
import { useIsMobile } from '../hooks/useIsMobile'

// The bike page (docs/frontend-ui.md, "Bike page"): header, stat tiles,
// banners, the distance chart (only once the bike has rides; on a phone
// after Up next and rotation, so what's due stays near the top), Up next and
// rotation, then three PageSections -- installed
// components, service & component history, rides. Each section owns its
// own data and layout; this page holds the two modals more than one
// section opens.
export default function BikeDetail() {
  const { id } = useParams<{ id: string }>()
  const bikeId = Number(id)

  const { data: bike, isPending, error } = useBike(bikeId)
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<number | null>(null)
  const [batchServiceOpened, setBatchServiceOpened] = useState(false)
  const isMobile = useIsMobile()

  if (!Number.isFinite(bikeId) || (error instanceof ApiError && error.status === 404)) {
    return (
      <Stack>
        <Text>Bike not found.</Text>
        <Anchor component={Link} to="/bikes">
          Back to bikes
        </Anchor>
      </Stack>
    )
  }

  if (isPending) return <PageLoader />

  if (error) {
    return (
      <Alert color="red" title="Failed to load bike">
        {error.message}
      </Alert>
    )
  }

  const openAssignment = (assignment: { id: number }) => setSelectedAssignmentId(assignment.id)
  const chart = bike.ride_count > 0 ? <BikeDistanceCard bike={bike} /> : null

  return (
    <Stack>
      <BikePageHeader bike={bike} onLogService={() => setBatchServiceOpened(true)} />
      <BikeStatTiles bike={bike} />
      <MaintenanceAlertBanners scope={{ bikeId: bike.id }} />
      {!isMobile && chart}
      <BikeOverviewRow overview={bike.overview} />
      {isMobile && chart}
      <InstalledComponentsCard bike={bike} onOpenAssignment={openAssignment} />
      <BikeServiceHistorySection bike={bike} onOpenAssignment={openAssignment} />
      <BikeRidesSection bike={bike} />

      <AssignmentDetailModal
        opened={selectedAssignmentId !== null}
        onClose={() => setSelectedAssignmentId(null)}
        bikeId={bike.id}
        assignmentId={selectedAssignmentId}
      />
      <BatchServiceModal opened={batchServiceOpened} onClose={() => setBatchServiceOpened(false)} bikeId={bike.id} />
    </Stack>
  )
}
