import { useState } from 'react'
import { Anchor, Box, Button, Select, Stack, Text } from '@mantine/core'
import { IconArrowRight } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import DataListRow from '../../datalist/DataListRow'
import { useBikes } from '../../../api/queries'
import { useReassignGear } from '../../../api/mutations'
import { formatDistance } from '../../../utils/distance'
import { linkedRideLine } from './gearBands'
import type { StravaMappedBike } from '../../../types/models'

const UNLINK_BIKE = '__unlink__'

// Strava gear · → · Bike here · Rides · Distance · Change.
const LINKED_TEMPLATE = 'minmax(160px, 1.3fr) 20px minmax(140px, 1fr) 80px 100px 84px'

const gridStyle = { display: 'grid', gridTemplateColumns: LINKED_TEMPLATE, columnGap: 'var(--mantine-spacing-sm)', alignItems: 'center' } as const

export function LinkedGearHeader() {
  return (
    <Box px={12} py={6} style={{ ...gridStyle, borderTop: '1px solid var(--mantine-color-default-border)' }}>
      {['Strava gear', '', 'Bike here', 'Rides', 'Distance', ''].map((label, index) => (
        <Text key={index} size="xs" c="dimmed" fw={600} ta={index >= 3 && index <= 4 ? 'right' : undefined}>
          {label}
        </Text>
      ))}
    </Box>
  )
}

// Today's reassign control: bikes with no gear of their own, plus this one
// (one gear per bike), and Unlink. Opens straight away; picking or closing
// it ends the change.
function ReassignSelect({ bike, onDone, phone }: { bike: StravaMappedBike; onDone: () => void; phone: boolean }) {
  const { data: allBikes } = useBikes()
  const reassignGear = useReassignGear()
  const options = [
    ...(allBikes ?? []).filter((b) => b.id === bike.bike_id || !b.strava_gear_id).map((b) => ({ value: String(b.id), label: b.name })),
    { value: UNLINK_BIKE, label: 'Unlink' },
  ]

  return (
    <Select
      aria-label={`Bike for ${bike.name || bike.gear_id}`}
      data={options}
      value={String(bike.bike_id)}
      defaultDropdownOpened
      onDropdownClose={onDone}
      onChange={(value) => {
        if (!value) return
        reassignGear.mutate({ gearId: bike.gear_id, bikeId: value === UNLINK_BIKE ? null : Number(value) })
        onDone()
      }}
      disabled={reassignGear.isPending}
      size={phone ? 'md' : 'sm'}
      allowDeselect={false}
    />
  )
}

// One Strava gear linked to a bike here. Desktop: a row of columns with a
// subtle Change; phone: "Libre → Libre CR/DL" over its rides and distance,
// the whole row opening the change.
export default function LinkedGearRow({ bike, phone = false }: { bike: StravaMappedBike; phone?: boolean }) {
  const [editing, setEditing] = useState(false)
  const gearName = bike.name || bike.gear_id
  const brandModel = [bike.brand_name, bike.model_name].filter(Boolean).join(' ')

  if (phone) {
    return (
      <DataListRow stacked ariaLabel={`Change the bike for ${gearName}`} onOpen={editing ? undefined : () => setEditing(true)}>
        <Stack gap={4}>
          <Text size="sm" fw={500} style={{ overflowWrap: 'anywhere' }}>
            {gearName} →{' '}
            <Text span inherit c="var(--mantine-primary-color-filled)">
              {bike.bike_name}
            </Text>
          </Text>
          <Text size="xs" c="dimmed">
            {linkedRideLine(bike)}
          </Text>
          {editing && <ReassignSelect bike={bike} onDone={() => setEditing(false)} phone />}
        </Stack>
      </DataListRow>
    )
  }

  return (
    <Box px={12} py={8} style={{ ...gridStyle, borderTop: '1px solid var(--mantine-color-default-border)' }}>
      <Stack gap={0} style={{ minWidth: 0 }}>
        <Text size="sm" fw={500} truncate>
          {gearName}
        </Text>
        {brandModel && (
          <Text size="xs" c="dimmed" truncate>
            {brandModel}
          </Text>
        )}
      </Stack>
      <IconArrowRight size={16} color="var(--mantine-color-dimmed)" />
      <Box style={{ minWidth: 0 }}>
        {editing ? (
          <ReassignSelect bike={bike} onDone={() => setEditing(false)} phone={false} />
        ) : (
          <Anchor component={Link} to={`/bikes/${bike.bike_id}`} size="sm" fw={500} c="var(--mantine-primary-color-filled)">
            {bike.bike_name}
          </Anchor>
        )}
      </Box>
      <Text size="sm" ta="right">
        {bike.activity_count.toLocaleString()}
      </Text>
      <Text size="sm" fw={700} ta="right">
        {formatDistance(bike.distance_meters)}
      </Text>
      <Button size="xs" variant="subtle" color="gray" onClick={() => setEditing((current) => !current)}>
        {editing ? 'Cancel' : 'Change'}
      </Button>
    </Box>
  )
}
