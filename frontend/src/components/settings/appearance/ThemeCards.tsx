import { Box, Group, Paper, Radio, Text, useMantineColorScheme, useMantineTheme } from '@mantine/core'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { THEME_OPTIONS, chooseTheme, previewPalette, type PreviewPalette } from './appearanceModel'

// A ~96px sketch of an app page in one scheme: a title bar, two panels and
// a primary button.
function MiniPage({ palette }: { palette: PreviewPalette }) {
  return (
    <Box style={{ position: 'absolute', inset: 0, background: palette.body, padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Box style={{ height: 8, width: '45%', borderRadius: 2, background: palette.text, opacity: 0.85 }} />
      <Box style={{ display: 'flex', gap: 6, flex: 1 }}>
        {[0, 1].map((index) => (
          <Box
            key={index}
            style={{ flex: 1, borderRadius: 4, background: palette.panel, border: `1px solid ${palette.border}`, padding: 5, display: 'flex', flexDirection: 'column', gap: 4 }}
          >
            <Box style={{ height: 4, width: '70%', borderRadius: 2, background: palette.dimmed }} />
            <Box style={{ height: 4, width: '50%', borderRadius: 2, background: palette.dimmed, opacity: 0.7 }} />
          </Box>
        ))}
      </Box>
      <Box style={{ height: 12, width: 40, borderRadius: 3, background: palette.primary, alignSelf: 'flex-end' }} />
    </Box>
  )
}

function ThemePreview({ value }: { value: string }) {
  const theme = useMantineTheme()
  const light = previewPalette(theme, 'light')
  const dark = previewPalette(theme, 'dark')
  return (
    <Box aria-hidden style={{ position: 'relative', height: 96, borderRadius: 'var(--mantine-radius-sm)', overflow: 'hidden' }}>
      {value === 'light' ? (
        <MiniPage palette={light} />
      ) : value === 'dark' ? (
        <MiniPage palette={dark} />
      ) : (
        <>
          {/* System: light on the left, dark on the right. */}
          <MiniPage palette={dark} />
          <Box style={{ position: 'absolute', inset: 0, clipPath: 'inset(0 50% 0 0)' }}>
            <MiniPage palette={light} />
          </Box>
        </>
      )}
    </Box>
  )
}

// Appearance's Theme choice: a real radio group of three cards, each a
// preview over its radio and label. Picking one applies it at once and is
// stored on this device, as before.
export default function ThemeCards() {
  const phone = useIsMobile()
  const { colorScheme, setColorScheme } = useMantineColorScheme()

  return (
    <Radio.Group value={colorScheme} onChange={(value) => chooseTheme(value, setColorScheme)} aria-label="Theme">
      <Box
        style={{
          display: 'grid',
          // Three to a row at 390px on a phone; the desktop's 200px minimum otherwise.
          gridTemplateColumns: `repeat(auto-fill, minmax(${phone ? 96 : 200}px, 1fr))`,
          gap: phone ? 'var(--mantine-spacing-xs)' : 'var(--mantine-spacing-md)',
        }}
      >
        {THEME_OPTIONS.map((option) => {
          const selected = colorScheme === option.value
          return (
            <Paper
              key={option.value}
              component="label"
              radius="md"
              p={phone ? 6 : 'sm'}
              style={{
                cursor: 'pointer',
                border: selected ? '2px solid var(--mantine-primary-color-filled)' : '1px solid var(--mantine-color-default-border)',
                // Keep the content still when the border thickens.
                margin: selected ? 0 : 1,
              }}
            >
              <ThemePreview value={option.value} />
              <Group gap={8} wrap="nowrap" mt="sm" style={{ minHeight: phone ? 44 : undefined }}>
                <Radio value={option.value} aria-label={option.label} />
                <Text size="sm" fw={selected ? 600 : 500}>
                  {option.label}
                </Text>
              </Group>
            </Paper>
          )
        })}
      </Box>
    </Radio.Group>
  )
}
