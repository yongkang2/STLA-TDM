import { afterEach, expect, test, vi } from 'vitest'
import { keepIfEqual, startPolling } from './polling.ts'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function setHidden(hidden: boolean) {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
}

test('polling pauses while the page is hidden and refreshes once when it returns', () => {
  vi.useFakeTimers()
  const refresh = vi.fn()
  const stop = startPolling(refresh, 1000)
  vi.advanceTimersByTime(1000)
  expect(refresh).toHaveBeenCalledTimes(1)

  setHidden(true)
  vi.advanceTimersByTime(5000)
  expect(refresh).toHaveBeenCalledTimes(1)

  setHidden(false)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(refresh).toHaveBeenCalledTimes(2)

  stop()
  vi.advanceTimersByTime(5000)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(refresh).toHaveBeenCalledTimes(2)
})

test('identical data keeps the previous reference', () => {
  const previous = { items: [{ id: 'a' }] }
  expect(keepIfEqual(previous, { items: [{ id: 'a' }] })).toBe(previous)
  const next = { items: [{ id: 'b' }] }
  expect(keepIfEqual(previous, next)).toBe(next)
})
