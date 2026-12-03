import { cleanup, render, screen, waitFor } from '@testing-library/react'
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

describe('Prototype A project files', () => {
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
  it('opens a record-originals link without a record at the Test data folder', async () => {
    mount('/resources/p1/records')
    await waitFor(() => expect(screen.getAllByText('Test data').length).toBeGreaterThan(0))
    expect(await screen.findByRole('button', { name: 'Rename folder' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add files' })).toHaveProperty('disabled', false)
  })
  it('keeps file browsing but disables writes in archived projects', async () => {
    mount('/resources/p1/f1', 'en-US', 'admin', true)
    expect(await screen.findByRole('button', { name: 'New folder' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Add files' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Rename folder' })).toHaveProperty('disabled', true)
  })
})
