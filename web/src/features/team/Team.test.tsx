import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey, type Locale } from '../../i18n/messages.ts'
import { installFakeApi, type FakeTeam } from '../../test/fakeApi.ts'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function renderAt(path: string, team: Partial<FakeTeam>, locale: Locale = 'zh-CN') {
  localStorage.setItem(localeStorageKey, locale)
  const api = installFakeApi({ signedInAs: 'ada', team })
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

const request = {
  key: 'dev2_acc2',
  deviceId: 'dev2',
  localAccountId: 'acc2',
  windowsSid: 'S-1-5-21-2',
  windowsUser: 'eve',
  deviceName: 'PC-EVE',
  displayName: 'Eve',
  requestedAt: '2026-11-26T08:00:00Z',
}

describe('Joining the team', () => {
  it('lets the first person create the team after confirming', async () => {
    renderAt('/experiments', { state: 'noTeam' })
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { name: '尚未建立团队' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: '创建团队并成为管理员' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: '创建团队' }))

    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
  })

  it('sends a request from an unrequested computer and then waits', async () => {
    const api = renderAt('/experiments', { state: 'unrequested' })
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { name: '加入团队' })).toBeTruthy()
    const name = screen.getByRole('textbox', { name: '申请姓名' })
    expect(name).toHaveProperty('value', 'Ada')
    await user.clear(name)
    await user.type(name, 'Ada Chen')
    await user.click(screen.getByRole('button', { name: '提交申请' }))
    expect(api.calls.find((call) => call.url === '/api/team/join')?.body).toEqual({ displayName: 'Ada Chen' })

    expect(await screen.findByRole('heading', { name: '等待批准' })).toBeTruthy()
  })

  it('shows the application details, a sign-out button and the auto-open line while waiting', async () => {
    renderAt('/experiments', { state: 'pending' })

    expect(await screen.findByText('PC-ADA')).toBeTruthy()
    expect(screen.getByText('等待管理员处理')).toBeTruthy()
    expect(screen.getByText(/批准后工作区会自动打开/)).toBeTruthy()
    expect(within(document.querySelector('.setup-actions') as HTMLElement).getByRole('button', { name: '退出登录' })).toBeTruthy()
  })

  it('moves on to the ledger when a waiting computer is approved and re-checked', async () => {
    const api = renderAt('/experiments', { state: 'pending' })
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { name: '等待批准' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: '试验台账' })).toBeNull()
    api.team.state = 'approved'
    await user.click(screen.getByRole('button', { name: '重新检查' }))

    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
  })

  it('explains a declined request and offers a new one', async () => {
    renderAt('/experiments', { state: 'rejected' })

    expect(await screen.findByRole('heading', { name: '申请被拒绝' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '重新申请' })).toBeTruthy()
  })

  it('tells a revoked computer that its saved entries stay local', async () => {
    renderAt('/experiments', { state: 'revoked' })

    expect(await screen.findByRole('heading', { name: '访问已被撤销' })).toBeTruthy()
    expect(screen.getByText(/这台电脑上已保存的条目会保留/)).toBeTruthy()
  })

  it('shows the join page in English', async () => {
    renderAt('/experiments', { state: 'unrequested' }, 'en-US')

    expect(await screen.findByRole('heading', { name: 'Join the team' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Send request' })).toBeTruthy()
  })
})

describe('Team administration', () => {
  it('shows the Team entry to administrators only', async () => {
    renderAt('/experiments', { state: 'approved', role: 'member' })

    await screen.findByRole('heading', { name: 'byd01' })
    expect(screen.queryByRole('link', { name: '团队' })).toBeNull()
  })

  it('keeps regular members out of the team page', async () => {
    renderAt('/team', { state: 'approved', role: 'member' })

    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
  })

  it('keeps an offline administrator out of the team management page', async () => {
    const api = renderAt('/team', { state: 'approved', role: 'admin', offline: true })

    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
    expect(api.calls.some((call) => call.url === '/api/team/requests')).toBe(false)
  })

  it('approves a request, choosing whether to add a new member', async () => {
    const api = renderAt('/team', { state: 'approved', role: 'admin', requests: [request] })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('radio', { name: /加入申请/ }))
    expect(await screen.findByText(/PC-EVE/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /批\s?准/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getAllByText('批准 Eve').length).toBeGreaterThan(0)
    expect(within(dialog).getByRole('button', { name: /批\s?准/ })).toHaveProperty('disabled', true)
    await user.click(within(dialog).getByRole('radio', { name: '新建成员' }))
    await user.click(within(dialog).getByRole('button', { name: /批\s?准/ }))

    expect(await screen.findByText('没有待处理的申请')).toBeTruthy()
    expect(api.calls.some((c) => c.url === '/api/team/requests/dev2_acc2/approve' && c.csrf === 'tok')).toBe(true)
  })

  it('declines a request only after confirmation', async () => {
    const api = renderAt('/team', { state: 'approved', role: 'admin', requests: [request] })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('radio', { name: /加入申请/ }))
    await screen.findByText(/PC-EVE/)
    await user.click(screen.getByRole('button', { name: /拒\s?绝/ }))
    const dialog = await screen.findByRole('dialog')
    expect(api.calls.some((c) => c.url.endsWith('/reject'))).toBe(false)
    await user.click(within(dialog).getByRole('button', { name: /拒\s?绝/ }))

    expect(await screen.findByText('没有待处理的申请')).toBeTruthy()
  })

  it('lists members with their computers and asks before revoking', async () => {
    renderAt('/team', { state: 'approved', role: 'admin' })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Ada' }))
    expect(screen.getByText('PC-ADA').closest('[hidden]')).toBeNull()
    await user.click(screen.getByRole('button', { name: /撤\s?销/ }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getAllByText('撤销 PC-ADA 的访问权限？').length).toBeGreaterThan(0)
  })
})
