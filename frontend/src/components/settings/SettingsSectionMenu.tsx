import { Badge, Stack, Text } from '@mantine/core'
import { NavLink } from 'react-router-dom'
import { navBadgeCount } from '../navDestinations'
import { useNavBadgeSources } from '../../hooks/useNavBadgeSources'
import { settingsSectionsByGroup } from '../../pages/settings/settingsSections'
import classes from './Settings.module.css'

// Settings' section menu on desktop and tablet: the settingsSections
// groups, each item a real link (React Router's NavLink sets
// aria-current="page" on the active one, which the CSS styles), with
// Strava's needs-attention count from the nav badge source.
export default function SettingsSectionMenu() {
  const badgeSources = useNavBadgeSources()

  return (
    <nav aria-label="Settings sections">
      <Stack gap="md">
        {settingsSectionsByGroup().map((group) => (
          <Stack key={group.key} gap={4}>
            <Text className={classes.groupLabel} px={10}>
              {group.label}
            </Text>
            {group.sections.map((section) => {
              const count = navBadgeCount(section, badgeSources)
              return (
                <NavLink key={section.key} to={section.path} className={classes.menuItem}>
                  <section.icon size={18} stroke={1.75} />
                  <span className={classes.menuLabel}>{section.label}</span>
                  {count != null && (
                    <Badge size="sm" color="orange" variant="filled" circle={count < 10} aria-label={`${count} need attention`}>
                      {count}
                    </Badge>
                  )}
                </NavLink>
              )
            })}
          </Stack>
        ))}
      </Stack>
    </nav>
  )
}
