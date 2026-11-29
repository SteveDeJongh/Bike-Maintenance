import type { Bike, BikeType, ComponentCategorySetting } from '../../../types/models'

type UsingBike = Pick<Bike, 'id' | 'name' | 'retired_on' | 'bike_type_id'>

// The bikes using a preset -- not retired ones: a retired bike won't be set
// up again, so its preset no longer matters.
export function bikesUsingType<B extends UsingBike>(bikes: B[], bikeTypeId: number): B[] {
  return bikes.filter((bike) => bike.bike_type_id === bikeTypeId && !bike.retired_on)
}

// The editor's "Used by" line: names one or two bikes (the editor links
// each), counts three or more, or says there are none.
export type UsedBy = { kind: 'none' } | { kind: 'named'; bikes: UsingBike[] } | { kind: 'count'; count: number }

export function usedBy(bikes: UsingBike[], bikeTypeId: number): UsedBy {
  const using = bikesUsingType(bikes, bikeTypeId)
  if (using.length === 0) return { kind: 'none' }
  if (using.length <= 2) return { kind: 'named', bikes: using }
  return { kind: 'count', count: using.length }
}

export function usedByText(used: UsedBy): string {
  if (used.kind === 'none') return 'No bikes use this type yet'
  if (used.kind === 'count') return `Used by ${used.count} bikes`
  return `Used by ${used.bikes.map((bike) => bike.name).join(' and ')}`
}

// The trackable categories the editor shows -- the app's category order
// (useAllCategories), minus anything turned off in Component categories (a
// missing settings row is trackable, as in BikeSetup).
export function trackableCategories(allCategories: string[], settings: Pick<ComponentCategorySetting, 'category' | 'trackable'>[]): string[] {
  return allCategories.filter((category) => settings.find((setting) => setting.category === category)?.trackable ?? true)
}

// How many of the trackable categories a preset pre-checks. Untracked
// leftovers in default_categories aren't counted, so the list's "7 parts"
// and the editor's "7 of 12" always agree.
export function checkedCount(stored: string[], trackable: string[]): number {
  return trackable.filter((category) => stored.includes(category)).length
}

export function preCheckLabel(checked: number, total: number): string {
  return `Pre-check on setup · ${checked} of ${total}`
}

// The list row's dimmed line: "7 parts · Libre CR/DL", "3 parts · 2 bikes",
// "9 parts · no bikes yet".
export function listSubline(parts: number, bikes: UsingBike[], bikeTypeId: number): string {
  const using = bikesUsingType(bikes, bikeTypeId)
  const partsText = `${parts} ${parts === 1 ? 'part' : 'parts'}`
  const bikesText = using.length === 0 ? 'no bikes yet' : using.length === 1 ? using[0].name : `${using.length} bikes`
  return `${partsText} · ${bikesText}`
}

// A preset's categories in the app's category order, unknown ones last.
export function orderedCategories(categories: string[], categoryOrder: string[]): string[] {
  const rank = (category: string) => {
    const index = categoryOrder.indexOf(category)
    return index === -1 ? Number.MAX_SAFE_INTEGER : index
  }
  return [...categories].sort((a, b) => rank(a) - rank(b))
}

// Alphabetical, case- and accent-insensitive, id as the tie-break so the
// order is stable.
export function sortBikeTypes<T extends Pick<BikeType, 'id' | 'name'>>(types: T[]): T[] {
  return [...types].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id - b.id)
}

// Which type is selected: ?type= when it names one; otherwise the first on
// desktop, and none on a phone (where no selection means the list screen).
export function selectBikeType<T extends Pick<BikeType, 'id'>>(sorted: T[], typeParam: string | null, phone: boolean): T | undefined {
  const fromParam = typeParam == null ? undefined : sorted.find((type) => String(type.id) === typeParam)
  if (fromParam) return fromParam
  return phone ? undefined : sorted[0]
}

