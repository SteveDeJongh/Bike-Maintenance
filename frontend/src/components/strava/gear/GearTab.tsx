import { useState } from 'react'
import { Alert, Button, Paper, Stack, Text } from '@mantine/core'
import DataList, { DataListBand } from '../../datalist/DataList'
import { useIgnoredGear, useMappedGear, useUnmappedGear } from '../../../api/queries'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { buildGearBands, NOTHING_TO_DECIDE } from './gearBands'
import { BandHint, BandTitle } from './GearParts'
import UndecidedGearRow from './UndecidedGearRow'
import LinkedGearRow, { LinkedGearHeader } from './LinkedGearRow'
import IgnoredGearRow from './IgnoredGearRow'
import PageLoader from '../../PageLoader'

// The Gear tab (docs/strava.md, "Settings → Strava"): one panel of three
// bands -- Needs a decision, Linked to a bike, and Not tracked (collapsed,
// hidden at 0). Every action is today's: map / create / track as retired /
// don't track, change or unlink, un-ignore.
export default function GearTab() {
  const isMobile = useIsMobile()
  const unmapped = useUnmappedGear()
  const mapped = useMappedGear()
  const ignored = useIgnoredGear()
  const [showIgnored, setShowIgnored] = useState(false)

  if (unmapped.isPending || mapped.isPending || ignored.isPending) return <PageLoader />
  const failed = [unmapped, mapped, ignored].find((query) => query.isError)
  if (failed?.error) {
    return (
      <Alert color="red" title="Failed to load Strava gear">
        {failed.error.message}
      </Alert>
    )
  }

  const bands = buildGearBands({ unmapped: unmapped.data ?? [], mapped: mapped.data ?? [], ignored: ignored.data ?? [] })
  const toggleIgnored = (
    <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setShowIgnored((current) => !current)}>
      {showIgnored ? 'Hide' : 'Show'}
    </Button>
  )

  if (isMobile) {
    return (
      <Stack gap="md">
        <Stack gap="xs">
          <BandTitle tone="issue" label="Needs a decision" count={bands.decision.count} />
          {bands.decision.count === 0 ? (
            <Paper withBorder radius="md" p="sm">
              <Text size="sm" c="dimmed">
                {NOTHING_TO_DECIDE}
              </Text>
            </Paper>
          ) : (
            bands.decision.rows.map((gear) => <UndecidedGearRow key={gear.gear_id} gear={gear} phone />)
          )}
        </Stack>

        <Stack gap="xs">
          <BandTitle tone="ok" label="Linked to a bike" count={bands.linked.count} />
          {bands.linked.count > 0 && (
            <DataList template="1fr" minWidth={0} stacked>
              {bands.linked.rows.map((bike) => (
                <LinkedGearRow key={bike.bike_id} bike={bike} phone />
              ))}
            </DataList>
          )}
        </Stack>

        {bands.notTracked && (
          <DataList template="1fr" minWidth={0} stacked>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '10px 12px', minHeight: 44 }}>
              <BandTitle tone="hollow" label="Not tracked" count={bands.notTracked.count} detail={bands.notTracked.summary} />
              {toggleIgnored}
            </div>
            {showIgnored && bands.notTracked.rows.map((gear) => <IgnoredGearRow key={gear.gear_id} gear={gear} phone />)}
          </DataList>
        )}
      </Stack>
    )
  }

  return (
    <DataList template="1fr" minWidth={0} stacked>
      <DataListBand
        title={<BandTitle tone="issue" label="Needs a decision" count={bands.decision.count} />}
        aside={<BandHint>Map it to a bike, track it as a retired bike, or don&apos;t track it</BandHint>}
      />
      {bands.decision.count === 0 ? (
        <Text size="sm" c="dimmed" px={12} py={10} style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
          {NOTHING_TO_DECIDE}
        </Text>
      ) : (
        bands.decision.rows.map((gear) => <UndecidedGearRow key={gear.gear_id} gear={gear} />)
      )}

      <DataListBand
        title={<BandTitle tone="ok" label="Linked to a bike" count={bands.linked.count} />}
        aside={<BandHint>Rides on this gear count toward the bike and its installed parts</BandHint>}
      />
      {bands.linked.count > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: 640 }}>
            <LinkedGearHeader />
            {bands.linked.rows.map((bike) => (
              <LinkedGearRow key={bike.bike_id} bike={bike} />
            ))}
          </div>
        </div>
      )}

      {bands.notTracked && (
        <>
          <DataListBand
            title={<BandTitle tone="hollow" label="Not tracked" count={bands.notTracked.count} detail={bands.notTracked.summary} />}
            aside={toggleIgnored}
          />
          {showIgnored && bands.notTracked.rows.map((gear) => <IgnoredGearRow key={gear.gear_id} gear={gear} />)}
        </>
      )}
    </DataList>
  )
}
