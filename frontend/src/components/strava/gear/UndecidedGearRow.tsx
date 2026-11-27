import { useEffect, useState } from 'react'
import { ActionIcon, Button, Group, Menu, Select } from '@mantine/core'
import { IconDots } from '@tabler/icons-react'
import { useSearchParams } from 'react-router-dom'
import DataListRow from '../../datalist/DataListRow'
import BikeFormModal from '../../forms/BikeFormModal'
import { useBikes } from '../../../api/queries'
import { useCreateBike, useIgnoreGear, useUpdateBike } from '../../../api/mutations'
import { todayIsoDate } from '../../../utils/datetime'
import { gearActionsLayout, gearRowId } from './gearBands'
import { GearIcon, GearIdentity } from './GearParts'
import type { StravaGear } from '../../../types/models'

const CREATE_NEW_BIKE = '__create_new__'

// Shared by the plain "+ Create new bike" path and "Track as retired bike"'s
// failure fallback -- each sets its own defaults before opening the modal,
// so the plain create path never picks up make/model/retired_on.
interface GearBikeCreateDefaults {
  name: string
  make: string
  model: string
  strava_gear_id: string
  retired_on: string | null
}

function plainCreateDefaults(gear: StravaGear): GearBikeCreateDefaults {
  return { name: gear.name ?? '', make: '', model: '', strava_gear_id: gear.gear_id, retired_on: null }
}

function retiredBikeDefaults(gear: StravaGear): GearBikeCreateDefaults {
  return {
    name: gear.name ?? '',
    make: gear.brand_name ?? '',
    model: gear.model_name ?? '',
    strava_gear_id: gear.gear_id,
    // last_activity_on is preferred when available -- a bike retired on
    // Strava months ago shouldn't show today as its retirement date.
    retired_on: gear.last_activity_on ?? todayIsoDate(),
  }
}

// One gear needing a decision: map it to a bike (or "+ Create new bike"),
// track it as a retired bike, or don't track it. "Resolve gear" from the
// Rides tab links here as ?tab=gear&gear=<id>, briefly highlighting the row.
export default function UndecidedGearRow({ gear, phone = false }: { gear: StravaGear; phone?: boolean }) {
  const { data: bikes } = useBikes()
  const [searchParams] = useSearchParams()
  const [bikeId, setBikeId] = useState<string | null>(null)
  const [createOpened, setCreateOpened] = useState(false)
  const [modalDefaults, setModalDefaults] = useState<GearBikeCreateDefaults>(() => plainCreateDefaults(gear))
  const updateBike = useUpdateBike(bikeId ? Number(bikeId) : -1)
  const createBike = useCreateBike()
  const ignoreGear = useIgnoreGear()
  // Computed once at mount (not in an effect) so the highlight is already
  // on at first paint; the effect only scrolls and schedules the clear.
  const [highlighted, setHighlighted] = useState(() => searchParams.get('gear') === gear.gear_id)

  useEffect(() => {
    if (!highlighted) return
    document.getElementById(gearRowId(gear.gear_id))?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const timeout = setTimeout(() => setHighlighted(false), 2000)
    return () => clearTimeout(timeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleChange(value: string | null) {
    if (value === CREATE_NEW_BIKE) {
      setModalDefaults(plainCreateDefaults(gear))
      setCreateOpened(true)
      return
    }
    setBikeId(value)
    if (value) updateBike.mutate({ strava_gear_id: gear.gear_id })
  }

  function handleTrackAsRetired() {
    const defaults = retiredBikeDefaults(gear)
    createBike.mutate(
      {
        name: defaults.name,
        make: defaults.make || null,
        model: defaults.model || null,
        strava_gear_id: defaults.strava_gear_id,
        bike_type_id: null,
        acquired_on: null,
        retired_on: defaults.retired_on,
      },
      {
        onError: () => {
          setModalDefaults(defaults)
          setCreateOpened(true)
        },
      },
    )
  }

  const select = (
    <Select
      aria-label={`Map ${gear.name || gear.gear_id} to a bike`}
      data={[...(bikes ?? []).map((bike) => ({ value: String(bike.id), label: bike.name })), { value: CREATE_NEW_BIKE, label: '+ Create new bike' }]}
      value={bikeId}
      onChange={handleChange}
      placeholder="Map to a bike…"
      disabled={updateBike.isPending}
      w={phone ? '100%' : 200}
      size={phone ? 'md' : 'sm'}
      styles={phone ? { input: { minHeight: 44 } } : undefined}
    />
  )
  const trackButton = (
    <Button variant="outline" size={phone ? 'md' : 'sm'} onClick={handleTrackAsRetired} loading={createBike.isPending} style={phone ? { flex: 1 } : undefined}>
      {phone ? 'Track as retired' : 'Track as retired bike'}
    </Button>
  )
  const dontTrackButton = (
    <Button variant="subtle" color="gray" size={phone ? 'md' : 'sm'} onClick={() => ignoreGear.mutate(gear.gear_id)} loading={ignoreGear.isPending} style={phone ? { flex: 1 } : undefined}>
      Don&apos;t track
    </Button>
  )
  const modal = <BikeFormModal opened={createOpened} onClose={() => setCreateOpened(false)} createDefaults={modalDefaults} />

  if (phone) {
    return (
      <div
        id={gearRowId(gear.gear_id)}
        style={{
          border: '1px solid var(--mantine-color-orange-filled)',
          borderRadius: 'var(--mantine-radius-md)',
          padding: 'var(--mantine-spacing-sm)',
          background: highlighted ? 'var(--mantine-color-yellow-light)' : undefined,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--mantine-spacing-sm)',
        }}
      >
        <GearIdentity gear={gear} />
        {select}
        <Group gap="xs" wrap="nowrap">
          {trackButton}
          {dontTrackButton}
        </Group>
        {modal}
      </div>
    )
  }

  return (
    <DataListRow id={gearRowId(gear.gear_id)} stacked tone={highlighted ? 'highlight' : undefined}>
      <Group justify="space-between" wrap="wrap" gap="sm">
        <Group gap="sm" wrap="nowrap" style={{ minWidth: 0, flex: '1 1 260px' }}>
          <GearIcon tone="issue" />
          <GearIdentity gear={gear} />
        </Group>
        {gearActionsLayout(gear) === 'buttons' ? (
          <Group gap="xs" wrap="nowrap">
            {trackButton}
            {dontTrackButton}
            {select}
          </Group>
        ) : (
          <Group gap="xs" wrap="nowrap">
            {select}
            <Menu position="bottom-end">
              <Menu.Target>
                <ActionIcon variant="default" size="lg" aria-label={`More actions for ${gear.name || gear.gear_id}`}>
                  <IconDots size={16} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item onClick={handleTrackAsRetired}>Track as retired bike</Menu.Item>
                <Menu.Item onClick={() => ignoreGear.mutate(gear.gear_id)}>Don&apos;t track</Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        )}
      </Group>
      {modal}
    </DataListRow>
  )
}
