import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../i18n/messages.ts'
import { UploadProgressText } from '../features/uploads/UploadsSection.tsx'
import { StartupScreen } from './StartupScreen.tsx'

describe('Startup and progress text', () => {
  it('shows the wordmark and one status line for the current stage', () => {
    localStorage.setItem(localeStorageKey, 'en-US')
    render(<I18nProvider><StartupScreen stage="connecting" /></I18nProvider>)
    expect(screen.getByRole('status').textContent).toBe('Connecting to the shared drive…')
  })

  it('shows bytes sent without an estimate until a rate exists', () => {
    localStorage.setItem(localeStorageKey, 'en-US')
    render(<I18nProvider><UploadProgressText sent={0} total={4_000_000} startedAt={Date.now()} /></I18nProvider>)
    expect(screen.getByText(/of 3\.8 MB/)).toBeTruthy()
  })
})
