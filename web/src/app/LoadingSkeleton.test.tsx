import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { LoadingSkeleton, skeletonDelayMs } from './LoadingSkeleton.tsx'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('LoadingSkeleton', () => {
  it('shows nothing for 300 ms, then three bars (VD-062)', () => {
    vi.useFakeTimers()
    render(<I18nProvider><LoadingSkeleton /></I18nProvider>)
    const region = screen.getByRole('status')
    expect(skeletonDelayMs).toBe(300)
    act(() => { vi.advanceTimersByTime(299) })
    expect(region.querySelectorAll('.skeleton-bars > span')).toHaveLength(0)
    act(() => { vi.advanceTimersByTime(1) })
    expect(region.querySelectorAll('.skeleton-bars > span')).toHaveLength(3)
  })
})
