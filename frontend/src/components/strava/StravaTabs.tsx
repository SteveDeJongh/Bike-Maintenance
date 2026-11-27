import { Badge, Group, SegmentedControl } from '@mantine/core'

export type StravaTab = 'gear' | 'rides'

function TabLabel({ label, count }: { label: string; count: number }) {
  return (
    <Group gap={6} wrap="nowrap" justify="center">
      {label}
      {count > 0 && (
        <Badge size="sm" color="orange" variant="filled" circle={count < 10} aria-label={`${count} need attention`}>
          {count}
        </Badge>
      )}
    </Group>
  )
}

// Gear and Rides, in the inset SegmentedControl style of Activity's Group
// by. Each shows an orange count above 0: Gear the gear needing a decision,
// Rides the rides needing attention (both kinds, the same count as the nav
// badge). The page keeps the value in ?tab=.
export default function StravaTabs({
  value,
  onChange,
  gearCount,
  ridesCount,
  fullWidth = false,
}: {
  value: StravaTab
  onChange: (tab: StravaTab) => void
  gearCount: number
  ridesCount: number
  fullWidth?: boolean
}) {
  return (
    <SegmentedControl
      radius="xl"
      fullWidth={fullWidth}
      value={value}
      onChange={(next) => onChange(next as StravaTab)}
      data={[
        { value: 'gear', label: <TabLabel label="Gear" count={gearCount} /> },
        { value: 'rides', label: <TabLabel label="Rides" count={ridesCount} /> },
      ]}
      // Full width on a phone, 38px or more tall.
      size={fullWidth ? 'md' : 'sm'}
      styles={fullWidth ? { label: { minHeight: 38, display: 'flex', alignItems: 'center', justifyContent: 'center' } } : undefined}
      style={{ alignSelf: fullWidth ? 'stretch' : 'flex-start' }}
    />
  )
}
