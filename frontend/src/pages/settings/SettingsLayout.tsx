import { Anchor, Box, Stack, Text, Title } from '@mantine/core'
import { Link, Navigate, Outlet, useMatch } from 'react-router-dom'
import { IconChevronLeft } from '@tabler/icons-react'
import SettingsSectionList from '../../components/settings/SettingsSectionList'
import SettingsSectionMenu from '../../components/settings/SettingsSectionMenu'
import { useIsMobile } from '../../hooks/useIsMobile'
import { MOBILE_TAP_TARGET_STYLE } from '../../utils/touchTarget'
import { SETTINGS_SECTIONS, SETTINGS_TAGLINE } from './settingsSections'

// The frame around every Settings section (docs/frontend-ui.md, "Layout
// and navigation"). Desktop and tablet: the page header, then the section
// menu and the section side by side in a wrapping row, so the menu stacks
// above the section when the window narrows. Each section renders its own
// SettingsPageHeader.
//
// The layout is picked from useIsMobile, which reads matchMedia
// synchronously on the first render -- no flash of the wrong one.
export default function SettingsLayout() {
  const isMobile = useIsMobile()
  const onIndex = useMatch('/settings') != null

  // Phone: /settings is the section list (SettingsIndex); a section shows
  // only a back link to it above its own header -- no menu.
  if (isMobile) {
    if (onIndex) return <Outlet />
    return (
      <Stack gap="xs">
        <Anchor component={Link} to="/settings" size="sm" style={{ ...MOBILE_TAP_TARGET_STYLE, alignItems: 'center', alignSelf: 'flex-start', gap: 2 }}>
          <IconChevronLeft size={16} stroke={2} />
          Settings
        </Anchor>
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

// /settings: the section list on a phone, the first section on desktop.
export function SettingsIndex() {
  const isMobile = useIsMobile()
  return isMobile ? <SettingsSectionList /> : <Navigate to={SETTINGS_SECTIONS[0].path} replace />
}
