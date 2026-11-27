import type { Bike } from '../../../types/models'

// The bikes (not retired: a retired bike won't be set up again) using a
// preset, read as "Used by Juan Solo", "Used by Juan Solo and Libre",
// "Used by 3 bikes", or "No bikes yet".
export function bikeTypeUsedBy(bikes: Pick<Bike, 'name' | 'retired_on' | 'bike_type_id'>[], bikeTypeId: number): string {
  const using = bikes.filter((bike) => bike.bike_type_id === bikeTypeId && !bike.retired_on)
  if (using.length === 0) return 'No bikes yet'
  if (using.length === 1) return `Used by ${using[0].name}`
  if (using.length === 2) return `Used by ${using[0].name} and ${using[1].name}`
  return `Used by ${using.length} bikes`
}

// A preset's categories in the app's category order (useAllCategories).
export function orderedCategories(categories: string[], categoryOrder: string[]): string[] {
  const rank = (category: string) => {
    const index = categoryOrder.indexOf(category)
    return index === -1 ? Number.MAX_SAFE_INTEGER : index
  }
  return [...categories].sort((a, b) => rank(a) - rank(b))
}

export function preChecksLabel(count: number): string {
  return `Pre-checks ${count} ${count === 1 ? 'category' : 'categories'}`
}
