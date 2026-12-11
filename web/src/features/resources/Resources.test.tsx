import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { clearViewCache } from '../../app/viewCache.ts'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../i18n/messages.ts'
import { defaultProjects, installFakeApi } from '../../test/fakeApi.ts'

beforeEach(() => {
  clearViewCache()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const record = {
  id: 'e1',
  projectId: 'p1',
  categoryId: 'c1',
  testId: 't1',
  name: 'Cold start',
  vin: 'A1',
  testDate: '2026-03-11',
  executorName: 'Ada',
  registeredBy: 'm1',
  registeredByName: 'Ada',
  createdAt: '2026-03-11T08:00:00Z',
  updatedAt: '2026-03-11T08:00:00Z',
  version: 1,
  validity: 'pending',
  syncState: 'synced',
  attachmentCount: 1,
}
function mount(
  path: string,
  locale: 'en-US' | 'zh-CN' = 'en-US',
  role: 'admin' | 'member' = 'admin',
  archived = false,
) {
  localStorage.setItem(localeStorageKey, locale)
  const projects = defaultProjects()
  projects[0]!.archived = archived
  const api = installFakeApi({ signedInAs: 'ada', projects, team: { role }, experiments: [record] })
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

describe('Project files', () => {
  it('selects a right-clicked file and offers batch actions for an existing selection (VD-114)', async () => {
    const api = mount('/resources/p1/f1', 'en-US')
    for (const [i, name] of ['one.bin', 'two.bin'].entries()) api.uploads.push({
      itemId: `b9-${i}`, projectId: 'p1', experimentId: 'f1', kind: 'file', rootName: name, comment: null,
      entries: new Map([['', { kind: 'file', size: 3 }]]), published: true, folder: true,
    })
    const user = userEvent.setup()
    const first = await screen.findByRole('checkbox', { name: 'Select one.bin' })
    fireEvent.contextMenu(first.closest('tr')!, { clientX: 200, clientY: 200 })
    await waitFor(() => expect((first as HTMLInputElement).checked).toBe(true))
    const contextItems = () => within(document.querySelector<HTMLElement>('[data-context-menu]')!).getAllByRole('menuitem').map((item) => item.textContent)
    expect(contextItems()).toEqual(['Move…', 'Download'])
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('checkbox', { name: 'Select two.bin' }))
    fireEvent.contextMenu(first.closest('tr')!, { clientX: 200, clientY: 200 })
    await waitFor(() => expect(contextItems()).toEqual(['Download selected', 'Move…']))
    expect(screen.getByText('2 selected')).toBeTruthy()
  })
  it('sorts files by a heading, reverses on the second click and marks the active column', async () => {
    const api = mount('/resources/p1', 'en-US')
    for (const [i, name] of ['b-log.bin', 'a-log.bin', 'c-log.bin'].entries())
      api.uploads.push({
        itemId: `u${i}`, projectId: 'p1', experimentId: 'e1', kind: 'file', rootName: name, comment: null,
        entries: new Map([['', { kind: 'file', size: 3 }]]), published: true, folder: false,
      })
    const user = userEvent.setup()
    const names = () => screen.getAllByRole('checkbox', { name: /^Select .*\.bin$/ }).map((box) => box.getAttribute('aria-label'))
    await screen.findByText('a-log.bin')
    const heading = screen.getByRole('columnheader', { name: /^File name/ })
    await user.click(heading.querySelector('button')!)
    await waitFor(() => expect(heading.getAttribute('aria-sort')).toBe('ascending'))
    expect(names()).toEqual(['Select a-log.bin', 'Select b-log.bin', 'Select c-log.bin'])
    await user.click(heading.querySelector('button')!)
    await waitFor(() => expect(heading.getAttribute('aria-sort')).toBe('descending'))
    expect(names()).toEqual(['Select c-log.bin', 'Select b-log.bin', 'Select a-log.bin'])
  })

  it('shows a selection bar for checked files and clears it', async () => {
    const api = mount('/resources/p1', 'en-US')
    api.uploads.push({
      itemId: 'u1', projectId: 'p1', experimentId: 'e1', kind: 'file', rootName: 'capture.bin', comment: null,
      entries: new Map([['', { kind: 'file', size: 3 }]]), published: true, folder: false,
    })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('checkbox', { name: 'Select capture.bin' }))
    expect(screen.getByRole('region', { name: 'Selected files' })).toBeTruthy()
    expect(screen.getByText('1 selected')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(screen.queryByRole('region', { name: 'Selected files' })).toBeNull()
  })

  it.each(['en-US', 'zh-CN'] as const)(
    'shows the Test data tree, folder actions and file record links in %s',
    async (locale) => {
      const api = mount('/resources/p1', locale)
      api.uploads.push({
        itemId: 'u1',
        projectId: 'p1',
        experimentId: 'e1',
        kind: 'file',
        rootName: 'capture.bin',
        comment: null,
        entries: new Map([['', { kind: 'file', size: 3 }]]),
        published: true,
        folder: false,
      })
      expect(await screen.findByText('capture.bin')).toBeTruthy()
      expect(
        screen.getByRole('link', { name: locale === 'en-US' ? 'Open record' : '打开记录' }).getAttribute('href'),
      ).toBe('/experiments/p1?test=e1')
      expect(screen.getAllByText(locale === 'en-US' ? 'Test data' : '试验数据').length).toBeGreaterThan(0)
      expect(screen.queryByText(/Organization history|Record originals|组织历史|登记原件/)).toBeNull()
      const user = userEvent.setup()
      await user.click(
        screen.getByRole('button', { name: `${locale === 'en-US' ? 'File actions' : '文件操作'}: capture.bin` }),
      )
      expect(await screen.findByRole('menuitem', { name: locale === 'en-US' ? 'Download' : '下载' })).toBeTruthy()
      expect(screen.queryByText(/Withdraw|撤回/)).toBeNull()
    },
  )
  it.each([['/resources/p1', 'failed'], ['/resources/p1/f1', 'staging']] as const)('resumes a persisted folder upload from %s with the same identity', async (path, state) => {
    const api = mount(path)
    api.uploads.push({ itemId: 'unfinished', projectId: 'p1', experimentId: 'f1', folder: true,
      kind: 'file', rootName: 'pending.bin', comment: null, entries: new Map(), published: false, state, uploadedBy: '' })
    const picker = await screen.findByLabelText('Reselect pending.bin', { selector: 'input' })
    await userEvent.setup().upload(picker, new File(['raw'], 'pending.bin'))
    await waitFor(() => expect(api.uploads.find(u => u.itemId === 'unfinished')?.published).toBe(true))
    expect(api.uploads.filter(u => u.rootName === 'pending.bin')).toHaveLength(1)
    expect(screen.queryByText(/Withdraw/)).toBeNull()
  })
  it.each([['Test data', '试验数据'], ['Test data (2)', '试验数据 (2)'], ['Raw captures', 'Raw captures']])('displays %s move destinations and ancestor paths without translating user names', async (name, displayed) => {
    const api = mount('/resources/p1', 'zh-CN')
    api.projects[0]!.testDataFolderId = 'test-data-p1'
    api.projects[0]!.folders.push(
      { id: 'test-data-p1', parentId: null, name, directoryName: 'data', archived: false, version: 1 },
      { id: 'child', parentId: 'test-data-p1', name: 'Captures', directoryName: 'child', archived: false, version: 1 })
    api.uploads.push({ itemId: 'u1', projectId: 'p1', experimentId: 'f1', folder: true,
      kind: 'file', rootName: 'capture.bin', comment: null, entries: new Map(), published: true })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '文件操作: capture.bin' }))
    await user.click(await screen.findByRole('menuitem', { name: '移动…' }))
    expect(await screen.findByRole('radio', { name: displayed })).toBeTruthy()
    expect(screen.getByRole('radio', { name: `${displayed} / Captures` })).toBeTruthy()
    expect(screen.queryByRole('radio', { name: 'Test data / Captures' })).toBeNull()
  })
  it('opens a record-originals link without a record at the Test data folder', async () => {
    mount('/resources/p1/records')
    await waitFor(() => expect(screen.getAllByText('Test data').length).toBeGreaterThan(0))
    expect(await screen.findByRole('button', { name: 'Rename folder' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add files' })).toHaveProperty('disabled', false)
  })
  it('keeps file browsing but disables writes in archived projects', async () => {
    mount('/resources/p1/f1', 'en-US', 'admin', true)
    expect(await screen.findByRole('button', { name: 'New folder' })).toHaveProperty('disabled', true)
    const addFiles = screen.getByRole('button', { name: 'Add files' })
    expect(addFiles.getAttribute('aria-disabled')).toBe('true')
    expect(addFiles.getAttribute('aria-describedby')).toBe('add-files-reason')
    expect(document.getElementById('add-files-reason')?.textContent).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Rename folder' })).toHaveProperty('disabled', true)
  })
})
