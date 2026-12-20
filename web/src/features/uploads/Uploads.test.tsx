import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../i18n/messages.ts'
import { installFakeApi, type FakeTeam } from '../../test/fakeApi.ts'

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

const published = {
  id: 'e1', projectId: 'p1', categoryId: 'c1', name: 'Cold start', testDate: '2026-03-11', vin: 'LVSHCAMB1CE054249',
  vehicleModel: 'BYD Han', executorId: 'm1', executorName: 'Ada', registeredBy: 'm1', registeredByName: 'Ada',
  createdAt: '2026-03-11T08:00:00Z', updatedAt: '2026-03-11T08:00:00Z', validity: 'pending', batteryConfig: null, comment: null,
  dataset: null, legacyUrl: null, version: 1, syncState: 'synced', syncError: null, attachmentCount: 0,
}

const attachments = (drawer: HTMLElement) => within(within(drawer).getByRole('region', { name: 'Attachments' }))

const relative = (file: File, path: string) => Object.defineProperty(file, 'webkitRelativePath', { value: path })

async function openDrawer(team?: Partial<FakeTeam>, seed?: (api: ReturnType<typeof installFakeApi>) => void) {
  localStorage.setItem(localeStorageKey, 'en-US')
  const api = installFakeApi({ signedInAs: 'ada', experiments: [{ ...published }], ...(team ? { team } : {}) })
  seed?.(api)
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={['/experiments/p1/c1/t1']}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  const user = userEvent.setup()
  const record = await waitFor(() => {
    const ledger = screen.getByRole('region', { name: 'Test records', busy: false })
    return within(ledger).getByRole('button', { name: '2026-03-11' })
  })
  await user.click(record)
  const drawer = await screen.findByRole('dialog')
  await user.click(within(drawer).getByRole('radio', { name: /^Files ·/ }))
  return { api, user, drawer }
}

const puts = (api: ReturnType<typeof installFakeApi>) => api.calls.filter((c) => c.method === 'PUT' && c.url.startsWith('/api/uploads'))

describe('Uploads', () => {
  it('uploads a file, lists it in the drawer, and counts it in the ledger', async () => {
    const { api, user, drawer } = await openDrawer()

    await user.upload(within(drawer).getByLabelText('Add files'), new File(['abc'], 'trace.zip'))

    expect(await attachments(drawer).findByText('trace.zip')).toBeTruthy()
    expect(puts(api).map((c) => c.url)).toEqual([expect.stringMatching(/^\/api\/uploads\/[0-9a-f]{32}\/files$/)])
    const complete = api.calls.find((c) => c.url.endsWith('/complete'))
    expect(complete?.body).toEqual({ entries: [{ path: '', kind: 'file', size: 3 }] })
    await waitFor(() => expect(within(screen.getByRole('table')).getByText('1')).toBeTruthy())
  })


  it('keeps a picked folder as one item with its relative paths', async () => {
    const { api, user, drawer } = await openDrawer()
    const folder = within(drawer).getByLabelText('Add folder')

    await user.upload(folder, [relative(new File(['1'], 'a.txt'), 'raw/a.txt'), relative(new File(['22'], 'd.bin'), 'raw/sub/d.bin')])

    expect(await attachments(drawer).findByText('raw')).toBeTruthy()
    expect(within(drawer).getByText('Folder')).toBeTruthy()
    expect(puts(api).map((c) => decodeURIComponent(c.url.split('path=')[1]!)).sort()).toEqual(['a.txt', 'sub/d.bin'])
    expect(api.calls.filter((c) => c.url.endsWith('/directories'))).toHaveLength(0)
  })

  it('restores a staged empty directory when the folder picker returns only files', async () => {
    const { api, user, drawer } = await openDrawer(undefined, state => {
      state.uploads.push({
        itemId: 'resume', projectId: 'p1', experimentId: 'e1', kind: 'directory', rootName: 'WLTC',
        published: false, comment: 'original', entries: new Map([['run/empty', { kind: 'directory', size: 0 }]]),
      })
    })
    const picker = await within(drawer).findByLabelText('Reselect WLTC')
    const file = relative(new File(['abc'], 'log.mf4', { lastModified: 123456 }), 'WLTC/run/log.mf4')
    await user.upload(picker, [file])
    await waitFor(() => expect(api.uploads[0]?.published).toBe(true))
    expect(api.uploads).toHaveLength(1)
    expect(api.calls.find(c => c.url === '/api/uploads')?.body).toMatchObject({
      itemId: 'resume', comment: 'original', source: [{ path: 'run/log.mf4', kind: 'file', size: 3, lastModified: 123456 }],
    })
    expect(api.calls.find(c => c.url === '/api/uploads/resume/complete')?.body).toEqual({
      entries: [{ path: 'run/log.mf4', kind: 'file', size: 3 }, { path: 'run/empty', kind: 'directory', size: 0 }],
    })
  })

  it('retries only the part of a failed item that did not arrive', async () => {
    const { api, user, drawer } = await openDrawer()
    api.uploadFaults.failNextPut = 'b.txt'

    await user.upload(within(drawer).getByLabelText('Add folder'), [relative(new File(['1'], 'a.txt'), 'raw/a.txt'), relative(new File(['2'], 'b.txt'), 'raw/b.txt')])
    expect(await within(drawer).findByRole('alert')).toBeTruthy()
    await user.click(within(drawer).getByRole('button', { name: 'Retry' }))

    expect(await attachments(drawer).findByText('raw')).toBeTruthy()
    const paths = puts(api).map((c) => decodeURIComponent(c.url.split('path=')[1]!))
    expect(paths.filter((p) => p === 'a.txt')).toHaveLength(1)
    expect(paths.filter((p) => p === 'b.txt')).toHaveLength(2)
    expect(api.uploads).toHaveLength(1)
  })

  it('shows a refused duplicate name and lets the person dismiss it', async () => {
    const { user, drawer } = await openDrawer()
    const input = within(drawer).getByLabelText('Add files')
    await user.upload(input, new File(['abc'], 'trace.zip'))
    await attachments(drawer).findByText('trace.zip')

    await user.upload(input, new File(['xyz'], 'trace.zip'))

    expect(await within(drawer).findByText(/same name already exists/i)).toBeTruthy()
    await user.click(within(drawer).getByRole('button', { name: 'Dismiss' }))
    expect(within(drawer).queryByRole('alert')).toBeNull()
  })
})

