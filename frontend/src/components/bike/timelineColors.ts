// The component timeline's bar colours (docs/frontend-ui.md, "Bike page").
// A rotating category's components (ComponentCategorySetting#rotates: two
// waxed chains swapped back and forth) each get their own colour, so S1 ->
// S2 -> S1 reads at a glance; every other bar is grey (the card's CSS
// module, since grey differs between light and dark mode).
//
// The palette starts with primary shades and alternates dark and light, so
// neighbours differ in lightness, not only hue. Each shade is a fixed value
// in both colour schemes, and each comes with the text colour that keeps
// its label at 4.5:1 or more (timelineColors.test.ts checks the real
// values). Theme variables only.

export interface TimelineSwatch {
  // [colour name, shade] or 'white' / 'black', as in the theme.
  bar: readonly [string, number]
  text: 'white' | 'black'
}

export const ROTATING_PALETTE: readonly TimelineSwatch[] = [
  { bar: ['radar', 8], text: 'white' },
  { bar: ['radar', 3], text: 'black' },
  { bar: ['indigo', 8], text: 'white' },
  { bar: ['cyan', 3], text: 'black' },
  { bar: ['grape', 8], text: 'white' },
  { bar: ['yellow', 3], text: 'black' },
]

export function swatchVars(index: number): { background: string; color: string } {
  const { bar, text } = ROTATING_PALETTE[index % ROTATING_PALETTE.length]
  return { background: `var(--mantine-color-${bar[0]}-${bar[1]})`, color: `var(--mantine-color-${text})` }
}

// Each rotating component's palette slot, by its first installation on
// this bike (ties by id), over every installation, not just the range
// shown, so a component keeps its colour when the range changes.
export function rotatingColorIndexes(
  assignments: readonly { component_id: number; started_at: string; component: { category: string } }[],
  rotatingCategories: ReadonlySet<string>,
): Map<number, number> {
  const firstStart = new Map<number, number>()
  for (const assignment of assignments) {
    if (!rotatingCategories.has(assignment.component.category)) continue
    const start = Date.parse(assignment.started_at)
    const known = firstStart.get(assignment.component_id)
    if (known === undefined || start < known) firstStart.set(assignment.component_id, start)
  }
  const ordered = [...firstStart].sort(([idA, a], [idB, b]) => a - b || idA - idB)
  return new Map(ordered.map(([componentId], index) => [componentId, index]))
}
