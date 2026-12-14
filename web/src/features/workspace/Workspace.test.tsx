import { cleanup, render, screen, within } from '@testing-library/react'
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

function renderAt(path: string, options: { sharedPath?: string | null; locale?: Locale; sync?: { pending?: number; conflict?: number } } = {}) {
  localStorage.setItem(localeStorageKey, options.locale ?? 'zh-CN')
  const api = installFakeApi({
    signedInAs: 'ada',
    ...('sharedPath' in options ? { sharedPath: options.sharedPath } : {}),
    ...(options.sync ? { sync: options.sync } : {}),
  })
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

describe('Shared folder setup', () => {
  it('sends a user without a shared folder to setup, then to the ledger once connected', async () => {
    const api = renderAt('/experiments', { sharedPath: null })
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { name: '连接团队共享文件夹' })).toBeTruthy()
    await user.type(screen.getByLabelText('共享文件夹'), '\\\\server\\share\\TDM')
    await user.click(screen.getByRole('button', { name: '连接' }))

    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
    expect(api.workspace.sharedPath).toBe('\\\\server\\share\\TDM')
  })

  it('keeps the typed path and explains an unreachable folder next to the field', async () => {
    renderAt('/setup', { sharedPath: null })
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: '连接团队共享文件夹' })
    await user.type(screen.getByLabelText('共享文件夹'), 'Z:\\missing')
    await user.click(screen.getByRole('button', { name: '连接' }))

    expect(await screen.findByText('无法连接共享盘。这台电脑已保存的内容会在连接恢复后同步。')).toBeTruthy()
    const path = screen.getByLabelText('共享文件夹') as HTMLInputElement
    expect(path.value).toBe('Z:\\missing')
    expect(path.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(path)
    expect(screen.getByRole('heading', { name: '连接团队共享文件夹' })).toBeTruthy()
  })

  it('explains an invalid path and asks for a missing one without calling the service', async () => {
    const api = renderAt('/setup', { sharedPath: null })
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: '连接团队共享文件夹' })
    await user.click(screen.getByRole('button', { name: '连接' }))
    expect(screen.getByText('请输入共享文件夹路径')).toBeTruthy()
    expect(api.calls.some((c) => c.method === 'PUT' && c.url === '/api/workspace')).toBe(false)

    await user.type(screen.getByLabelText('共享文件夹'), 'bad')
    await user.click(screen.getByRole('button', { name: '连接' }))
    expect(await screen.findByText('请输入完整的 Windows 路径，且各级目录名有效。')).toBeTruthy()
  })
})

async function openShared(user: ReturnType<typeof userEvent.setup>, english = false) {
  await user.click(await screen.findByRole('button', { name: english ? 'Account menu' : '账户菜单' }))
  await user.click(await screen.findByRole('menuitem', { name: english ? 'Shared drive' : '共享盘' }))
}

describe('Shared drive status', () => {
  it('shows the state in the app bar and re-checks on demand', async () => {
    const api = renderAt('/experiments')
    const user = userEvent.setup()

    await openShared(user)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Z:\\TDM')).toBeTruthy()

    api.setCheckResult('down')
    await user.click(within(dialog).getByRole('button', { name: /立即检查/ }))

    expect(await within(dialog).findAllByText('未连接')).toBeTruthy()
    expect(screen.getByText('共享盘不可用，显示的数据可能不是最新。')).toBeTruthy()
  })

  it('changes the shared folder from the status dialog', async () => {
    renderAt('/experiments')
    const user = userEvent.setup()

    await openShared(user)
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /更改目录/ }))

    expect(await screen.findByRole('heading', { name: '更改共享文件夹' })).toBeTruthy()
    expect((screen.getByLabelText('共享文件夹') as HTMLInputElement).value).toBe('Z:\\TDM')
  })

  it('is fully translated in English', async () => {
    renderAt('/experiments', { locale: 'en-US' })

    await openShared(userEvent.setup(), true)
    expect(await within(await screen.findByRole('dialog')).findByText('Connected')).toBeTruthy()
  })

  it('shows how many saved changes are waiting and syncs them on demand', async () => {
    renderAt('/experiments', { sync: { pending: 2, conflict: 1 } })
    const user = userEvent.setup()

    await openShared(user)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('1 条已保存的改动在处理前无法发布')).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: /立即检查/ }))

    expect(await within(dialog).findByText('已连接')).toBeTruthy()
  })
})
