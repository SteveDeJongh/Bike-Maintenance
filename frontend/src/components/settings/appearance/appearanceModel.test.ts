import { describe, expect, it, vi } from 'vitest'
import { THEME_OPTIONS, chooseTheme, previewPalette } from './appearanceModel'

describe('the theme choice', () => {
  it('offers System, Light and Dark, System first', () => {
    expect(THEME_OPTIONS).toEqual([
      { value: 'auto', label: 'System' },
      { value: 'light', label: 'Light' },
      { value: 'dark', label: 'Dark' },
    ])
  })

  it('applies the picked scheme straight away, System included, and ignores anything else', () => {
    const setColorScheme = vi.fn()
    chooseTheme('auto', setColorScheme)
    chooseTheme('light', setColorScheme)
    chooseTheme('dark', setColorScheme)
    chooseTheme('sepia', setColorScheme)
    expect(setColorScheme.mock.calls).toEqual([['auto'], ['light'], ['dark']])
  })
})

describe('the previews', () => {
  const shades = (prefix: string) => Array.from({ length: 10 }, (_, index) => `${prefix}${index}`)
  const theme = {
    white: 'white',
    colors: { dark: shades('dark'), gray: shades('gray'), radar: shades('radar') },
    primaryColor: 'radar',
    primaryShade: { light: 8, dark: 4 },
  }

  it("draw each scheme from the theme's own colours, with that scheme's primary shade", () => {
    expect(previewPalette(theme, 'light')).toMatchObject({ body: 'white', panel: 'gray0', border: 'gray3', primary: 'radar8' })
    expect(previewPalette(theme, 'dark')).toMatchObject({ body: 'dark7', panel: 'dark6', border: 'dark4', primary: 'radar4' })
    expect(previewPalette({ ...theme, primaryShade: 6 }, 'dark').primary).toBe('radar6')
  })
})
