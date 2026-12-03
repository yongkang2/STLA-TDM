import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../i18n/messages.ts'
import { installFakeApi } from '../../test/fakeApi.ts'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  document.body.querySelectorAll('.ant-drawer, .ant-popover').forEach((node) => node.remove())
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const record = {
  id: 'e1', projectId: 'p1', categoryId: '', name: 'Cold start', testDate: '2026-03-11', vin: 'A1',
  vehicleModel: '', executorId: '', executorName: '', registeredBy: 'm1', registeredByName: 'Ada',
  createdAt: '2026-03-11T08:00:00Z', updatedAt: '2026-03-11T08:00:00Z', validity: 'pending', batteryConfig: null, comment: null,
  dataset: null, legacyUrl: null, version: 1, syncState: 'synced', syncError: null, attachmentCount: 1,
}

const stored = (itemId: string, rootName: string, kind: 'file' | 'directory', published: boolean) => ({
  itemId, projectId: 'p1', experimentId: 'e1', kind, rootName, comment: 'first capture',
  entries: new Map<string, { kind: string; size: number }>(published ? [['', { kind: 'file', size: 3 }]] : []), published,
})

function renderAt(path: string, seed: (api: ReturnType<typeof installFakeApi>) => void = (api) => api.uploads.push(stored('u1', 'run 1.7z', 'file', true))) {
  localStorage.setItem(localeStorageKey, 'en-US')
  const api = installFakeApi({ signedInAs: 'ada', experiments: [{ ...record }] })
  seed(api)
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

describe('Record originals in project files', () => {
  it('lists the originals of records in Project files and opens the record they belong to', async () => {
    renderAt('/resources/p1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('link', { name: 'Test record originals' }))

    const row = (await screen.findByText('run 1.7z')).closest('li')!
    expect(within(row).getByText(/A1 · Cold start/)).toBeTruthy()
    expect(within(row).getByText('first capture')).toBeTruthy()
    await user.click(within(row).getByRole('link', { name: 'Open record' }))
    const drawer = await screen.findByRole('dialog')
    expect(await within(drawer).findByText('2026-03-11 · A1')).toBeTruthy()
    expect(within(drawer).getByText('run 1.7z')).toBeTruthy()
  })

  it('moves a record original into a nested project folder and opens the same record from that folder', async () => {
    const api = renderAt('/resources/p1/records', (fake) => {
      fake.uploads.push(stored('u1', 'run 1.7z', 'file', true))
      fake.projects[0]!.folders.push({ id: 'nested', parentId: 'f1', name: 'day 1', directoryName: 'day 1', archived: false, version: 1 })
    })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Move run 1.7z' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: 'instructions / day 1' }))
    await user.click(within(dialog).getByRole('button', { name: 'Move' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.calls.find((call) => call.url === '/api/projects/p1/uploads/u1/move')?.body).toMatchObject({ folderId: 'nested' })
    expect(screen.getByText('run 1.7z')).toBeTruthy()
    await user.click(screen.getByRole('link', { name: 'All project files' }))
    await user.click(within(await screen.findByRole('navigation', { name: 'Project folders' })).getByRole('link', { name: 'instructions' }))
    await user.click(within(await screen.findByRole('navigation', { name: 'Project folders' })).getByRole('link', { name: 'day 1' }))
    const row = (await screen.findByText('run 1.7z')).closest('li')!
    expect(within(row).getByRole('button', { name: 'Move run 1.7z' })).toBeTruthy()
    await user.click(within(row).getByRole('link', { name: 'Open record' }))
    expect(await within(await screen.findByRole('dialog')).findByText('2026-03-11 · A1')).toBeTruthy()
  })

  it('links record details to the same originals in Project files', async () => {
    const api = renderAt('/experiments/p1?test=e1')
    const user = userEvent.setup()
    const drawer = await screen.findByRole('dialog')

    await user.click(await within(drawer).findByRole('link', { name: 'Show in Project files' }))

    expect(await screen.findByText('run 1.7z')).toBeTruthy()
    expect(api.calls.some((call) => call.url === '/api/projects/p1/record-files?recordId=e1')).toBe(true)
    expect(screen.getByRole('heading', { level: 1, name: 'byd01' })).toBeTruthy()
  })

  it('withdraws an original from Project files so the record no longer lists it', async () => {
    const api = renderAt('/resources/p1/records')
    const user = userEvent.setup()

    await user.click(await within((await screen.findByText('run 1.7z')).closest('li')!).findByRole('button', { name: 'Withdraw' }))
    await user.click(within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Withdraw' }))

    await waitFor(() => expect(screen.queryByText('run 1.7z')).toBeNull())
    expect(api.calls.some((call) => call.url === '/api/projects/p1/uploads/u1/withdraw')).toBe(true)
  })

  it('reselects the sources of an unfinished item and completes it under the same upload identity', async () => {
    const api = renderAt('/experiments/p1?test=e1', (seed) => {
      seed.uploads.push(stored('u1', 'run 1.7z', 'file', true), stored('u2', 'set', 'directory', false))
    })
    const user = userEvent.setup()
    const drawer = await screen.findByRole('dialog')

    await user.upload(await within(drawer).findByLabelText('Reselect set'), [
      Object.defineProperty(new File(['1'], 'a.txt'), 'webkitRelativePath', { value: 'set/a.txt' }),
    ])

    await waitFor(() => expect(api.calls.find((call) => call.url === '/api/uploads/u2/complete')?.body).toEqual({ entries: [{ path: 'a.txt', kind: 'file', size: 1 }] }))
    expect(api.calls.filter((call) => call.method === 'POST' && call.url === '/api/uploads').map((call) => (call.body as { itemId: string }).itemId)).toEqual(['u2'])
    expect(await within(drawer).findByText('run 1.7z')).toBeTruthy()
    await waitFor(() => expect(within(drawer).queryByLabelText('Reselect set')).toBeNull())
  })
})
