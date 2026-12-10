import { Paper, Stack, Text, Title } from '@mantine/core'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'
import ThemeCards from '../../components/settings/appearance/ThemeCards'

// Settings → Appearance (docs/frontend-ui.md, "Settings pages"): the Theme
// panel. The choice applies at once and is kept per device.
export default function AppearancePage() {
  return (
    <Stack maw="var(--app-readable-width)">
      <SettingsPageHeader section="appearance" />
      <Paper component="section" aria-labelledby="appearance-theme" withBorder radius="md" p="md">
        <Stack gap="md">
          <Stack gap={2}>
            <Title id="appearance-theme" order={4} fz="md">
              Theme
            </Title>
            <Text size="sm" c="dimmed">
              System follows your phone or computer&apos;s light or dark setting.
            </Text>
          </Stack>
          <ThemeCards />
        </Stack>
      </Paper>
    </Stack>
  )
}
