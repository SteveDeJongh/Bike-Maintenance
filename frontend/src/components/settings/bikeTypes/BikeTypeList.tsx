import { Paper, Text } from '@mantine/core'
import { Link } from 'react-router-dom'
import { IconChevronRight } from '@tabler/icons-react'
import { checkedCount, listSubline } from './bikeTypesModel'
import type { Bike, BikeType } from '../../../types/models'
import classes from './BikeTypes.module.css'

// The bike types as links to ?type=<id> (focusable, Enter opens one, each
// can be linked to). Desktop replaces the history entry and keeps the
// scroll, so Back leaves the page rather than stepping through selections;
// a phone pushes, so Back returns from the editor to this list.
export default function BikeTypeList({
  bikeTypes,
  selectedId,
  bikes,
  trackable,
  phone,
}: {
  bikeTypes: BikeType[]
  selectedId: number | undefined
  bikes: Bike[]
  trackable: string[]
  phone: boolean
}) {
  return (
    <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
      <nav aria-label="Bike types">
        {bikeTypes.map((bikeType) => {
          const selected = bikeType.id === selectedId
          return (
            <Link
              key={bikeType.id}
              to={`?type=${bikeType.id}`}
              replace={!phone}
              preventScrollReset={!phone}
              aria-current={selected ? 'true' : undefined}
              className={classes.listRow}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <Text size="sm" fw={selected ? 600 : 500} truncate>
                  {bikeType.name}
                </Text>
                <Text size="xs" c="dimmed" truncate>
                  {listSubline(checkedCount(bikeType.default_categories, trackable), bikes, bikeType.id)}
                </Text>
              </div>
              <IconChevronRight size={16} className={classes.listChevron} />
            </Link>
          )
        })}
      </nav>
    </Paper>
  )
}
