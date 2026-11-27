import { Anchor, Badge, Box, Button, Checkbox, Group, Stack, Text } from '@mantine/core'
import { IconChevronRight } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import DataListRow from '../../datalist/DataListRow'
import RideNameButton from '../../ride/RideNameButton'
import { useIgnoreRides, useUnignoreRides } from '../../../api/mutations'
import { dayLabel, timeLabel } from '../../activity/activityListModel'
import { rideSportLabel } from '../../../utils/recentActivity'
import { formatDistance } from '../../../utils/distance'
import { stravaSettingsPath } from '../../../utils/stravaPaths'
import { MOBILE_TAP_TARGET_STYLE } from '../../../utils/touchTarget'
import { RIDE_FIELD_RENDERERS, rideFieldAlign } from './stravaRideFields'
import { rideActions, whyBadge, type RideAction } from './ridesTabModel'
import type { StravaRideColumn } from '../../../constants'
import type { StravaRide } from '../../../types/models'

function ActionButton({ action, ride, phone }: { action: RideAction; ride: StravaRide; phone: boolean }) {
  const ignoreRides = useIgnoreRides()
  const unignoreRides = useUnignoreRides()
  const tap = phone ? MOBILE_TAP_TARGET_STYLE : undefined

  switch (action.kind) {
    case 'resolve_gear':
      return (
        <Anchor component={Link} to={stravaSettingsPath({ tab: 'gear', gear: action.gearId })} size="sm" style={{ whiteSpace: 'nowrap' }}>
          <Group gap={2} wrap="nowrap" component="span">
            Resolve gear
            <IconChevronRight size={14} />
          </Group>
        </Anchor>
      )
    case 'ignore':
      return (
        <Button size="xs" variant="outline" onClick={() => ignoreRides.mutate({ activity_ids: [ride.id] })} loading={ignoreRides.isPending} style={tap}>
          Ignore
        </Button>
      )
    case 'unignore':
      return (
        <Button size="xs" variant="default" onClick={() => unignoreRides.mutate({ activity_ids: [ride.id] })} loading={unignoreRides.isPending} style={tap}>
          Un-ignore
        </Button>
      )
    case 'gear_ignored':
      return (
        <Anchor component={Link} to={stravaSettingsPath({ tab: 'gear', gear: action.gearId })} size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
          <Group gap={2} wrap="nowrap" component="span">
            Gear ignored
            <IconChevronRight size={14} />
          </Group>
        </Anchor>
      )
  }
}

// One ride on the Rides tab's DataList: [checkbox] · Date (day over date) ·
// Ride (the name opens RideDetailModal, "Ride · 7:42 am" under it) · the
// chosen fields · the row's cleanup actions. Selected rows get a faint
// primary tint. On a phone: checkbox, name and Why, "Commuter · 11.4 km",
// then the actions as 44px buttons.
export default function RideRow({
  ride,
  fields,
  checkbox,
  selected,
  onToggle,
  onOpen,
  phone = false,
}: {
  ride: StravaRide
  fields: StravaRideColumn[]
  // undefined: no checkbox column; false: the column, but this row can't be selected.
  checkbox: boolean | undefined
  selected: boolean
  onToggle: () => void
  onOpen: () => void
  phone?: boolean
}) {
  const actions = rideActions(ride)
  const day = dayLabel(ride.moved_at)
  const box =
    checkbox === undefined ? null : (
      <Checkbox checked={selected} onChange={onToggle} disabled={!checkbox} aria-label={`Select ${ride.name}`} style={phone ? MOBILE_TAP_TARGET_STYLE : undefined} />
    )

  if (phone) {
    const badge = whyBadge(ride)
    return (
      <DataListRow stacked tone={selected ? 'selected' : undefined}>
        <Group gap="sm" wrap="nowrap" align="flex-start">
          {box}
          <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
            <Group gap={6} wrap="wrap">
              <RideNameButton name={ride.name} onOpen={onOpen} fw={500} />
              {ride.reason && (
                <Badge variant="light" color={badge.color} tt="none" size="sm">
                  {badge.label}
                </Badge>
              )}
            </Group>
            <Text size="xs" c="dimmed">
              {[ride.gear?.name ?? (ride.gear ? ride.gear.strava_gear_id : null), formatDistance(ride.distance_meters)].filter(Boolean).join(' · ')}
            </Text>
            {actions.length > 0 && (
              <Group gap="xs" wrap="wrap">
                {actions.map((action) => (
                  <ActionButton key={action.kind} action={action} ride={ride} phone />
                ))}
              </Group>
            )}
          </Stack>
        </Group>
      </DataListRow>
    )
  }

  return (
    <DataListRow tone={selected ? 'selected' : undefined}>
      {box}
      <Stack gap={0}>
        <Text size="sm" fw={500}>
          {day.primary}
        </Text>
        <Text size="xs" c="dimmed">
          {day.secondary}
        </Text>
      </Stack>
      <Stack gap={0} style={{ minWidth: 0 }}>
        <Box style={{ minWidth: 0 }}>
          <RideNameButton name={ride.name} onOpen={onOpen} fw={500} />
        </Box>
        <Text size="xs" c="dimmed">
          {rideSportLabel(ride.activity_type)} · {timeLabel(ride.moved_at)}
        </Text>
      </Stack>
      {fields.map((field) => (
        <Box key={field} ta={rideFieldAlign(field)} style={{ minWidth: 0 }}>
          {RIDE_FIELD_RENDERERS[field](ride)}
        </Box>
      ))}
      <Group gap="xs" wrap="nowrap" justify="flex-end">
        {actions.map((action) => (
          <ActionButton key={action.kind} action={action} ride={ride} phone={false} />
        ))}
      </Group>
    </DataListRow>
  )
}
