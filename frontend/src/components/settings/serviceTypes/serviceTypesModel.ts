import { categoryLabel } from '../../../constants'
import { partitionServiceTypes } from '../../../utils/serviceTypePicker'
import type { ServiceType } from '../../../types/models'

function byName(a: ServiceType, b: ServiceType): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
}

// The Service types list, client-side: a category keeps the types tagged
// for it plus universal ones -- the pickers' own rule
// (partitionServiceTypes' visible set) -- and the search matches the name or
// any tag's label. Alphabetical either way.
export function filterServiceTypes(types: ServiceType[], { q, category }: { q: string; category: string | null }): ServiceType[] {
  const byCategory = category
    ? partitionServiceTypes(types, category, null).visible.map((row) => types.find((type) => type.id === row.type.id)!)
    : types
  const needle = q.trim().toLowerCase()
  const matching = needle
    ? byCategory.filter(
        (type) => type.name.toLowerCase().includes(needle) || type.categories.some((tag) => categoryLabel(tag).toLowerCase().includes(needle)),
      )
    : byCategory
  return [...matching].sort(byName)
}

// The Used by cell: "28 logged" over "resets 1 requirement", or "Not used yet".
export function usedByLines(type: Pick<ServiceType, 'event_count' | 'requirement_count'>): { primary: string; secondary: string | null } | null {
  if (type.event_count === 0 && type.requirement_count === 0) return null
  const resets = type.requirement_count > 0 ? `resets ${type.requirement_count} ${type.requirement_count === 1 ? 'requirement' : 'requirements'}` : null
  if (type.event_count === 0) return { primary: resets!, secondary: null }
  return { primary: `${type.event_count.toLocaleString()} logged`, secondary: resets }
}

export function typeCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'type' : 'types'}`
}
