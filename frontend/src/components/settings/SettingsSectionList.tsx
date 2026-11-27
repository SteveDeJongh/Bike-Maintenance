import { Paper, Stack, Text, Title, useMantineColorScheme } from '@mantine/core'
import { Link } from 'react-router-dom'
import { IconChevronRight, IconLogout } from '@tabler/icons-react'
import { useBikeTypes, useComponentCategorySettings, useCurrentUser, useNotificationSetting, useServiceTypes, useStravaStatus } from '../../api/queries'
import { useAllCategories } from '../../hooks/useAllCategories'
import { useSignOut } from '../../hooks/useSignOut'
import { SETTINGS_TAGLINE, settingsSection, settingsSectionsByGroup } from '../../pages/settings/settingsSections'
import { sectionValue, stravaConnectionLine, stravaIssueLine, type SectionValueSources } from '../../pages/settings/settingsSectionList'
import classes from './Settings.module.css'

// /settings on a phone (in place of the desktop menu): Strava as a
// featured card, then the Tracking and You groups as cards of rows with
// their current value, ending with Sign out. Every value comes from a query
// that's already cached or a small per-user list (settingsSectionList.ts).
export default function SettingsSectionList() {
  const { data: stravaStatus } = useStravaStatus()
  const categories = useAllCategories()
  const { data: categorySettings } = useComponentCategorySettings()
  const { data: serviceTypes } = useServiceTypes()
  const { data: bikeTypes } = useBikeTypes()
  const { data: alerts } = useNotificationSetting()
  const { data: user } = useCurrentUser()
  const { colorScheme } = useMantineColorScheme()
  const signOut = useSignOut()

  const sources: SectionValueSources = {
    // The baseline plus custom categories, once the settings have loaded.
    categoryCount: categorySettings ? categories.length : undefined,
    serviceTypeCount: serviceTypes?.length,
    bikeTypeCount: bikeTypes?.length,
    alerts,
    colorScheme,
    email: user?.email,
  }

  const strava = settingsSection('strava')
  const issue = stravaIssueLine(stravaStatus)
  const groups = settingsSectionsByGroup().filter((group) => group.key !== 'sync')

  return (
    <Stack gap="lg">
      <Stack gap={2}>
        <Title order={2}>Settings</Title>
        <Text c="dimmed">{SETTINGS_TAGLINE}</Text>
      </Stack>

      <Paper component={Link} to={strava.path} withBorder radius="md" p="md" className={classes.stravaCard}
        // An issue: the orange border (inline, so it beats Paper's own border colour).
        style={issue ? { borderColor: 'var(--mantine-color-orange-filled)' } : undefined}
      >
        <strava.icon size={28} stroke={1.75} />
        <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
          <Text fw={600}>{strava.label}</Text>
          <Text size="sm" c="dimmed">
            {stravaConnectionLine(stravaStatus) ?? ' '}
          </Text>
          {issue && (
            <Text size="sm" c="orange">
              {issue}
            </Text>
          )}
        </Stack>
        <IconChevronRight size={18} stroke={1.75} color="var(--mantine-color-dimmed)" />
      </Paper>

      {groups.map((group) => (
        <Stack key={group.key} gap={6}>
          <Text className={classes.groupLabel} px="xs">
            {group.label}
          </Text>
          <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
            {group.sections.map((section) => {
              const value = sectionValue(section.key, sources)
              return (
                <Link key={section.key} to={section.path} className={classes.listRow}>
                  <span className={classes.rowIcon}>
                    <section.icon size={20} stroke={1.75} />
                  </span>
                  <span className={classes.rowLabel}>{section.label}</span>
                  {value && <span className={classes.rowValue}>{value}</span>}
                  <IconChevronRight size={18} stroke={1.75} color="var(--mantine-color-dimmed)" />
                </Link>
              )
            })}
            {group.key === 'you' && (
              <button type="button" className={`${classes.listRow} ${classes.listRowDanger}`} onClick={signOut}>
                <IconLogout size={20} stroke={1.75} />
                <span className={classes.rowLabel}>Sign out</span>
              </button>
            )}
          </Paper>
        </Stack>
      ))}
    </Stack>
  )
}
