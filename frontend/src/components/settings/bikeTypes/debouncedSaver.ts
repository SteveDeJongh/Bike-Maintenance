// Saves the latest value after a pause, one request at a time: a burst of
// changes within `delay` sends one request carrying the last value, and a
// change landing while a request is in flight sends exactly one more once
// it settles. Plain timers (no React) so it's testable with fake timers.
export interface DebouncedSaver<T> {
  schedule(value: T): void
  // Sends a pending value now (e.g. when the editor unmounts).
  flush(): void
  // Drops a pending value without sending it.
  cancel(): void
}

export function createDebouncedSaver<T>({
  delay,
  send,
  onSuccess,
  onError,
}: {
  delay: number
  send: (value: T) => Promise<unknown>
  onSuccess?: (value: T, result: unknown) => void
  onError?: (value: T, error: unknown) => void
}): DebouncedSaver<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: { value: T } | undefined
  let inFlight = false

  function run() {
    timer = undefined
    if (inFlight || !pending) return
    const { value } = pending
    pending = undefined
    inFlight = true
    send(value).then(
      (result) => {
        inFlight = false
        onSuccess?.(value, result)
        if (pending && timer === undefined) run()
      },
      (error) => {
        inFlight = false
        onError?.(value, error)
        if (pending && timer === undefined) run()
      },
    )
  }

  return {
    schedule(value) {
      pending = { value }
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(run, delay)
    },
    flush() {
      if (timer !== undefined) clearTimeout(timer)
      run()
    },
    cancel() {
      if (timer !== undefined) clearTimeout(timer)
      timer = undefined
      pending = undefined
    },
  }
}
