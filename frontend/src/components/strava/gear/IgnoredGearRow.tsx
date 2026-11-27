import { Button, Group } from '@mantine/core'
import DataListRow from '../../datalist/DataListRow'
import { useUnignoreGear } from '../../../api/mutations'
import { notTrackedSince } from './gearBands'
import { GearIcon, GearIdentity } from './GearParts'
import type { StravaIgnoredGear } from '../../../types/models'

// Gear set aside with "Don't track": the same name, chips and line as gear
// needing a decision, since when, and Un-ignore.
export default function IgnoredGearRow({ gear, phone = false }: { gear: StravaIgnoredGear; phone?: boolean }) {
  const unignoreGear = useUnignoreGear()

  return (
    <DataListRow stacked>
      <Group justify="space-between" wrap={phone ? 'wrap' : 'nowrap'} gap="sm">
        <Group gap="sm" wrap="nowrap" style={{ minWidth: 0, flex: '1 1 240px' }}>
          {!phone && <GearIcon tone="muted" />}
          <GearIdentity gear={gear} extra={notTrackedSince(gear)} />
        </Group>
        <Button
          variant="default"
          size={phone ? 'md' : 'sm'}
          onClick={() => unignoreGear.mutate(gear.gear_id)}
          loading={unignoreGear.isPending}
          fullWidth={phone}
        >
          Un-ignore
        </Button>
      </Group>
    </DataListRow>
  )
}
