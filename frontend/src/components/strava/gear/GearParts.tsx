import type { ReactNode } from 'react'
import { Badge, Box, Group, Stack, Text } from '@mantine/core'
import { IconBike } from '@tabler/icons-react'
import { gearChips, gearLine } from './gearBands'
import type { StravaGear } from '../../../types/models'

// The Gear tab's shared pieces: a band's title, the gear icon and a gear's
// name, chips and line.

export function BandDot({ tone }: { tone: 'issue' | 'ok' | 'hollow' }) {
  const style =
    tone === 'hollow'
      ? { border: '1.5px solid var(--mantine-color-dimmed)' }
      : { background: tone === 'issue' ? 'var(--mantine-color-orange-filled)' : 'var(--mantine-color-teal-filled)' }
  return <Box w={8} h={8} style={{ borderRadius: '50%', flexShrink: 0, ...style }} />
}

export function BandTitle({ tone, label, count, detail }: { tone: 'issue' | 'ok' | 'hollow'; label: string; count: number; detail?: ReactNode }) {
  return (
    <Group gap={8} wrap="wrap">
      <BandDot tone={tone} />
      <Text size="sm" fw={600}>
        {label} · {count}
      </Text>
      {detail && (
        <Text size="xs" c="dimmed">
          {detail}
        </Text>
      )}
    </Group>
  )
}

export function BandHint({ children }: { children: ReactNode }) {
  return (
    <Text size="xs" c="dimmed">
      {children}
    </Text>
  )
}

// A 36px circle with a bike: orange-tinted for gear needing a decision,
// grey for gear set aside.
export function GearIcon({ tone }: { tone: 'issue' | 'muted' }) {
  return (
    <Box
      w={36}
      h={36}
      style={{
        flexShrink: 0,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: tone === 'issue' ? 'var(--mantine-color-orange-light)' : 'var(--mantine-color-gray-light)',
        color: tone === 'issue' ? 'var(--mantine-color-orange-light-color)' : 'var(--mantine-color-dimmed)',
      }}
    >
      <IconBike size={18} stroke={1.75} />
    </Box>
  )
}

// The gear's name and chips over its dimmed line (gearLine), plus any
// extra line (e.g. "Not tracked since Oct 2").
export function GearIdentity({
  gear,
  extra,
}: {
  gear: Pick<StravaGear, 'gear_id' | 'name' | 'brand_name' | 'model_name' | 'retired' | 'activity_count' | 'distance_meters' | 'last_activity_on'> & {
    resurfaced?: boolean
  }
  extra?: ReactNode
}) {
  return (
    <Stack gap={2} style={{ minWidth: 0 }}>
      <Group gap={6} wrap="wrap">
        <Text size="sm" fw={600} style={{ overflowWrap: 'anywhere' }}>
          {gear.name || gear.gear_id}
        </Text>
        {gearChips(gear).map((chip) => (
          <Badge
            key={chip.label}
            size="xs"
            tt="none"
            variant={chip.tone === 'issue' ? 'light' : 'outline'}
            color={chip.tone === 'issue' ? 'orange' : 'gray'}
          >
            {chip.label}
          </Badge>
        ))}
      </Group>
      <Text size="xs" c="dimmed">
        {gearLine(gear)}
      </Text>
      {extra && (
        <Text size="xs" c="dimmed">
          {extra}
        </Text>
      )}
    </Stack>
  )
}