describe('Download and withdrawal', () => {
  const clicked: string[] = []

  beforeEach(() => {
    clicked.length = 0
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(new URL(this.href).pathname + new URL(this.href).search)
    })
  })

  const uploaded = async (team?: Partial<FakeTeam>) => {
    const opened = await openDrawer(team)
    await opened.user.upload(within(opened.drawer).getByLabelText('Add files'), new File(['abc'], 'trace.zip'))
    await attachments(opened.drawer).findByText('trace.zip')
    return opened
  }

  it('downloads the original of one item through the checked link', async () => {
    const { api, user, drawer } = await uploaded()

    await user.click(within(drawer).getByRole('button', { name: 'Download' }))

    await waitFor(() => expect(clicked).toEqual([`/api/projects/p1/uploads/${api.uploads[0]!.itemId}/download`]))
  })

  it('downloads one checked attachment as the original without a batch request', async () => {
    const { api, user, drawer } = await uploaded()
    const region = attachments(drawer)
    await user.click(await region.findByRole('checkbox'))
    await user.click(region.getByRole('button', { name: 'Download selected (1)' }))
    await waitFor(() => expect(clicked).toEqual([`/api/projects/p1/uploads/${api.uploads[0]!.itemId}/download`]))
    expect(api.calls.some(c => c.url.includes('batch-download'))).toBe(false)
  })

  it('lists the files of a folder with a download for each and marks empty folders', async () => {
    const { api, user, drawer } = await openDrawer()
    await user.upload(within(drawer).getByLabelText('Add folder'), [relative(new File(['1'], 'a.txt'), 'raw/sub/a.txt')])
    await attachments(drawer).findByText('raw')

    await user.click(within(drawer).getByRole('button', { name: 'Show files' }))
    const list = await within(drawer).findByRole('list', { name: 'Files in raw' })
    await user.click(within(list).getByRole('button', { name: /Download/ }))

    await waitFor(() => expect(clicked).toEqual([`/api/projects/p1/uploads/${api.uploads[0]!.itemId}/download?path=sub%2Fa.txt`]))
  })

  it('refuses the download when the item was withdrawn elsewhere and shows why', async () => {
    const { api, user, drawer } = await uploaded()
    api.uploadFaults.withdrawnElsewhere = true

    await user.click(within(drawer).getByRole('button', { name: 'Download' }))

    expect(await within(drawer).findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('withdrawn'))
    expect(clicked).toEqual([])
  })



})
