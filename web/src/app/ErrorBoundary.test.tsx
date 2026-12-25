import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'

function Exploding({ boom }: { boom: boolean }) {
  if (boom) throw new Error('render failure')
  return <div>Healthy view</div>
}

describe('ErrorBoundary', () => {
  it('renders localized fallback on render error and recovers on retry or resetKey change', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const user = userEvent.setup()

    const { rerender } = render(
      <I18nProvider>
        <ErrorBoundary resetKey="/a">
          <Exploding boom />
        </ErrorBoundary>
      </I18nProvider>,
    )

    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getByText('Something went wrong')).toBeTruthy()

    // Route change via resetKey clears the error state automatically.
    rerender(
      <I18nProvider>
        <ErrorBoundary resetKey="/b">
          <Exploding boom={false} />
        </ErrorBoundary>
      </I18nProvider>,
    )
    expect(screen.getByText('Healthy view')).toBeTruthy()

    // Trigger error again, then recover via Try again button.
    let shouldFail = true
    function ToggleBoom() {
      if (shouldFail) throw new Error('transient')
      return <div>Recovered view</div>
    }
    rerender(
      <I18nProvider>
        <ErrorBoundary resetKey="/c">
          <ToggleBoom />
        </ErrorBoundary>
      </I18nProvider>,
    )
    expect(screen.getByText('Something went wrong')).toBeTruthy()

    shouldFail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('Recovered view')).toBeTruthy()

    spy.mockRestore()
  })
})
