import type { MantineColorsTuple } from '@mantine/core'

// The theme's own colour scales (main.tsx's createTheme), in their own
// module so tests can read the real values (e.g. the component timeline's
// contrast check) without importing the app's entry point.
export const THEME_COLORS: Record<'dark' | 'radar', MantineColorsTuple> = {
  // True-black body with layered greys for surfaces (Paper/Modal/AppShell
  // header -- see index.css, which lifts those to shade 6) and off-white/
  // grey text at a few strengths (0 primary, 2 dimmed). Index 0 = lightest,
  // 9 = darkest -- this mirrors the CSS-variable wiring Mantine's own
  // stylesheet uses (text=0, dimmed=2, placeholder=3, border=4, hover=5,
  // default/surface=6, body=7), just with a near-black shade 7 instead of
  // Mantine's default charcoal.
  dark: [
    '#EDEDEC',
    '#D6D6D4',
    '#A8A8A6',
    '#828280',
    '#4A4A48',
    '#333331',
    '#1C1C1A',
    '#0A0A0A',
    '#050505',
    '#000000',
  ],
  // Phosphor "radar screen" green accent, used as primaryColor in both
  // modes -- shade 8 for light mode (deep enough to stay readable on
  // white), shade 4 for dark mode (the bright phosphor green itself).
  // Same lightness ramp as pure hue-120 green, saturation pulled down to
  // ~80% so it reads as phosphor green rather than maximum-saturation neon.
  radar: [
    '#E9FDE9',
    '#BBF7BB',
    '#8DF28D',
    '#5FED5F',
    '#2BE82B',
    '#17CF17',
    '#13AE13',
    '#0F8A0F',
    '#0C690C',
    '#084508',
  ],
}
