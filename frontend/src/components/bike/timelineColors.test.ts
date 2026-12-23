import { describe, expect, it } from 'vitest'
import { DEFAULT_THEME } from '@mantine/core'
import { THEME_COLORS } from '../../themeColors'
import { ROTATING_PALETTE, rotatingColorIndexes } from './timelineColors'

// The real values behind the theme variables the palette names.
function hex(name: string, shade?: number): string {
  if (name === 'white') return DEFAULT_THEME.white
  if (name === 'black') return DEFAULT_THEME.black
  const scale = (THEME_COLORS as Record<string, readonly string[]>)[name] ?? DEFAULT_THEME.colors[name]
  return scale[shade!]
}

function luminance(color: string): number {
  // '#fff' and '#ffffff' alike.
  if (color.length === 4) color = `#${[...color.slice(1)].map((c) => c + c).join('')}`
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('timeline colours', () => {
  it('keeps every label at 4.5:1 or more on its bar', () => {
    for (const { bar, text } of ROTATING_PALETTE) {
      expect(contrast(hex(bar[0], bar[1]), hex(text)), `${bar.join('-')} / ${text}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps the grey bars (light and dark mode, ComponentTimelineCard.module.css) at 4.5:1 too', () => {
    expect(contrast(hex('gray', 3), hex('black'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(hex('dark', 4), hex('dark', 0))).toBeGreaterThanOrEqual(4.5)
  })

  it('alternates dark and light, so neighbours differ in lightness', () => {
    const lum = ROTATING_PALETTE.map(({ bar }) => luminance(hex(bar[0], bar[1])))
    for (let i = 1; i < lum.length; i += 1) {
      expect(Math.max(lum[i], lum[i - 1]) / Math.min(lum[i], lum[i - 1])).toBeGreaterThan(2.5)
    }
  })

  it('orders rotating components by their first installation on the bike', () => {
    const a = (component_id: number, started_at: string, category = 'chain') => ({ component_id, started_at, component: { category } })
    const indexes = rotatingColorIndexes(
      [a(9, '2026-05-01T00:00:00Z'), a(4, '2025-01-01T00:00:00Z'), a(9, '2024-01-01T00:00:00Z'), a(7, '2023-01-01T00:00:00Z', 'tire_front')],
      new Set(['chain']),
    )
    expect([...indexes]).toEqual([
      [9, 0],
      [4, 1],
    ])
  })
})
