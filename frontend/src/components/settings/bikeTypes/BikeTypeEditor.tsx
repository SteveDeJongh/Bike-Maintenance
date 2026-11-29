import { Fragment } from 'react'
import { Anchor, Box, Checkbox, Divider, Group, Paper, Stack, Text, TextInput } from '@mantine/core'
import { Link } from 'react-router-dom'
import { categoryLabel } from '../../../constants'
import { checkedCount, preCheckLabel, usedBy, usedByText } from './bikeTypesModel'
import type { Bike, BikeType } from '../../../types/models'
import classes from './BikeTypes.module.css'

// The selected bike type (docs/frontend-ui.md, "Settings pages"): its
// name, the bikes using it, and the categories it pre-checks on setup.
// Keyed by the type's id by the page, so switching types starts fresh.
export default function BikeTypeEditor({ bikeType, bikes, trackable, phone }: { bikeType: BikeType; bikes: Bike[]; trackable: string[]; phone: boolean }) {
  const categories = bikeType.default_categories
  const checked = checkedCount(categories, trackable)

  return (
    <Paper withBorder radius="md" p="md">
      <Stack gap="lg">
        <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
          <TextInput
            label="Name"
            value={bikeType.name}
            readOnly
            style={{ flex: '1 1 240px', maxWidth: 360 }}
            styles={{ input: { fontSize: 15, fontWeight: 600 } }}
          />
          <UsedByLine bikes={bikes} bikeTypeId={bikeType.id} />
        </Group>

        <Stack gap="xs">
          <Group justify="space-between" wrap="nowrap" gap="sm">
            <Text size="xs" fw={600} c="dimmed" tt="uppercase" style={{ letterSpacing: '0.04em' }}>
              {preCheckLabel(checked, trackable.length)}
            </Text>
          </Group>
          <Box className={phone ? `${classes.tiles} ${classes.tilesPhone}` : classes.tiles}>
            {trackable.map((category) => {
              const isChecked = categories.includes(category)
              return (
                <label key={category} className={classes.tile} data-checked={isChecked || undefined}>
                  <Checkbox checked={isChecked} readOnly size="sm" />
                  <span className={classes.tileLabel}>{categoryLabel(category)}</span>
                </label>
              )
            })}
          </Box>
        </Stack>

        <Stack gap="sm">
          <Divider />
          <Text size="xs" c="dimmed" ta="right">
            Saved · only affects bikes you set up from now on
          </Text>
        </Stack>
      </Stack>
    </Paper>
  )
}

function UsedByLine({ bikes, bikeTypeId }: { bikes: Bike[]; bikeTypeId: number }) {
  const used = usedBy(bikes, bikeTypeId)
  if (used.kind !== 'named') {
    return (
      <Text size="sm" c="dimmed">
        {usedByText(used)}
      </Text>
    )
  }
  return (
    <Text size="sm" c="dimmed">
      Used by{' '}
      {used.bikes.map((bike, index) => (
        <Fragment key={bike.id}>
          {index > 0 && ' and '}
          <Anchor component={Link} to={`/bikes/${bike.id}`} inherit>
            {bike.name}
          </Anchor>
        </Fragment>
      ))}
    </Text>
  )
}
