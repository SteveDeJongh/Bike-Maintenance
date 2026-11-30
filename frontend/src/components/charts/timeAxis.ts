// A time x-axis's ticks for any chart (docs/frontend-ui.md, "Charts"):
// calendar-aligned (midnights, month starts, year starts), as many as fit
// the plot's width without labels overlapping, and a label format to match
// the step.

const DAY_MS = 86_400_000

type Step = { unit: 'day' | 'month' | 'year'; count: number; approxMs: number }

const STEPS: Step[] = [
  { unit: 'day', count: 1, approxMs: DAY_MS },
  { unit: 'day', count: 2, approxMs: 2 * DAY_MS },
  { unit: 'day', count: 7, approxMs: 7 * DAY_MS },
  { unit: 'day', count: 14, approxMs: 14 * DAY_MS },
  { unit: 'month', count: 1, approxMs: 30.4 * DAY_MS },
  { unit: 'month', count: 2, approxMs: 61 * DAY_MS },
  { unit: 'month', count: 3, approxMs: 91 * DAY_MS },
  { unit: 'month', count: 6, approxMs: 182 * DAY_MS },
  { unit: 'year', count: 1, approxMs: 365 * DAY_MS },
  { unit: 'year', count: 2, approxMs: 730 * DAY_MS },
  { unit: 'year', count: 5, approxMs: 1826 * DAY_MS },
]

// About this much room per label, in px.
export const MIN_TICK_SPACING = 72

export function timeTicks(from: number, to: number, width: number, minSpacing = MIN_TICK_SPACING) {
  const maxTicks = Math.max(2, Math.floor(width / minSpacing))
  const span = Math.max(to - from, 1)
  const step = STEPS.find((s) => span / s.approxMs <= maxTicks) ?? STEPS[STEPS.length - 1]

  const ticks: number[] = []
  const start = new Date(from)
  let cursor: Date
  if (step.unit === 'day') {
    cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate())
    if (cursor.getTime() < from) cursor.setDate(cursor.getDate() + 1)
  } else if (step.unit === 'month') {
    cursor = new Date(start.getFullYear(), start.getMonth(), 1)
    if (cursor.getTime() < from) cursor.setMonth(cursor.getMonth() + 1)
    while (cursor.getMonth() % step.count !== 0) cursor.setMonth(cursor.getMonth() + 1)
  } else {
    cursor = new Date(start.getFullYear(), 0, 1)
    if (cursor.getTime() < from) cursor.setFullYear(cursor.getFullYear() + 1)
    while (cursor.getFullYear() % step.count !== 0) cursor.setFullYear(cursor.getFullYear() + 1)
  }

  while (cursor.getTime() <= to) {
    ticks.push(cursor.getTime())
    if (step.unit === 'day') cursor.setDate(cursor.getDate() + step.count)
    else if (step.unit === 'month') cursor.setMonth(cursor.getMonth() + step.count)
    else cursor.setFullYear(cursor.getFullYear() + step.count)
  }

  return { ticks, format: tickFormatter(step, ticks) }
}

// "Mar 5" for day steps; "Mar" for month steps, with the year on January
// and the first tick ("Jan 2026", "Oct 2025"); "2026" for year steps.
function tickFormatter(step: Step, ticks: number[]) {
  return (ms: number) => {
    const date = new Date(ms)
    if (step.unit === 'year') return String(date.getFullYear())
    if (step.unit === 'day') return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    const withYear = date.getMonth() === 0 || ms === ticks[0]
    return date.toLocaleDateString(undefined, withYear ? { month: 'short', year: 'numeric' } : { month: 'short' })
  }
}
