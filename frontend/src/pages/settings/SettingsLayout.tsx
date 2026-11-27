import { Anchor, Box, Group, Stack, Text, Title } from '@mantine/core'
import { NavLink as RouterNavLink, Outlet } from 'react-router-dom'
import SettingsSectionMenu from '../../components/settings/SettingsSectionMenu'
import { useIsMobile } from '../../hooks/useIsMobile'
import { SETTINGS_SECTIONS, SETTINGS_TAGLINE } from './settingsSections'

// The frame around every Settings section (docs/frontend-ui.md, "Layout
// and navigation"). Desktop and tablet: the page header, then the section
// menu and the section side by side in a wrapping row, so the menu stacks
// above the section when the window narrows. Each section renders its own
// SettingsPageHeader.
export default function SettingsLayout() {
  const isMobile = useIsMobile()

  if (isMobile) {
    return (
      <Stack>
        <Title order={2}>Settings</Title>
        <Group gap="md" wrap="nowrap" style={{ overflowX: 'auto', width: '100%' }} pb={4}>
          {SETTINGS_SECTIONS.map((section) => (
            <Anchor key={section.key} component={RouterNavLink} to={section.path} style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
              {section.label}
            </Anchor>
          ))}
        </Group>
        <Outlet />
      </Stack>
    )
  }

  return (
    <Stack gap="lg">
      <Stack gap={2}>
        <Title order={2}>Settings</Title>
        <Text c="dimmed">{SETTINGS_TAGLINE}</Text>
      </Stack>
      <Box style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 'var(--mantine-spacing-xl)' }}>
        <Box style={{ flex: '1 1 220px', maxWidth: 240 }}>
          <SettingsSectionMenu />
        </Box>
        <Box style={{ flex: '999 1 560px', minWidth: 0 }}>
          <Outlet />
        </Box>
      </Box>
    </Stack>
  )
}
