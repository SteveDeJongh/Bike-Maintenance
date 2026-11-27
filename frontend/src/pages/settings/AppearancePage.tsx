import { SegmentedControl, Stack, Text, useMantineColorScheme } from '@mantine/core'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'

const OPTIONS = [
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
  { label: 'System', value: 'auto' },
]

export default function AppearancePage() {
  const { colorScheme, setColorScheme } = useMantineColorScheme()

  return (
    <Stack maw={360}>
      <SettingsPageHeader section="appearance" />
      <Text c="dimmed">
        Choose a light or dark theme, or follow your system setting. Applies immediately and is
        remembered on this device.
      </Text>
      <SegmentedControl
        value={colorScheme}
        onChange={(value) => setColorScheme(value as 'light' | 'dark' | 'auto')}
        data={OPTIONS}
      />
    </Stack>
  )
}
