import type { ReactNode } from 'react'
import { Box, Group, Stack, Text, Title } from '@mantine/core'
import { useIsMobile } from '../../hooks/useIsMobile'
import { settingsSection, type SettingsSectionKey } from '../../pages/settings/settingsSections'

// The one heading on every Settings section page: its title and dimmed
// description from settingsSections, and optional actions on the right
// (e.g. Service types' "Add type"). On a phone the actions become a
// full-width row under the description.
export default function SettingsPageHeader({ section, actions }: { section: SettingsSectionKey; actions?: ReactNode }) {
  const { label, description } = settingsSection(section)
  const phone = useIsMobile()
  const heading = (
    <Stack gap={2} style={{ flex: '1 1 240px', minWidth: 0 }}>
      <Title order={3} fz={20} fw={700} lh={1.3}>
        {label}
      </Title>
      <Text size="sm" c="dimmed" maw="var(--app-readable-width)">
        {description}
      </Text>
    </Stack>
  )

  if (phone) {
    return (
      <Stack gap="sm">
        {heading}
        {actions && <Box className="settings-header-actions-phone">{actions}</Box>}
      </Stack>
    )
  }

  return (
    <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
      {heading}
      {actions && <Group gap="xs">{actions}</Group>}
    </Group>
  )
}
