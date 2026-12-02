import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Modal } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey, type Locale } from '../../i18n/messages.ts'
import { defaultProjects, installFakeApi, type FakeTeam } from '../../test/fakeApi.ts'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  Modal.destroyAll()
  cleanup()
  document.body.querySelectorAll('.ant-modal-root, .ant-modal-wrap, .ant-modal-mask, .ant-drawer').forEach((node) => node.remove())
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const existing = {
  id: 'e1',
  projectId: 'p1',
  categoryId: 'c1',
  name: 'Cold start',
  testDate: '2026-03-11',
  vin: 'LVSHCAMB1CE054249',
  vehicleModel: 'BYD Han',
  executorId: 'm1',
  executorName: 'Ada',
  registeredBy: 'm1',
  registeredByName: 'Ada',
  createdAt: '2026-03-11T08:00:00Z',
  updatedAt: '2026-03-11T08:00:00Z',
  validity: 'pending',
  batteryConfig: null,
  comment: 'first run',
  dataset: null,
  legacyUrl: 'https://example.com/old',
  version: 1,
  syncState: 'synced',
  syncError: null,
}

function renderAt(path: string, options: { experiments?: Record<string, unknown>[]; team?: Partial<FakeTeam>; locale?: Locale; archivedCategory?: boolean } = {}) {
  localStorage.setItem(localeStorageKey, options.locale ?? 'zh-CN')
  const projects = defaultProjects()
  if (options.archivedCategory) projects[0]!.categories[0]!.archived = true
  const api = installFakeApi({
    signedInAs: 'ada',
    projects,
    ...(options.experiments ? { experiments: options.experiments } : {}),
    ...(options.team ? { team: options.team } : {}),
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

describe('Test ledger', () => {
  it.each(['zh-CN', 'en-US'] as const)('opens a project ledger across legacy tests and keeps filtered context after details in %s', async (locale) => {
    const comment = 'Legacy comment with every detail preserved. '.repeat(8).trim()
    const api = renderAt('/experiments/p1', { locale, experiments: [
      { ...existing, comment, batteryConfig: 'FIGHTER', attachmentCount: 3 },
      { ...existing, id: 'e2', categoryId: 'c2', testId: 't2', name: 'Hot start', vin: 'OTHER000000000001' },
      { ...existing, id: 'e3', projectId: 'p2', name: 'Other project', vin: 'PRIVATE000000001' },
    ] })
    const user = userEvent.setup()
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(locale === 'en-US'
      ? ['Vehicle identifier', 'Test name', 'Test date', 'Executing engineer', 'High-voltage battery configuration', 'Validity', 'Files', 'Comment']
      : ['车辆标识', '试验名称', '试验日期', '执行工程师', '高压电池配置', '有效性', '附件', 'Comment'])
    expect(await within(table).findByRole('button', { name: 'Cold start' })).toBeTruthy()
    expect(within(table).getByRole('button', { name: 'Hot start' })).toBeTruthy()
    expect(within(table).queryByText('Other project')).toBeNull()
    expect(within(table).getByText('FIGHTER')).toBeTruthy()
    expect(within(table).queryByText(comment)).toBeNull()
    const search = screen.getByRole('textbox', { name: 'VIN' })
    await user.type(search, '54249')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Hot start' })).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Cold start' }))
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByText(comment)).toBeTruthy()
    expect(within(drawer).getByText('Cold start')).toBeTruthy()
    await user.click(within(drawer).getByRole('button', { name: /close/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((search as HTMLInputElement).value).toBe('54249')
    expect(screen.queryByRole('button', { name: 'Hot start' })).toBeNull()
    expect(api.calls.some((c) => c.url.includes('/api/projects/p1/experiments?') && !c.url.includes('categoryId') && !c.url.includes('testId'))).toBe(true)
  })

  it('lists the tests of the chosen category and opens details', async () => {
    renderAt('/experiments/p1/c1/t1', { experiments: [existing] })
    const user = userEvent.setup()

    await waitFor(async () => user.click(await screen.findByRole('button', { name: '2026-03-11' })))

    const drawer = await screen.findByRole('dialog')
    expect(await within(drawer).findByText('LVSHCAMB1CE054249')).toBeTruthy()
    expect(await within(drawer).findByRole('link', { name: 'https://example.com/old' })).toBeTruthy()
    expect(await within(drawer).findByText('first run')).toBeTruthy()
  })

  it.each(['/experiments/p1?test=e1', '/experiments/p1/c1?test=e1', '/experiments/p1/c1/t1?test=e1'])('opens a stable record link at %s', async (path) => {
    renderAt(path, { experiments: [existing] })
    const drawer = await screen.findByRole('dialog')
    expect(await within(drawer).findByText('LVSHCAMB1CE054249')).toBeTruthy()
  })

  it('registers a test with the required fields and opens it', async () => {
    const api = renderAt('/experiments/p1/c1/t1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '新增记录' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/VIN/), ' lvshcamb1ce054249 ')
    await user.type(within(dialog).getByLabelText(/车型/), 'BYD Han')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    expect(await screen.findByRole('button', { name: '复制记录链接' })).toBeTruthy()
    expect(api.experiments[0]).toMatchObject({ name: 'Cold start', testId: 't1', vin: 'LVSHCAMB1CE054249', executorId: 'm1' })
  })

  it('asks for missing required fields before calling the service', async () => {
    const api = renderAt('/experiments/p1/c1/t1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '新增记录' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    expect((await within(dialog).findAllByText('必填')).length).toBeGreaterThan(1)
    expect(api.experiments).toHaveLength(0)
  })

  it('shows the service\'s field error next to the field', async () => {
    renderAt('/experiments/p1/c1/t1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '新增记录' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/VIN/), 'x')
    await user.type(within(dialog).getByLabelText(/车型/), 'BYD Han')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    expect(await within(dialog).findByText('该值无效。')).toBeTruthy()
  })

  it('lets the executing engineer judge validity', async () => {
    const api = renderAt('/experiments/p1/c1/t1', { experiments: [{ ...existing }] })
    const user = userEvent.setup()

    await waitFor(async () => user.click(await screen.findByRole('button', { name: '2026-03-11' })))
    const drawer = await screen.findByRole('dialog')
    await user.click(within(drawer).getByRole('radio', { name: '有效' }))
    await user.click(within(drawer).getByRole('button', { name: '保存有效性' }))

    expect((await screen.findAllByText('有效')).length).toBeGreaterThan(0)
    expect(api.experiments[0]).toMatchObject({ validity: 'valid', version: 2 })
  })

  it('edits a record in the same drawer and returns to its details on cancel', async () => {
    renderAt('/experiments/p1/c1/t1', { experiments: [existing] })
    const user = userEvent.setup()

    await waitFor(async () => user.click(await screen.findByRole('button', { name: '2026-03-11' })))
    const drawer = await screen.findByRole('dialog')
    await user.click(within(drawer).getByRole('button', { name: /编\s?辑/ }))

    expect(await within(drawer).findByRole('form', { name: '编辑试验记录' })).toBeTruthy()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await user.click(within(drawer).getByRole('button', { name: /取\s?消/ }))
    expect(await within(drawer).findByRole('button', { name: '复制记录链接' })).toBeTruthy()
  })

  it('shows neither edit nor judging to someone who is not involved', async () => {
    renderAt('/experiments/p1/c1/t1', { experiments: [{ ...existing, executorId: 'm9', registeredBy: 'm9' }], team: { role: 'member' } })
    const user = userEvent.setup()

    await waitFor(async () => user.click(await screen.findByRole('button', { name: '2026-03-11' })))
    const drawer = await screen.findByRole('dialog')

    expect(within(drawer).queryByRole('button', { name: '保存有效性' })).toBeNull()
    expect(within(drawer).queryByRole('button', { name: /编\s?辑/ })).toBeNull()
  })

  it('marks a test that is saved only on this computer', async () => {
    renderAt('/experiments/p1/c1/t1', { experiments: [{ ...existing, syncState: 'pending', version: 0 }] })

    expect(await screen.findByText('本机已保存，等待同步')).toBeTruthy()
  })

  it('offers no registration in an archived category', async () => {
    renderAt('/experiments/p1/c1/t1', { archivedCategory: true })

    await screen.findByRole('heading', { name: 'Cold start' })
    expect(screen.queryByRole('button', { name: '新增记录' })).toBeNull()
  })

  it('filters by VIN or name after typing stops, shows the count, and clears', async () => {
    const other = { ...existing, id: 'e2', testDate: '2026-03-12', vin: 'ZZZ00000000000001' }
    const api = renderAt('/experiments/p1/c1/t1', { experiments: [existing, other] })
    const user = userEvent.setup()

    expect(await screen.findByText('共 2 笔记录')).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: 'VIN' }), 'zzz')

    expect(await screen.findByText('共 1 笔记录')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '2026-03-11' })).toBeNull()
    expect(api.calls.some((c) => c.url.includes('q=zzz'))).toBe(true)

    await user.click(screen.getByRole('button', { name: '清除筛选' }))
    expect(await screen.findByText('共 2 笔记录')).toBeTruthy()
  })

  it('says when no test matches and offers to clear the filters', async () => {
    renderAt('/experiments/p1/c1/t1', { experiments: [existing] })
    const user = userEvent.setup()

    await user.type(await screen.findByRole('textbox', { name: 'VIN' }), 'nothing-like-this')

    expect(await screen.findByText('没有符合筛选条件的记录。')).toBeTruthy()
    expect(screen.getByRole('button', { name: '清除筛选' })).toBeTruthy()
  })

  it('pages through long result lists from the service', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...existing, id: `e${i}`, testDate: `2026-04-${String(i + 1).padStart(2, '0')}` }))
    const api = renderAt('/experiments/p1', { experiments: many })
    const user = userEvent.setup()

    expect(await screen.findByText('共 30 笔记录')).toBeTruthy()
    await user.click(await screen.findByText('2', { selector: '.ant-pagination-item a' }))

    expect(await screen.findByRole('button', { name: '2026-04-26' })).toBeTruthy()
    expect(api.calls.some((c) => c.url.includes('page=2'))).toBe(true)
    await user.click(screen.getByRole('button', { name: '2026-04-26' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /close/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('button', { name: '2026-04-26' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '2026-04-01' })).toBeNull()
  })
  it('is translated in English', async () => {
    renderAt('/experiments/p1/c1/t1', { locale: 'en-US', experiments: [existing] })

    expect(await screen.findByRole('button', { name: 'Add record' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Executing engineer' })).toBeTruthy()
  })
})
