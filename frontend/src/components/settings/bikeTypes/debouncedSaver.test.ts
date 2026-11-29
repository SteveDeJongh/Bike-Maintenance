import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDebouncedSaver } from './debouncedSaver'

describe('createDebouncedSaver', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  function deferred() {
    let resolve!: (value: unknown) => void
    let reject!: (error: unknown) => void
    const promise = new Promise((res, rej) => {
      resolve = res
      reject = rej
    })
    return { promise, resolve, reject }
  }

  it('sends one request with the last value for a burst of clicks', async () => {
    const send = vi.fn(() => Promise.resolve())
    const saver = createDebouncedSaver<string[]>({ delay: 500, send })
    saver.schedule(['chain'])
    await vi.advanceTimersByTimeAsync(200)
    saver.schedule(['chain', 'cassette'])
    await vi.advanceTimersByTimeAsync(200)
    saver.schedule(['cassette'])
    await vi.advanceTimersByTimeAsync(499)
    expect(send).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith(['cassette'])
  })

  it('sends one follow-up, with the latest value, for clicks during a request', async () => {
    const first = deferred()
    const send = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined)
    const saver = createDebouncedSaver<string>({ delay: 500, send })
    saver.schedule('a')
    await vi.advanceTimersByTimeAsync(500)
    saver.schedule('b')
    saver.schedule('c')
    await vi.advanceTimersByTimeAsync(500)
    expect(send).toHaveBeenCalledTimes(1)
    first.resolve(undefined)
    await vi.advanceTimersByTimeAsync(0)
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith('c')
  })

  it('reports the failed value so the caller can roll back', async () => {
    const onError = vi.fn()
    const onSuccess = vi.fn()
    const saver = createDebouncedSaver<string>({ delay: 500, send: () => Promise.reject(new Error('nope')), onError, onSuccess })
    saver.schedule('a')
    await vi.advanceTimersByTimeAsync(500)
    expect(onError).toHaveBeenCalledWith('a', expect.any(Error))
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('flush sends a pending value at once; cancel drops it', async () => {
    const send = vi.fn(() => Promise.resolve())
    const saver = createDebouncedSaver<string>({ delay: 500, send })
    saver.schedule('a')
    saver.flush()
    expect(send).toHaveBeenCalledWith('a')
    await vi.advanceTimersByTimeAsync(0)
    saver.schedule('b')
    saver.cancel()
    await vi.advanceTimersByTimeAsync(1000)
    expect(send).toHaveBeenCalledTimes(1)
    saver.flush()
    expect(send).toHaveBeenCalledTimes(1)
  })
})
