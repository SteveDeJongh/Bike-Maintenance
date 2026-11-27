import { Badge, Box, Group, Stack, Anchor, Title } from '@mantine/core'
import { NavLink as RouterNavLink, Outlet } from 'react-router-dom'
import { useIsMobile } from '../../hooks/useIsMobile'
import { useNavBadgeSources } from '../../hooks/useNavBadgeSources'
import { navBadgeCount } from '../../components/navDestinations'
import { SETTINGS_SECTIONS, type SettingsSection } from './settingsSections'

export default function SettingsLayout() {
  // Below `sm` the fixed-width vertical sidebar next to the content would
  // force the page wider than the viewport -- swap it for a horizontally
  // scrollable row above the content instead of letting it overflow.
  const isMobile = useIsMobile()
  const badgeSources = useNavBadgeSources()
  const label = (link: SettingsSection) => {
    const count = navBadgeCount(link, badgeSources)
    return (
      <Group gap={6} wrap="nowrap" component="span">
        {link.label}
        {count != null && (
          <Badge size="xs" circle={count < 10} aria-label={`${count} need attention`}>
            {count}
          </Badge>
        )}
      </Group>
    )
  }

  return (
    <Stack>
      <Title order={2}>Settings</Title>
      <Group align="flex-start" gap={isMobile ? 'md' : 'xl'} wrap={isMobile ? 'wrap' : 'nowrap'}>
        {isMobile ? (
          <Group gap="md" wrap="nowrap" style={{ overflowX: 'auto', width: '100%' }} pb={4}>
            {SETTINGS_SECTIONS.map((link) => (
              <Anchor key={link.key} component={RouterNavLink} to={link.path} style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                {label(link)}
              </Anchor>
            ))}
          </Group>
        ) : (
          <Stack w={200} gap="xs">
            {SETTINGS_SECTIONS.map((link) => (
              <Anchor key={link.key} component={RouterNavLink} to={link.path}>
                {label(link)}
              </Anchor>
            ))}
          </Stack>
        )}
        <Box style={{ flex: 1, minWidth: 0 }}>
          <Outlet />
        </Box>
      </Group>
    </Stack>
  )
}
