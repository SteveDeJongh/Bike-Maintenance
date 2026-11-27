import { Box, Button, Group, Menu, Paper, Text } from '@mantine/core'
import { IconAdjustmentsHorizontal, IconArrowsSort, IconChevronDown } from '@tabler/icons-react'
import FieldsPicker from '../../datalist/FieldsPicker'
import { Dot, FilterMenu, Pill } from '../../toolbar/ToolbarPills'
import { MOBILE_TAP_TARGET_STYLE } from '../../../utils/touchTarget'
import { RIDE_FIELD_OPTIONS } from './stravaRideFields'
import { SORT_OPTIONS, sortLabel, type RideOrder, type RideSort, type RideStatusFilter } from './ridesTabModel'
import type { StravaRideColumn } from '../../../constants'
import type { Bike } from '../../../types/models'

function HollowDot() {
  return <Box w={8} h={8} style={{ borderRadius: '50%', border: '1.5px solid var(--mantine-color-dimmed)', flexShrink: 0 }} />
}

// The Rides tab's toolbar panel (Activity's style). Row 1: the three status
// pills (single-select, the list's meta counts), then Sort and Fields -- on
// a phone the pills scroll sideways and Sort moves into the View sheet.
// Row 2, on All rides only: the bike filter pill. Then the hint.
export default function RidesToolbar({
  status,
  onStatus,
  counts,
  sort,
  order,
  onSort,
  fields,
  onToggleField,
  onReorderField,
  bikeId,
  onBike,
  bikes,
  phone,
  onOpenView,
}: {
  status: RideStatusFilter
  onStatus: (status: RideStatusFilter) => void
  counts: { attention: number; ignored: number; all: number } | undefined
  sort: RideSort
  order: RideOrder
  onSort: (sort: RideSort, order: RideOrder) => void
  fields: StravaRideColumn[]
  onToggleField: (field: StravaRideColumn) => void
  onReorderField: (activeKey: StravaRideColumn, overKey: StravaRideColumn) => void
  bikeId: number | undefined
  onBike: (bikeId: number | undefined) => void
  bikes: Bike[] | undefined
  phone: boolean
  onOpenView: () => void
}) {
  const tap = phone ? MOBILE_TAP_TARGET_STYLE : undefined
  const pills = (
    <>
      <Pill active={status === 'attention'} onClick={() => onStatus('attention')} leftSection={<Dot color="var(--mantine-color-orange-filled)" />} style={tap}>
        Needs attention · {counts?.attention ?? 0}
      </Pill>
      <Pill active={status === 'ignored'} onClick={() => onStatus('ignored')} leftSection={<HollowDot />} style={tap}>
        Ignored · {counts?.ignored ?? 0}
      </Pill>
      <Pill active={status === 'all'} onClick={() => onStatus('all')} style={tap}>
        All rides · {counts?.all ?? 0}
      </Pill>
    </>
  )

  return (
    <Paper withBorder radius="md" p="sm">
      <Group justify="space-between" wrap={phone ? 'nowrap' : 'wrap'} gap="sm">
        {phone ? (
          <Group gap="xs" wrap="nowrap" style={{ overflowX: 'auto', minWidth: 0, flex: 1, scrollbarWidth: 'none' }}>
            {pills}
          </Group>
        ) : (
          <Group gap="xs" wrap="wrap">
            {pills}
          </Group>
        )}

        {phone ? (
          <Button size="xs" radius="xl" variant="default" leftSection={<IconAdjustmentsHorizontal size={14} />} onClick={onOpenView} style={{ ...tap, flexShrink: 0 }}>
            View
          </Button>
        ) : (
          <Group gap="sm" wrap="nowrap">
            <Menu position="bottom-end">
              <Menu.Target>
                <Button size="xs" radius="xl" variant="default" leftSection={<IconArrowsSort size={14} />} rightSection={<IconChevronDown size={14} />}>
                  Sort: {sortLabel(sort, order)}
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                {SORT_OPTIONS.map((option) => (
                  <Menu.Item key={option.label} onClick={() => onSort(option.sort, option.order)} fw={option.sort === sort && option.order === order ? 600 : undefined}>
                    {option.label}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
            <FieldsPicker
              all={RIDE_FIELD_OPTIONS}
              visible={fields}
              onToggle={(key) => onToggleField(key as StravaRideColumn)}
              onReorder={(activeKey, overKey) => onReorderField(activeKey as StravaRideColumn, overKey as StravaRideColumn)}
            />
          </Group>
        )}
      </Group>

      {status === 'all' && (
        <Group gap="xs" mt="sm">
          <FilterMenu
            label={bikes?.find((bike) => bike.id === bikeId)?.name ?? 'Bike'}
            active={bikeId != null}
            options={(bikes ?? []).map((bike) => ({ value: bike.id, label: bike.name }))}
            allLabel="All bikes"
            onSelect={(value) => onBike(value ?? undefined)}
            style={tap}
          />
        </Group>
      )}

      <Text size="xs" c="dimmed" mt="sm">
        Fixed a ride on Strava? Use Refresh all rides to pull the change in.
      </Text>
    </Paper>
  )
}
