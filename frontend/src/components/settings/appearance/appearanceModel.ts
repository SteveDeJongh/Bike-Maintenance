import type { MantineColorScheme } from '@mantine/core'

// The theme cards, in order. "auto" is Mantine's System: it follows the
// phone or computer. The choice is stored per device (main.tsx's
// localStorageColorSchemeManager), and new devices start on System.
export const THEME_OPTIONS: { value: MantineColorScheme; label: string }[] = [
  { value: 'auto', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export function isThemeChoice(value: string): value is MantineColorScheme {
  return THEME_OPTIONS.some((option) => option.value === value)
}

// Picking a card applies it at once -- no Save.
export function chooseTheme(value: string, setColorScheme: (scheme: MantineColorScheme) => void): void {
  if (isThemeChoice(value)) setColorScheme(value)
}

export interface PreviewPalette {
  body: string
  panel: string
  border: string
  text: string
  dimmed: string
  primary: string
}

interface ThemeColors {
  white: string
  colors: { dark: readonly string[]; gray: readonly string[] } & Record<string, readonly string[]>
  primaryColor: string
  primaryShade: number | { light: number; dark: number }
}

// One scheme's colours, read from the theme itself rather than the active
// scheme's CSS variables, so each preview shows its own scheme whichever is
// on -- the one place the app draws both at once. Mirrors index.css's dark
// surfaces (panels on dark-6 over a dark-7 body).
export function previewPalette(theme: ThemeColors, scheme: 'light' | 'dark'): PreviewPalette {
  const shade = typeof theme.primaryShade === 'number' ? theme.primaryShade : theme.primaryShade[scheme]
  const primary = theme.colors[theme.primaryColor][shade]
  if (scheme === 'light') {
    return { body: theme.white, panel: theme.colors.gray[0], border: theme.colors.gray[3], text: theme.colors.dark[7], dimmed: theme.colors.gray[5], primary }
  }
  return { body: theme.colors.dark[7], panel: theme.colors.dark[6], border: theme.colors.dark[4], text: theme.colors.dark[0], dimmed: theme.colors.dark[2], primary }
}
