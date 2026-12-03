import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { localeStorageKey, type Locale } from '../i18n/messages.ts'
import { installFakeApi } from '../test/fakeApi.ts'
import { App } from './App.tsx'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function renderAt(path: string, options: { signedInAs?: string; locale?: Locale } = {}) {
  localStorage.setItem(localeStorageKey, options.locale ?? 'zh-CN')
  const api = installFakeApi({ signedInAs: 'signedInAs' in options ? options.signedInAs : 'ada' })
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

describe('App shell (signed in)', () => {
  it('opens the overview by default, marks the current navigation item, and reaches the ledger from it', async () => {
    renderAt('/')

    expect(await screen.findByRole('heading', { name: '概览' })).toBeTruthy()
    expect(screen.getByRole('link', { name: '概览' }).getAttribute('aria-current')).toBe('page')
    expect(await screen.findByText('本机服务已就绪 · v9.9.9')).toBeTruthy()
    expect(screen.getByText('Ada')).toBeTruthy()
    await userEvent.setup().click(screen.getByRole('link', { name: '试验台账' }))
    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
  })

  it('navigates to the resource library and moves focus to its heading', async () => {
    renderAt('/experiments')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('link', { name: '项目资源库' }))

    const heading = await screen.findByRole('heading', { name: 'byd01' })
    expect(document.activeElement).toBe(heading)
  })

  it('hides and shows the sidebar from the app bar button', async () => {
    renderAt('/experiments')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '隐藏侧栏' }))

    const toggle = screen.getByRole('button', { name: '显示侧栏' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('.workspace')?.classList.contains('nav-collapsed')).toBe(true)
  })

  it('shows a not-found page for unknown paths', async () => {
    renderAt('/nope')

    expect(await screen.findByRole('heading', { name: '页面不存在' })).toBeTruthy()
  })

  it('switches the whole shell to English without reloading and saves the account preference', async () => {
    const api = renderAt('/experiments')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '切换语言：English' }))

    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Project Resources' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hide sidebar' })).toBeTruthy()
    expect(document.documentElement.lang).toBe('en-US')
    await waitFor(() => expect(api.accounts[0]?.preferredLocale).toBe('en-US'))
  })

  it('signs out and returns to the sign-in page', async () => {
    renderAt('/experiments')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '退出登录' }))

    expect(await screen.findByRole('heading', { name: '登录' })).toBeTruthy()
  })
})
