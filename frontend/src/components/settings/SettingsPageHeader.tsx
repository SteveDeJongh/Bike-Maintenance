import type { ReactNode } from 'react'
import { Group, Stack, Text, Title } from '@mantine/core'
import { settingsSection, type SettingsSectionKey } from '../../pages/settings/settingsSections'

// The one heading on every Settings section page: its title and dimmed
// description from settingsSections, and optional actions on the right
// (e.g. Service types' "Add type").
export default function SettingsPageHeader({ section, actions }: { section: SettingsSectionKey; actions?: ReactNode }) {
  const { label, description } = settingsSection(section)
  return (
    <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
      <Stack gap={2} style={{ flex: '1 1 240px', minWidth: 0 }}>
        <Title order={3} fz={20} fw={700} lh={1.3}>
          {label}
        </Title>
        <Text size="sm" c="dimmed">
          {description}
        </Text>
      </Stack>
      {actions && <Group gap="xs">{actions}</Group>}
    </Group>
  )
}
