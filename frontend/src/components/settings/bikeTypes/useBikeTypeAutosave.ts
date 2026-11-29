import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useUpdateBikeType } from '../../../api/mutations'
import { createDebouncedSaver, type DebouncedSaver } from './debouncedSaver'
import type { BikeType } from '../../../types/models'

export const CATEGORY_SAVE_DELAY_MS = 500

export type SaveStatus = 'saved' | 'saving' | 'error'

type Failed = { kind: 'categories'; value: string[] } | { kind: 'name'; value: string }

// Save-as-you-go for one bike type (the editor is keyed by its id).
// Categories are optimistic: `categories` updates at once, a burst of
// changes goes out as one PATCH of the full array after a pause, and a
// failure rolls back to the last saved array. The name saves when the
// editor commits it. One status covers both.
export function useBikeTypeAutosave(bikeType: BikeType) {
  const queryClient = useQueryClient()
  const update = useUpdateBikeType(bikeType.id)
  const [categories, setCategories] = useState(bikeType.default_categories)
  const [inFlight, setInFlight] = useState(0)
  const [failed, setFailed] = useState<Failed | null>(null)
  const lastSaved = useRef(bikeType.default_categories)

  // The server's copy goes straight into the list cache (re-sorting a
  // renamed type at once); the mutation's own invalidation follows.
  function storeSaved(saved: BikeType) {
    queryClient.setQueryData<BikeType[]>(['bike_types'], (types) => types?.map((type) => (type.id === saved.id ? saved : type)))
  }

  async function send(values: Partial<Pick<BikeType, 'name' | 'default_categories'>>): Promise<BikeType> {
    setInFlight((count) => count + 1)
    try {
      const saved = await update.mutateAsync(values)
      storeSaved(saved)
      return saved
    } finally {
      setInFlight((count) => count - 1)
    }
  }

  // The saver lives for the editor's lifetime; it reaches this render's
  // mutation through a ref kept current (state setters are stable).
  const sendRef = useRef(send)
  useEffect(() => {
    sendRef.current = send
  })
  const saverRef = useRef<DebouncedSaver<string[]> | null>(null)

  useEffect(() => {
    const saver = createDebouncedSaver<string[]>({
      delay: CATEGORY_SAVE_DELAY_MS,
      send: (value) => sendRef.current({ default_categories: value }),
      onSuccess: (value) => {
        lastSaved.current = value
        setFailed((current) => (current?.kind === 'categories' ? null : current))
      },
      onError: (value) => {
        saver.cancel()
        setCategories(lastSaved.current)
        setFailed({ kind: 'categories', value })
      },
    })
    saverRef.current = saver
    // Switching type or leaving the page sends a change still waiting out
    // the pause rather than dropping it.
    return () => saver.flush()
  }, [])

  function changeCategories(next: string[]) {
    setCategories(next)
    setFailed((current) => (current?.kind === 'categories' ? null : current))
    saverRef.current?.schedule(next)
  }

  // Resolves with the saved type, or rejects (with the error shown in the
  // status) so the caller can surface a field error.
  async function saveName(name: string): Promise<BikeType> {
    setFailed((current) => (current?.kind === 'name' ? null : current))
    try {
      return await send({ name })
    } catch (error) {
      setFailed({ kind: 'name', value: name })
      throw error
    }
  }

  function retry() {
    if (!failed) return
    if (failed.kind === 'categories') {
      changeCategories(failed.value)
      saverRef.current?.flush()
    } else {
      saveName(failed.value).catch(() => {})
    }
  }

  // Before a delete: a pending change would only PATCH a deleted type.
  function discardPending() {
    saverRef.current?.cancel()
  }

  const status: SaveStatus = inFlight > 0 ? 'saving' : failed ? 'error' : 'saved'
  return { categories, changeCategories, saveName, status, retry, discardPending }
}
