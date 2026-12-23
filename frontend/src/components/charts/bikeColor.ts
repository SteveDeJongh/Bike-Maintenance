// Chart colours for bikes and ride splits (docs/frontend-ui.md, "Charts").
// Every value is a theme CSS variable, so it works wherever a colour goes:
// a Mantine chart series, a swatch's background, an SVG fill.
//
// A bike's colour is its place among the user's own bikes, ordered by id
// (retired ones included), so the same bike is the same colour on every
// chart, whatever else is in range or filtered out, and a new bike never
// changes an existing bike's colour. Ids alone wouldn't do: they're global
// across users, so one user's bikes collide (6, 14 and 30 all land on the
// same slot of 8). Only deleting a bike moves the colours after it. Use
// useBikeColor() in components; it reads the cached bike list.
//
// The palette's neighbours differ in lightness as well as hue (dark,
// light, dark, ...), so adjacent stacked segments stay apart for
// colour-blind viewers too, and every shade reads on both the white and
// the near-black background. It leaves out green, lime and teal (the
// radar accent and "ok") and grey (No bike / Other bikes).

const mantine = (name: string, shade: number) => `var(--mantine-color-${name}-${shade})`

export const BIKE_PALETTE: readonly string[] = [
  mantine('indigo', 7),
  mantine('orange', 4),
  mantine('grape', 7),
  mantine('cyan', 4),
  mantine('pink', 7),
  mantine('yellow', 4),
  mantine('violet', 8),
  mantine('blue', 3),
]

const slot = (n: number) => BIKE_PALETTE[((Math.trunc(n) % BIKE_PALETTE.length) + BIKE_PALETTE.length) % BIKE_PALETTE.length]

// `bikeIds`: every bike the user has (any order). Without it, or for a
// bike not in it, the colour falls back to the id alone.
export function bikeColor(bikeId: number, bikeIds?: readonly number[]): string {
  if (!bikeIds) return slot(bikeId)
  const rank = [...bikeIds].sort((a, b) => a - b).indexOf(bikeId)
  return slot(rank === -1 ? bikeId : rank)
}

// "No bike" and "Other bikes": grey, never a bike's colour.
export const NO_BIKE_COLOR = mantine('gray', 6)
export const OTHER_BIKES_COLOR = mantine('gray', 6)
// The primary accent: a chart with one series (the bike page's one bike).
export const PRIMARY_COLOR = 'var(--mantine-primary-color-filled)'
// The indoor/outdoor split: outdoor is the primary accent, indoor blue.
export const OUTDOOR_COLOR = PRIMARY_COLOR
export const INDOOR_COLOR = mantine('blue', 6)

export type BikeColorOf = (bikeId: number) => string
