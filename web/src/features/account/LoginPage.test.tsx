import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey, type Locale } from '../../i18n/messages.ts'
import { installFakeApi } from '../../test/fakeApi.ts'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function renderAt(path: string, locale: Locale = 'zh-CN') {
  localStorage.setItem(localeStorageKey, locale)
  const api = installFakeApi()
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

describe('Sign-in and registration', () => {
  it('sends an anonymous visitor to sign-in and returns to the requested page afterwards', async () => {
    renderAt('/resources')
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { name: '登录' })).toBeTruthy()
    await user.type(screen.getByLabelText('账号'), 'ada')
    await user.type(screen.getByLabelText('密码'), 'correct horse')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
  })

  it('sends the antiforgery token with sign-in and the remember choice', async () => {
    const api = renderAt('/login')
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: '登录' })
    await user.type(screen.getByLabelText('账号'), 'ada')
    await user.type(screen.getByLabelText('密码'), 'correct horse')
    await user.click(screen.getByLabelText('记住登录'))
    await user.click(screen.getByRole('button', { name: '登录' }))
    await screen.findByRole('heading', { name: '概览' })

    const login = api.calls.find((c) => c.url === '/api/session/login')
    expect(login?.csrf).toBe('tok')
    expect(login?.body).toMatchObject({ username: 'ada', remember: true })
  })

  it('shows a localized message for a wrong password and keeps the username', async () => {
    renderAt('/login')
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: '登录' })
    await user.type(screen.getByLabelText('账号'), 'ada')
    await user.type(screen.getByLabelText('密码'), 'wrong password')
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect((await screen.findByRole('alert')).textContent).toBe('账号或密码不正确。')
    expect((screen.getByLabelText('账号') as HTMLInputElement).value).toBe('ada')
  })

  it('asks for missing fields without calling the service', async () => {
    const api = renderAt('/login')
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: '登录' })
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(screen.getByText('请输入账号')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText('账号'))
    expect(api.calls.some((c) => c.url === '/api/session/login')).toBe(false)
  })

  it('registers, then returns to sign-in with the username filled in', async () => {
    renderAt('/login')
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: '登录' })
    await user.click(screen.getByRole('button', { name: '注册' }))
    expect(screen.getByRole('heading', { name: '注册' })).toBeTruthy()
    await user.type(screen.getByLabelText('账号'), 'grace')
    await user.type(screen.getByLabelText('姓名'), 'Grace')
    await user.type(screen.getByLabelText('密码'), 'long enough pw')
    await user.click(screen.getByRole('button', { name: '注册' }))

    expect(await screen.findByText('账号已创建，请登录。')).toBeTruthy()
    expect(screen.getByRole('heading', { name: '登录' })).toBeTruthy()
    expect((screen.getByLabelText('账号') as HTMLInputElement).value).toBe('grace')
  })

  it('rejects a short password and a taken username next to the field', async () => {
    renderAt('/login')
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: '登录' })
    await user.click(screen.getByRole('button', { name: '注册' }))
    await user.type(screen.getByLabelText('账号'), 'ada')
    await user.type(screen.getByLabelText('姓名'), 'Ada')
    await user.type(screen.getByLabelText('密码'), 'short')
    await user.click(screen.getByRole('button', { name: '注册' }))
    expect(screen.getByText('密码至少 8 位。')).toBeTruthy()

    await user.type(screen.getByLabelText('密码'), ' long enough')
    await user.click(screen.getByRole('button', { name: '注册' }))
    expect(await screen.findByText('该账号已被注册。')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText('账号'))
  })

  it('switches language on the card and keeps what was typed', async () => {
    renderAt('/login')
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: '登录' })
    await user.click(screen.getByRole('button', { name: '注册' }))
    await user.type(screen.getByLabelText('账号'), 'grace')
    await user.type(screen.getByLabelText('姓名'), 'Grace')
    const password = screen.getByLabelText('密码')
    await user.type(password, 'long enough pw')
    await user.tab()
    const reveal = screen.getByRole('button', { name: '显示密码' })
    expect(document.activeElement).toBe(reveal)
    await user.keyboard('[Space]')
    expect(password.getAttribute('type')).toBe('text')

    await user.click(screen.getByRole('button', { name: '切换语言：English' }))

    expect(await screen.findByRole('heading', { name: 'Register' })).toBeTruthy()
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('grace')
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Grace')
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('long enough pw')
    expect(password.getAttribute('type')).toBe('text')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByLabelText('Password').getAttribute('type')).toBe('password')
  })
})


describe('Canonical default entry', () => {
  it.each([['en-US', 'Username', 'Password', 'Sign in', 'Overview'], ['zh-CN', '账号', '密码', '登录', '概览']] as const)(
    'opens Overview from direct sign-in in %s', async (locale, username, password, submit, overview) => {
      renderAt('/login', locale)
      const user = userEvent.setup()
      await user.type(await screen.findByLabelText(username), 'ada')
      await user.type(screen.getByLabelText(password), 'correct horse')
      await user.click(screen.getByRole('button', { name: submit }))
      expect(await screen.findByRole('heading', { level: 1, name: overview })).toBeTruthy()
    })
})
