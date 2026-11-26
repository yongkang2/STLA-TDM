import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../i18n/messages.ts'
import { defaultProjects, installFakeApi } from '../../test/fakeApi.ts'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  document.body.querySelectorAll('.ant-popover').forEach((node) => node.remove())
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const stored = (itemId: string, rootName: string, kind: 'file' | 'directory', entries: [string, 'file' | 'directory', number][]) => ({
  itemId, projectId: 'p1', experimentId: 'f1', folder: true, kind, rootName, comment: null,
  entries: new Map(entries.map(([path, entryKind, size]) => [path, { kind: entryKind, size }])), published: true,
})

function renderAt(path: string, options: { archivedFolder?: boolean; seed?: (api: ReturnType<typeof installFakeApi>) => void } = {}) {
  localStorage.setItem(localeStorageKey, 'en-US')
  const projects = defaultProjects()
  if (options.archivedFolder) projects[0]!.folders[0]!.archived = true
  const api = installFakeApi({ signedInAs: 'ada', projects })
  options.seed?.(api)
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

describe('Vehicle resource library', () => {
  it('uploads a file into the chosen folder, lists it, and downloads and withdraws it like a test attachment', async () => {
    const clicked: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(new URL(this.href).pathname)
    })
    const api = renderAt('/resources/p1/f1')
    const user = userEvent.setup()

    const section = await screen.findByRole('region', { name: 'Files' })
    await user.upload(within(section).getByLabelText('Add files'), new File(['abc'], 'Wiring plan.xlsx'))

    expect(await within(section).findByText('Wiring plan.xlsx')).toBeTruthy()
    const begin = api.calls.find((c) => c.method === 'POST' && c.url === '/api/uploads')!
    expect(begin.body).toMatchObject({ projectId: 'p1', folderId: 'f1', name: 'Wiring plan.xlsx', kind: 'file' })
    expect(begin.body).not.toHaveProperty('experimentId')

    await user.click(within(section).getByRole('button', { name: 'Download' }))
    await waitFor(() => expect(clicked).toEqual([`/api/projects/p1/uploads/${api.uploads[0]!.itemId}/download`]))

    await user.click(within(section).getByRole('button', { name: 'Withdraw' }))
    await user.click(document.querySelector<HTMLElement>('.ant-popconfirm .ant-btn-primary')!)
    expect(await within(section).findByText(/Withdrawn by Ada/)).toBeTruthy()
  })

  it('searches file names across folders, also inside uploaded folders, and says where each match is', async () => {
    renderAt('/resources/p1', {
      seed: (api) => {
        api.uploads.push(stored('a'.repeat(32), 'Wiring plan.xlsx', 'file', [['', 'file', 10]]))
        api.uploads.push(stored('b'.repeat(32), 'photos', 'directory', [['day 1/IMG_0042.jpg', 'file', 5]]))
        api.uploads.push({ ...stored('c'.repeat(32), 'old.pdf', 'file', [['', 'file', 3]]), withdrawn: true })
      },
    })
    const user = userEvent.setup()

    expect(await screen.findByText(/Choose a resource folder/)).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: 'Search file names in this vehicle' }), 'PLAN')
    expect(await screen.findByText('Wiring plan.xlsx')).toBeTruthy()
    expect(screen.getByText('1 items found')).toBeTruthy()
    expect(screen.getByText('In folder: instructions')).toBeTruthy()

    await user.clear(screen.getByRole('textbox', { name: 'Search file names in this vehicle' }))
    await user.type(screen.getByRole('textbox', { name: 'Search file names in this vehicle' }), 'img_00')
    expect(await screen.findByText('photos')).toBeTruthy()
    expect(screen.getByText('Matching file: day 1/IMG_0042.jpg')).toBeTruthy()

    await user.clear(screen.getByRole('textbox', { name: 'Search file names in this vehicle' }))
    await user.type(screen.getByRole('textbox', { name: 'Search file names in this vehicle' }), 'old.pdf')
    expect(await screen.findByText('No files match "old.pdf".')).toBeTruthy()
  })

  it('offers no upload into an archived folder but keeps its files downloadable', async () => {
    renderAt('/resources/p1/f1', {
      archivedFolder: true,
      seed: (api) => api.uploads.push(stored('a'.repeat(32), 'manual.pdf', 'file', [['', 'file', 10]])),
    })

    const section = await screen.findByRole('region', { name: 'Files' })

    expect(await within(section).findByRole('button', { name: 'Download' })).toBeTruthy()
    expect(within(section).queryByLabelText('Add files')).toBeNull()
    expect(screen.getByText(/folder is archived/)).toBeTruthy()
  })
})
