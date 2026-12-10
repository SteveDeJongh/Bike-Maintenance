import { useState, type ReactNode } from 'react'
import { Alert, Anchor, Box, Button, Group, NumberInput, Paper, Stack, Switch, Text } from '@mantine/core'
import { IconChevronRight } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import { useCategoryServiceRequirements, useComponentCategorySettings, useNotificationSetting } from '../../api/queries'
import { useUpdateNotificationSetting } from '../../api/mutations'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'
import { categorySettingsPath } from '../../components/settings/categories/categorySettingsModel'
import { categoryOverrides, serviceAlertExample, thresholdError } from '../../components/settings/serviceAlerts/serviceAlertsModel'
import { categoryLabel } from '../../constants'
import { useAllCategories } from '../../hooks/useAllCategories'
import { useIsMobile } from '../../hooks/useIsMobile'
import { MOBILE_TAP_TARGET_STYLE } from '../../utils/touchTarget'
import type { NotificationSetting } from '../../types/models'
import PageLoader from '../../components/PageLoader'

// Settings → Service alerts (docs/frontend-ui.md, "Settings pages"): the
// global NotificationSetting (alerts on/off, the warning threshold with a
// live example), and the categories that override it. Saved with the
// header's Save, as before.
export default function ServiceAlertsPage() {
  const { data: setting, isPending, isError, error } = useNotificationSetting()

  if (isPending || isError || !setting) {
    return (
      <Stack maw="var(--app-readable-width)">
        <SettingsPageHeader section="service-alerts" />
        {isPending ? (
          <PageLoader />
        ) : (
          <Alert color="red" title="Failed to load service alert settings">
            {error?.message}
          </Alert>
        )}
      </Stack>
    )
  }
  return <ServiceAlertsForm key={JSON.stringify(setting)} setting={setting} />
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <Paper withBorder radius="md" p="md">
      {children}
    </Paper>
  )
}

function PanelTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <Stack gap={2} style={{ flex: '1 1 260px', minWidth: 0 }}>
      <Text fw={600}>{title}</Text>
      {hint && (
        <Text size="sm" c="dimmed">
          {hint}
        </Text>
      )}
    </Stack>
  )
}

function ServiceAlertsForm({ setting }: { setting: NotificationSetting }) {
  const phone = useIsMobile()
  const updateSetting = useUpdateNotificationSetting()
  const { data: templates } = useCategoryServiceRequirements()
  const { data: categorySettings } = useComponentCategorySettings()
  const categoryOrder = useAllCategories()
  const [enabled, setEnabled] = useState(setting.notifications_enabled)
  const [threshold, setThreshold] = useState<number | ''>(setting.warning_threshold_percent)

  const error = thresholdError(threshold)
  const dirty = enabled !== setting.notifications_enabled || threshold !== setting.warning_threshold_percent
  const example = serviceAlertExample(templates ?? [], categoryOrder, typeof threshold === 'number' && !error ? threshold : setting.warning_threshold_percent)
  const overrides = categoryOverrides(categorySettings ?? [], categoryOrder)
  const tap = phone ? MOBILE_TAP_TARGET_STYLE : undefined

  function handleSave() {
    if (error || threshold === '') return
    updateSetting.mutate({ notifications_enabled: enabled, warning_threshold_percent: threshold })
  }

  return (
    <Stack maw="var(--app-readable-width)">
      <SettingsPageHeader
        section="service-alerts"
        actions={
          <Button onClick={handleSave} disabled={!dirty || error !== null} loading={updateSetting.isPending}>
            Save
          </Button>
        }
      />

      {updateSetting.isError && <Alert color="red">{updateSetting.error.message}</Alert>}

      <Panel>
        <Group justify="space-between" wrap="nowrap" align="flex-start" gap="md">
          <PanelTitle
            title="Show service alerts"
            hint="Turning this off hides the alerts on bike and part pages. Home's Needs attention still lists everything that's due."
          />
          <Switch
            checked={enabled}
            onChange={(event) => setEnabled(event.currentTarget.checked)}
            aria-label="Show service alerts"
            size="md"
            style={tap}
          />
        </Group>
      </Panel>

      <Panel>
        <Stack gap="md">
          <Group justify="space-between" wrap="wrap" align="flex-start" gap="md">
            <PanelTitle title="Warn me early" hint={'A part shows as "soon" when this much of its interval is left, then "due" when it runs out.'} />
            <Group gap={6} wrap="nowrap" align="flex-start">
              <NumberInput
                aria-label="Warning threshold, percent of the interval left"
                value={threshold}
                onChange={(value) => setThreshold(value === '' ? '' : Number(value))}
                min={0}
                max={100}
                allowDecimal={false}
                suffix="%"
                w={88}
                error={error}
                styles={phone ? { input: { minHeight: 44 } } : undefined}
              />
              <Text size="sm" c="dimmed" mt={phone ? 12 : 6}>
                left
              </Text>
            </Group>
          </Group>

          {example && (
            <Box p="sm" style={{ background: 'var(--mantine-color-default-hover)', borderRadius: 'var(--mantine-radius-md)' }}>
              <Stack gap={6}>
                <Text size="xs" c="dimmed">
                  {example.label}
                </Text>
                <Box
                  aria-hidden
                  h={6}
                  style={{
                    borderRadius: 3,
                    background: `linear-gradient(to right, var(--mantine-color-teal-filled) 0 ${example.soonFraction * 100}%, var(--mantine-color-orange-filled) ${example.soonFraction * 100}% 100%)`,
                  }}
                />
                <Text size="xs" c="dimmed">
                  {example.scale}
                </Text>
              </Stack>
            </Box>
          )}
        </Stack>
      </Panel>

      <Panel>
        <Stack gap="sm">
          <Group justify="space-between" wrap="wrap" gap="xs">
            <Text fw={600}>Categories with their own setting</Text>
            <Anchor component={Link} to={categorySettingsPath()} size="sm" style={tap}>
              <Group gap={2} wrap="nowrap" component="span">
                Change in Component categories
                <IconChevronRight size={14} />
              </Group>
            </Anchor>
          </Group>
          {overrides.length === 0 ? (
            <Text size="sm" c="dimmed">
              No category has its own setting.
            </Text>
          ) : (
            <>
              <Box style={{ border: '1px solid var(--mantine-color-default-border)', borderRadius: 'var(--mantine-radius-md)', overflow: 'hidden' }}>
                {overrides.map((row, index) => (
                  <Anchor
                    key={row.category}
                    component={Link}
                    to={categorySettingsPath(row.category)}
                    underline="never"
                    className="data-list-row"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 8,
                      alignItems: 'center',
                      padding: '10px 12px',
                      minHeight: phone ? 44 : undefined,
                      color: 'var(--mantine-color-text)',
                      borderTop: index === 0 ? undefined : '1px solid var(--mantine-color-default-border)',
                    }}
                  >
                    <Text size="sm" fw={500}>
                      {categoryLabel(row.category)}
                    </Text>
                    <Text size="sm" c="dimmed" ta="right">
                      {row.text}
                    </Text>
                  </Anchor>
                ))}
              </Box>
              <Text size="xs" c="dimmed">
                Every other category uses the settings above.
              </Text>
            </>
          )}
        </Stack>
      </Panel>

      <Text size="xs" c="dimmed">
        A dismissed alert comes back after the next Strava sync, or straight away if it becomes due.
      </Text>
    </Stack>
  )
}
