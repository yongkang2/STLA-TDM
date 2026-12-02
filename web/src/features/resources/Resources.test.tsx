import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

function renderAt(path: string, options: { archivedFolder?: boolean; nested?: boolean; seed?: (api: ReturnType<typeof installFakeApi>) => void } = {}) {
  localStorage.setItem(localeStorageKey, 'en-US')
  const projects = defaultProjects()
  if (options.archivedFolder) projects[0]!.folders[0]!.archived = true
  if (options.nested) projects[0]!.folders.push({ id: 'nested', parentId: 'f1', name: '接线 data', directoryName: '接线 data', archived: false, version: 1 })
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
  it('browses nested folders and creates a Chinese named child with keyboard controls', async () => {
    const api = renderAt('/resources/p1', { nested: true })
    const user = userEvent.setup()
    const folders = await screen.findByRole('navigation', { name: 'Project folders' })
    expect(within(folders).queryByRole('link', { name: '接线 data' })).toBeNull()
    await user.click(within(folders).getByRole('link', { name: 'instructions' }))
    await user.click(within(await screen.findByRole('navigation', { name: 'Project folders' })).getByRole('link', { name: '接线 data' }))
    expect((await screen.findByRole('status', { name: 'Folder contents' })).textContent).toBe('No subfolders')
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'New folder' }))
    await user.type(screen.getByRole('textbox', { name: 'Name' }), '教程 images{Enter}')
    expect(await screen.findByRole('link', { name: '教程 images' })).toBeTruthy()
    expect(api.calls.find((c) => c.method === 'POST' && c.url === '/api/projects/p1/resource-folders')?.body)
      .toMatchObject({ name: '教程 images', parentId: 'nested' })
    await user.click(within(screen.getByRole('navigation', { name: 'Folder path' })).getByRole('link', { name: 'All project files' }))
    expect(within(await screen.findByRole('navigation', { name: 'Project folders' })).queryByRole('link', { name: '教程 images' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Switch language: 中文' }))
    expect(await screen.findByRole('navigation', { name: '文件夹路径' })).toBeTruthy()
    expect(within(screen.getByRole('main')).getByRole('button', { name: '新建文件夹' })).toBeTruthy()
  })

  it('uploads a dropped complete folder including empty directories and reports source-read errors', async () => {
    const api = renderAt('/resources/p1/f1')
    const user = userEvent.setup()
    const section = await screen.findByRole('region', { name: 'Files' })
    const file = { name: '说明.txt', isDirectory: false, isFile: true, file: (ok: (file: File) => void) => ok(new File(['abc'], '说明.txt')) }
    const directory = (name: string, children: unknown[]) => ({
      name, isDirectory: true, isFile: false,
      createReader: () => {
        let read = false
        return { readEntries: (ok: (entries: unknown[]) => void) => { ok(read ? [] : children); read = true } }
      },
    })
    const root = directory('资料 folder', [directory('empty 子目录', []), directory('day 1', [file])])
    fireEvent.drop(section.querySelector('.upload-drop')!, { dataTransfer: { items: [{ webkitGetAsEntry: () => root }] } })
    await waitFor(() => expect(api.calls.find((call) => call.url.endsWith('/complete'))?.body).toEqual({
      entries: [{ path: 'empty 子目录', kind: 'directory', size: 0 }, { path: 'day 1/说明.txt', kind: 'file', size: 3 }],
    }))
    expect(await within(section).findByText('资料 folder')).toBeTruthy()
    await user.click(within(section).getByRole('button', { name: 'Show files' }))
    expect(await within(section).findByText('empty 子目录/')).toBeTruthy()
    const unreadable = { name: 'blocked', isDirectory: true, createReader: () => ({ readEntries: (_: unknown, fail: (error: Error) => void) => fail(new Error('unreadable')) }) }
    fireEvent.drop(section.querySelector('.upload-drop')!, { dataTransfer: { items: [{ webkitGetAsEntry: () => unreadable }] } })
    expect(await within(section).findByRole('alert')).toBeTruthy()
  })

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
    await user.type(screen.getByRole('textbox', { name: 'Search file names in the project' }), 'PLAN')
    expect(await screen.findByText('Wiring plan.xlsx')).toBeTruthy()
    expect(screen.getByText('1 items found')).toBeTruthy()
    expect(screen.getByText('In folder: instructions')).toBeTruthy()

    await user.clear(screen.getByRole('textbox', { name: 'Search file names in the project' }))
    await user.type(screen.getByRole('textbox', { name: 'Search file names in the project' }), 'img_00')
    expect(await screen.findByText('photos')).toBeTruthy()
    expect(screen.getByText('Matching file: day 1/IMG_0042.jpg')).toBeTruthy()

    await user.clear(screen.getByRole('textbox', { name: 'Search file names in the project' }))
    await user.type(screen.getByRole('textbox', { name: 'Search file names in the project' }), 'old.pdf')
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
