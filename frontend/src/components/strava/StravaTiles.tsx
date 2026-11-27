import TileRow from '../TileRow'
import StatTile from '../dashboard/StatTile'
import { useIgnoredGear, useMappedGear, useUnmappedGear } from '../../api/queries'
import { stravaTileValues } from './stravaTileValues'
import type { StravaStatus } from '../../types/models'

// The four tiles under the connection card (stravaTileValues): the gear
// counts from the Gear tab's own lists, the ride counts from the status.
export default function StravaTiles({ status }: { status: StravaStatus }) {
  const { data: mapped } = useMappedGear()
  const { data: unmapped } = useUnmappedGear()
  const { data: ignored } = useIgnoredGear()
  const tiles = stravaTileValues({ mappedCount: mapped?.length, unmappedCount: unmapped?.length, ignoredCount: ignored?.length, status })

  return (
    <TileRow label="Strava summary" minTileWidth={160}>
      {tiles.map((tile) => (
        <StatTile
          key={tile.key}
          label={tile.label}
          value={tile.value == null ? '–' : tile.value.toLocaleString()}
          secondary={tile.secondary ?? ' '}
          tone={tile.issue ? 'issue' : undefined}
        />
      ))}
    </TileRow>
  )
}