// Building each PATCH's default_categories. Every helper starts from the
// stored array, which can hold categories the editor doesn't show (turned
// off in Component categories after the preset was made) -- those are
// always kept.
export function toggleCategory(stored: string[], category: string): string[] {
  return stored.includes(category) ? stored.filter((entry) => entry !== category) : [...stored, category]
}

export function checkAll(stored: string[], trackable: string[]): string[] {
  return [...stored, ...trackable.filter((category) => !stored.includes(category))]
}

export function clearAll(stored: string[], trackable: string[]): string[] {
  return stored.filter((category) => !trackable.includes(category))
}

export const NAME_REQUIRED = 'Enter a name'
export const NAME_TAKEN = "That name's already taken. Try another."

// Mirrors BikeType's validation (present, unique per user ignoring case),
// so an invalid name is never sent.
export function validateBikeTypeName(draft: string, bikeTypes: Pick<BikeType, 'id' | 'name'>[], selfId: number): string | null {
  const name = draft.trim()
  if (!name) return NAME_REQUIRED
  const lower = name.toLocaleLowerCase()
  if (bikeTypes.some((type) => type.id !== selfId && type.name.trim().toLocaleLowerCase() === lower)) return NAME_TAKEN
  return null
}

// What a blur or Enter does with the Name input's draft.
export type NameCommit = { kind: 'noop' } | { kind: 'invalid'; error: string } | { kind: 'save'; name: string }

export function resolveNameCommit(draft: string, savedName: string, bikeTypes: Pick<BikeType, 'id' | 'name'>[], selfId: number): NameCommit {
  const error = validateBikeTypeName(draft, bikeTypes, selfId)
  if (error) return { kind: 'invalid', error }
  const name = draft.trim()
  return name === savedName ? { kind: 'noop' } : { kind: 'save', name }
}

// The Name input's keys: Enter commits, Escape reverts to the saved name.
export function nameKeyAction(key: string): 'commit' | 'revert' | null {
  if (key === 'Enter') return 'commit'
  if (key === 'Escape') return 'revert'
  return null
}

export const NEW_BIKE_TYPE_NAME = 'New bike type'

// Add bike type creates the type at once, under a placeholder name no
// other type has (ignoring case): "New bike type", then "New bike type 2"...
export function uniqueNewName(bikeTypes: Pick<BikeType, 'name'>[]): string {
  const taken = new Set(bikeTypes.map((type) => type.name.trim().toLocaleLowerCase()))
  if (!taken.has(NEW_BIKE_TYPE_NAME.toLocaleLowerCase())) return NEW_BIKE_TYPE_NAME
  for (let n = 2; ; n++) {
    const name = `${NEW_BIKE_TYPE_NAME} ${n}`
    if (!taken.has(name.toLocaleLowerCase())) return name
  }
}

// After a delete: the next type in the list, or the previous one when the
// deleted type was last, or none when it was the only one.
export function selectionAfterDelete(sortedIds: number[], deletedId: number): number | undefined {
  const index = sortedIds.indexOf(deletedId)
  const remaining = sortedIds.filter((id) => id !== deletedId)
  if (remaining.length === 0) return undefined
  if (index === -1) return remaining[0]
  return remaining[Math.min(index, remaining.length - 1)]
}

// The delete confirmation. Deleting nullifies bikes.bike_type_id, so
// bikes using the type keep their parts and just lose the type.
export function deleteMessage(name: string, bikes: UsingBike[], bikeTypeId: number): string {
  const using = bikesUsingType(bikes, bikeTypeId)
  if (using.length === 0) return `Delete "${name}"?`
  if (using.length === 1) return `${using[0].name} uses this type. It keeps its parts and loses the type.`
  const who = using.length === 2 ? `${using[0].name} and ${using[1].name}` : `${using.length} bikes`
  return `${who} use this type. They keep their parts and lose the type.`
}
