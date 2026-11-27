import { SegmentedControl, Stack, Text } from '@mantine/core'
import AppModal from '../../AppModal'
import type { RideOrder, RideSort } from './ridesTabModel'

// The phone's "View" sheet for the Rides tab: Sort (by and order), as
// Activity's. Phone rows show no field columns, so there's no Fields here.
export default function RidesViewSheet({
  opened,
  onClose,
  sort,
  order,
  onSort,
}: {
  opened: boolean
  onClose: () => void
  sort: RideSort
  order: RideOrder
  onSort: (sort: RideSort, order: RideOrder) => void
}) {
  return (
    <AppModal opened={opened} onClose={onClose} title="View">
      <Stack gap={4}>
        <Text size="sm" fw={500}>
          Sort
        </Text>
        <SegmentedControl
          value={sort}
          onChange={(value) => onSort(value as RideSort, 'desc')}
          data={[
            { label: 'Date', value: 'date' },
            { label: 'Distance', value: 'distance' },
          ]}
        />
        <SegmentedControl
          value={order}
          onChange={(value) => onSort(sort, value as RideOrder)}
          data={
            sort === 'date'
              ? [
                  { label: 'Newest first', value: 'desc' },
                  { label: 'Oldest first', value: 'asc' },
                ]
              : [
                  { label: 'Largest first', value: 'desc' },
                  { label: 'Smallest first', value: 'asc' },
                ]
          }
        />
      </Stack>
    </AppModal>
  )
}
