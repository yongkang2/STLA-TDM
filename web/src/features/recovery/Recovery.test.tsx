import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../i18n/messages.ts'
import { RecoveryGate } from './RecoveryGate.tsx'

const info = {
  code: 'data-dir-missing',
  message: 'The bound data directory is gone.',
  profileDir: 'C:\\Users\\ada\\AppData\\Local\\STLA-TDM',
  boundDataDir: 'C:\\Users\\ada\\AppData\\Local\\STLA-TDM\\data',
  requestedDataDir: null,
  windowsSid: 'S-1-5-21-1',
  latestSchema: 10,
  candidates: [
    { path: 'C:\\Users\\ada\\AppData\\Local\\STLA-TDM\\data', bound: true, requested: false, product: 'STLA-TDM', windowsSid: 'S-1-5-21-1', profileId: 'p1', schemaVersion: 10, accounts: ['ada'], lastWrite: '2026-11-20T08:00:00Z', usableHere: true, problem: null },
    { path: 'C:\\Users\\ada\\AppData\\Local\\STLA-TDM\\data.restored', bound: false, requested: false, product: 'STLA-TDM', windowsSid: 'S-1-5-21-1', profileId: 'p2', schemaVersion: 9, accounts: ['grace', 'heidi'], lastWrite: '2026-11-21T08:00:00Z', usableHere: true, problem: null },
    { path: 'C:\\Users\\ada\\AppData\\Local\\STLA-TDM\\data.other-user', bound: false, requested: false, product: 'STLA-TDM', windowsSid: 'S-1-5-21-2', profileId: 'p3', schemaVersion: 10, accounts: ['mallory'], lastWrite: '2026-11-22T08:00:00Z', usableHere: false, problem: 'other-windows-user' },
  ],
  backups: [
    { directory: 'C:\\Users\\ada\\AppData\\Local\\STLA-TDM\\data', path: 'C:\\x\\state.pre-migrate.sqlite', schemaVersion: 9, bytes: 4096, modified: '2026-11-19T08:00:00Z', valid: true },
  ],
}

interface Stub {
  recovery?: boolean
  healthFails?: boolean
  stepError?: boolean
}

function install(stub: Stub = { recovery: true }) {
  const calls: { method: string; url: string; body: unknown }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
      calls.push({ method: init?.method ?? 'GET', url, body })
      if (url === '/api/health') {
        if (stub.healthFails) return Promise.reject(new TypeError('offline'))
        return Promise.resolve(Response.json({ product: 'STLA-TDM', version: '9.9.9', ...(stub.recovery ? { recovery: { code: info.code, message: info.message } } : {}) }))
      }
      if (url === '/api/recovery') return Promise.resolve(Response.json(info))
      if (url.startsWith('/api/recovery/')) {
        if (stub.stepError) return Promise.resolve(Response.json({ code: 'recovery-failed', message: 'x', field: 'target-not-empty' }, { status: 409 }))
        return Promise.resolve(Response.json({ message: 'The profile now points to X.', dataDir: 'X', restartRequired: true }))
      }
      return Promise.resolve(Response.json({}, { status: 404 }))
    }),
  )
  return calls
}

function renderGate() {
  localStorage.setItem(localeStorageKey, 'en-US')
  render(
    <I18nProvider>
      <RecoveryGate>
        <p>The normal program</p>
      </RecoveryGate>
    </I18nProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  document.body.querySelectorAll('.ant-popover').forEach((node) => node.remove())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const confirm = async (user: ReturnType<typeof userEvent.setup>) => user.click(document.querySelector<HTMLElement>('.ant-popconfirm .ant-btn-primary')!)

describe('Recovery screen', () => {
  it('replaces the program when the service says it could not open its data, and explains what was found', async () => {
    install()
    renderGate()

    expect(await screen.findByRole('heading', { name: 'STLA-TDM cannot open its local data' })).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('missing')
    expect(screen.queryByText('The normal program')).toBeNull()
    const table = within(await screen.findByRole('region', { name: 'Directories with data' }))
    expect(table.getByText(/grace, heidi/)).toBeTruthy()
    expect(table.getByText('Belongs to another Windows user')).toBeTruthy()
    // Only a directory that is usable and not already in use can be chosen.
    expect(table.getAllByRole('button', { name: 'Use this directory' })).toHaveLength(1)
  })

  it('shows the normal program when the data opened fine, and also when the service cannot be reached', async () => {
    install({ recovery: false })
    renderGate()
    expect(await screen.findByText('The normal program')).toBeTruthy()
    cleanup()

    install({ healthFails: true })
    renderGate()
    expect(await screen.findByText('The normal program')).toBeTruthy()
  })

  it('points the profile at another directory after confirmation and tells the person to start the program again', async () => {
    const calls = install()
    renderGate()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Use this directory' }))
    await confirm(user)

    expect(await screen.findByText(/start STLA-TDM again/)).toBeTruthy()
    expect(calls.find((c) => c.url === '/api/recovery/use-directory')?.body).toEqual({ path: 'C:\\Users\\ada\\AppData\\Local\\STLA-TDM\\data.restored' })
  })

  it('puts the checked copy back, copies the data to a new place, and starts over only after confirmation', async () => {
    const calls = install()
    renderGate()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Put this copy back' }))
    await confirm(user)
    expect(await screen.findByText(/start STLA-TDM again/)).toBeTruthy()
    expect(calls.find((c) => c.url === '/api/recovery/restore-backup')?.body).toEqual({ dataDir: info.backups[0]!.directory })
    cleanup()

    const more = install()
    renderGate()
    await user.type(await screen.findByLabelText(/New folder/), 'D:\\STLA-TDM\\data')
    await user.click(screen.getByRole('button', { name: 'Copy and switch' }))
    expect(await screen.findByText(/start STLA-TDM again/)).toBeTruthy()
    expect(more.find((c) => c.url === '/api/recovery/migrate-copy')?.body).toEqual({ target: 'D:\\STLA-TDM\\data' })
    cleanup()

    const last = install()
    renderGate()
    await user.click(await screen.findByRole('button', { name: 'Start as a new device' }))
    expect(last.some((c) => c.url === '/api/recovery/start-new')).toBe(false)
    await confirm(user)
    expect(await screen.findByText(/start STLA-TDM again/)).toBeTruthy()
    expect(last.some((c) => c.url === '/api/recovery/start-new')).toBe(true)
  })

  it('says so when a step is refused and keeps the choices on screen', async () => {
    install({ recovery: true, stepError: true })
    renderGate()
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText(/New folder/), 'D:\\busy')
    await user.click(screen.getByRole('button', { name: 'Copy and switch' }))

    expect((await screen.findAllByRole('alert')).some((a) => a.textContent?.includes('Nothing was changed'))).toBe(true)
    expect(screen.getByRole('button', { name: 'Copy and switch' })).toBeTruthy()
  })
})
