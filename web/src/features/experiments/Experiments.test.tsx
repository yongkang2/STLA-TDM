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

function renderAt(path: string, options: { experiments?: Record<string, unknown>[]; team?: Partial<FakeTeam>; locale?: Locale; archivedCategory?: boolean; registration?: { syncState?: 'synced' | 'pending'; failures?: number } } = {}) {
  localStorage.setItem(localeStorageKey, options.locale ?? 'zh-CN')
  const projects = defaultProjects()
  if (options.archivedCategory) projects[0]!.categories[0]!.archived = true
  const api = installFakeApi({
    signedInAs: 'ada',
    projects,
    ...(options.experiments ? { experiments: options.experiments } : {}),
    ...(options.team ? { team: options.team } : {}),
    ...(options.registration ? { registration: options.registration } : {}),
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
  it.each(['/experiments/p1?test=e1', '/experiments/p1/c1?test=e1', '/experiments/p1/c1/t1?test=e1'])('opens a stable record link at %s', async (path) => {
    renderAt(path, { experiments: [existing] })
    const drawer = await screen.findByRole('dialog')
    expect((await within(drawer).findAllByText('LVSHCAMB1CE054249')).length).toBeGreaterThan(0)
  })


  it('asks for the vehicle identifier and test name only, before calling the service', async () => {
    const api = renderAt('/experiments/p1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '新建登记' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    await waitFor(() => expect(within(dialog).getAllByText('必填')).toHaveLength(2))
    expect(within(dialog).getByRole('alert').textContent).toContain('车辆标识')
    expect(document.activeElement).toBe(within(dialog).getByLabelText('车辆标识'))
    expect(api.experiments).toHaveLength(0)
  })

  it.each([
    ['zh-CN', '新建登记', '车辆标识', '试验名称', '已保存并发布到共享盘'],
    ['en-US', 'New record', 'Vehicle identifier', 'Test name', 'Saved and published to the shared drive'],
  ] as const)('registers directly in the project ledger with two fields and shows confirmed publishing in %s', async (locale, add, vehicle, name, published) => {
    const api = renderAt('/experiments/p1', { locale, experiments: [{ ...existing }] })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: add }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(vehicle), 'a1')
    await user.type(within(dialog).getByLabelText(name), 'Cold start')
    await user.click(within(dialog).getByRole('button', { name: /^(保\s?存|Save)$/ }))

    expect(await screen.findByText(published)).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.experiments).toHaveLength(2)
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    expect(api.experiments[1]).toMatchObject({ name: 'Cold start', vin: 'A1', categoryId: '', testDate: today, vehicleModel: '', executorId: 'm1', validity: 'pending' })
    expect(api.calls.find((call) => call.method === 'POST' && call.url.endsWith('/experiments'))?.body).not.toHaveProperty('categoryId')
    expect(await screen.findAllByRole('button', { name: 'Cold start' })).toHaveLength(2)
  })

  it('says an entry is saved only on this computer until it is published', async () => {
    renderAt('/experiments/p1', { registration: { syncState: 'pending' } })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '新建登记' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/车辆标识/), 'A1')
    await user.type(within(dialog).getByLabelText(/试验名称/), 'Cold start')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    expect(await screen.findByText('已保存在这台电脑，尚未发布到共享盘')).toBeTruthy()
  })

  it('keeps the entered values after a failure and retries the same operation without a duplicate', async () => {
    const api = renderAt('/experiments/p1', { registration: { failures: 1 } })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '新建登记' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/车辆标识/), 'A1')
    await user.type(within(dialog).getByLabelText(/试验名称/), 'Cold start')
    await user.type(within(dialog).getByLabelText(/Comment/), 'first note')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    expect(await within(dialog).findByRole('alert')).toBeTruthy()
    expect((within(dialog).getByLabelText(/车辆标识/) as HTMLInputElement).value).toBe('A1')
    expect((within(dialog).getByLabelText(/Comment/) as HTMLTextAreaElement).value).toBe('first note')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const posts = api.calls.filter((call) => call.method === 'POST' && call.url.endsWith('/experiments'))
    expect(posts).toHaveLength(2)
    expect((posts[1]!.body as { opId: string }).opId).toBe((posts[0]!.body as { opId: string }).opId)
    expect(api.experiments).toHaveLength(1)
  })

  it('shows an entry without a date or engineer in the ledger and its details', async () => {
    renderAt('/experiments/p1', { experiments: [{ ...existing, categoryId: '', testId: undefined, testDate: '', vehicleModel: '', executorId: '', executorName: '', legacyUrl: null }] })
    const user = userEvent.setup()

    const row = await screen.findByRole('button', { name: 'Cold start' })
    await waitFor(() => expect(window.getComputedStyle(row).pointerEvents).not.toBe('none'))
    await user.click(row)

    const drawer = await screen.findByRole('dialog')
    expect((await within(drawer).findAllByText('LVSHCAMB1CE054249')).length).toBeGreaterThan(0)
    expect(within(drawer).queryByRole('link', { name: /^https?:/ })).toBeNull()
  })

  it('shows the service\'s field error next to the field', async () => {
    renderAt('/experiments/p1/c1/t1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '新建登记' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/车辆标识/), 'bad id')
    await user.type(within(dialog).getByLabelText(/试验名称/), 'Cold start')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    expect(await within(dialog).findByText('请检查并修改该值。')).toBeTruthy()
  })

  it('lets the executing engineer judge validity', async () => {
    const api = renderAt('/experiments/p1/c1/t1', { experiments: [{ ...existing }] })
    const user = userEvent.setup()

    const row = await screen.findByRole('button', { name: 'Cold start' })
    await waitFor(() => expect(window.getComputedStyle(row).pointerEvents).not.toBe('none'))
    await user.click(row)
    const drawer = await screen.findByRole('dialog')
    await user.click(within(drawer).getByRole('radio', { name: '有效' }))
    await user.click(within(drawer).getByRole('button', { name: '保存有效性' }))

    expect((await screen.findAllByText('有效')).length).toBeGreaterThan(0)
    expect(api.experiments[0]).toMatchObject({ validity: 'valid', version: 2 })
  })

  it('edits a record in the same drawer and returns to its details on cancel', async () => {
    renderAt('/experiments/p1/c1/t1', { experiments: [existing] })
    const user = userEvent.setup()

    const row = await screen.findByRole('button', { name: 'Cold start' })
    await waitFor(() => expect(window.getComputedStyle(row).pointerEvents).not.toBe('none'))
    await user.click(row)
    const drawer = await screen.findByRole('dialog')
    await user.click(within(drawer).getByRole('button', { name: /编\s?辑/ }))

    expect(await within(drawer).findByRole('form', { name: '编辑试验记录' })).toBeTruthy()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await user.click(within(drawer).getByRole('button', { name: /取\s?消/ }))
    expect(await within(drawer).findByRole('button', { name: /编\s?辑/ })).toBeTruthy()
  })

  it('lets only the submitting member judge, even when the executing engineer or an administrator opens the record', async () => {
    renderAt('/experiments/p1/c1/t1', { experiments: [{ ...existing, executorId: 'm1', registeredBy: 'm2', registeredByName: 'Bob' }] })
    const user = userEvent.setup()

    const row = await screen.findByRole('button', { name: 'Cold start' })
    await waitFor(() => expect(window.getComputedStyle(row).pointerEvents).not.toBe('none'))
    await user.click(row)
    const drawer = await screen.findByRole('dialog')

    expect(await within(drawer).findByText('只有提交人 Bob 可以更改有效性。')).toBeTruthy()
    expect(within(drawer).queryByRole('radio', { name: /^(待判定|有效|无效)$/ })).toBeNull()
    expect(within(drawer).queryByRole('button', { name: '保存有效性' })).toBeNull()
    expect(within(drawer).getByRole('button', { name: /编\s?辑/ })).toBeTruthy()
  })

  it('lets a member who is neither submitter nor executor edit basic fields without changing the submitter', async () => {
    const api = renderAt('/experiments/p1/c1/t1', { experiments: [{ ...existing, executorId: 'm9', registeredBy: 'm9', registeredByName: 'Eve' }], team: { role: 'member' } })
    const user = userEvent.setup()

    const row = await screen.findByRole('button', { name: 'Cold start' })
    await waitFor(() => expect(window.getComputedStyle(row).pointerEvents).not.toBe('none'))
    await user.click(row)
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).queryByRole('button', { name: '保存有效性' })).toBeNull()
    await user.click(within(drawer).getByRole('button', { name: /编\s?辑/ }))
    const comment = await within(drawer).findByLabelText(/Comment/)
    await user.clear(comment)
    await user.type(comment, 'corrected')
    await user.click(within(drawer).getByRole('button', { name: /保\s?存/ }))

    await waitFor(() => expect(api.experiments[0]).toMatchObject({ comment: 'corrected', registeredBy: 'm9', validity: 'pending', version: 2, vehicleModel: existing.vehicleModel, legacyUrl: existing.legacyUrl }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: '记录历史' }))
    expect(await within(dialog).findByText('已编辑')).toBeTruthy()
    expect(within(dialog).getByText('first run')).toBeTruthy()
    expect(within(dialog).getAllByText('corrected')).toHaveLength(2)
  })

  it('keeps the typed values and the published record when an edit conflicts', async () => {
    const api = renderAt('/experiments/p1/c1/t1', { experiments: [existing] })
    const user = userEvent.setup()

    const row = await screen.findByRole('button', { name: 'Cold start' })
    await waitFor(() => expect(window.getComputedStyle(row).pointerEvents).not.toBe('none'))
    await user.click(row)
    const drawer = await screen.findByRole('dialog')
    await user.click(within(drawer).getByRole('button', { name: /编\s?辑/ }))
    const comment = await within(drawer).findByLabelText(/Comment/)
    await user.clear(comment)
    await user.type(comment, 'my draft')
    api.experiments[0]!.version = 2
    api.experiments[0]!.comment = 'someone else'
    await user.click(within(drawer).getByRole('button', { name: /保\s?存/ }))

    expect(await within(drawer).findByRole('alert')).toBeTruthy()
    expect((within(drawer).getByLabelText(/Comment/) as HTMLTextAreaElement).value).toBe('my draft')
    expect(api.experiments[0]).toMatchObject({ comment: 'someone else', version: 2 })
  })

  it.each(['zh-CN', 'en-US'] as const)('shows the record history with operator, time, before/after values and status text in %s', async (locale) => {
    const history = [
      { seq: 1, at: '2026-03-11T08:00:00Z', actorId: 'm2', actorName: 'Bob', kind: 'registered', changes: [] },
      { seq: 2, at: '2026-03-12T09:30:00Z', actorId: 'm1', actorName: 'Ada', kind: 'edited', changes: [{ field: 'comment', before: null, after: 'first run' }, { field: 'executorId', before: 'Bob', after: 'Ada' }] },
      { seq: 3, at: '2026-03-13T10:00:00Z', actorId: 'm2', actorName: 'Bob', kind: 'validity', changes: [{ field: 'validity', before: 'pending', after: 'invalid' }] },
    ]
    renderAt('/experiments/p1/c1/t1', { locale, experiments: [{ ...existing, registeredBy: 'm2', registeredByName: 'Bob', validity: 'invalid', history }] })
    const user = userEvent.setup()
    const zh = locale === 'zh-CN'

    const row = await screen.findByRole('button', { name: 'Cold start' })
    await waitFor(() => expect(window.getComputedStyle(row).pointerEvents).not.toBe('none'))
    await user.click(row)
    const drawer = await screen.findByRole('dialog')
    await userEvent.setup().click(within(drawer).getByRole('radio', { name: locale === 'en-US' ? 'Record history' : '记录历史' }))
    const list = await within(drawer).findByRole('list', { name: zh ? '记录历史' : 'Record history' })
    const items = within(list).getAllByRole('listitem')

    expect(items).toHaveLength(3)
    expect(items[0]!.textContent).toContain(zh ? '已登记' : 'Registered')
    expect(items[0]!.textContent).toContain('Bob')
    expect(items[1]!.textContent).toContain(zh ? '已编辑' : 'Edited')
    expect(items[1]!.textContent).toContain('Ada')
    expect(items[1]!.textContent).toContain(zh ? '2026年3月12日' : 'Mar 12, 2026')
    expect(items[1]!.textContent).toContain(zh ? '（空）' : '(empty)')
    expect(items[1]!.textContent).toContain('first run')
    expect(items[2]!.textContent).toContain(zh ? '有效性已更改' : 'Validity changed')
    expect(items[2]!.textContent).toContain(zh ? '待判定' : 'Pending')
    expect(items[2]!.textContent).toContain(zh ? '无效' : 'Invalid')
    expect(items[2]!.querySelector('.validity-invalid')).toBeTruthy()
    expect(drawer.textContent).toContain('Cold start')
  })

  it('marks a test that is saved only on this computer', async () => {
    renderAt('/experiments/p1/c1/t1', { experiments: [{ ...existing, syncState: 'pending', version: 0 }] })

    expect(await screen.findByText('这台电脑已保存，等待同步')).toBeTruthy()
  })

  it.each([
    ['lock-busy', '这台电脑已保存。共享盘正被其他同事写入，稍后自动重试。'],
    ['shared-disconnected', '这台电脑已保存。共享盘未连接，连接后自动同步。'],
    ['version-conflict', '他人已先修改此记录，修改已保留在这台电脑，需要处理。'],
    ['forbidden', '你无权发布这项修改，已保留在这台电脑，需要处理。'],
  ])('explains why a queued change is waiting (%s)', async (code, text) => {
    renderAt('/experiments/p1/c1/t1', { experiments: [{ ...existing, syncState: code === 'lock-busy' || code === 'shared-disconnected' ? 'pending' : 'conflict', syncError: code }] })

    expect((await screen.findAllByText(text)).length).toBeGreaterThan(0)
  })

  it('explains a revoked computer apart from a busy share', async () => {
    renderAt('/experiments/p1/c1/t1', { experiments: [{ ...existing, syncState: 'blocked', syncError: 'device-not-approved' }] })

    expect((await screen.findAllByText('这台电脑已保存。此电脑尚未获得批准，暂时无法发布。')).length).toBeGreaterThan(0)
  })

  it('lets a registration that is still waiting to sync be corrected', async () => {
    renderAt('/experiments/p1/c1/t1', { experiments: [{ ...existing, syncState: 'pending', version: 0 }] })
    const user = userEvent.setup()

    const row = await screen.findByRole('button', { name: 'Cold start' })
    await waitFor(() => expect(window.getComputedStyle(row).pointerEvents).not.toBe('none'))
    await user.click(row)
    expect((await screen.findAllByRole('button', { name: /编\s?辑/ })).length).toBeGreaterThan(0)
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
    // UX-005 & FL-019 B: Closing the record drawer preserves the page and scroll position from when it was opened.
    expect(await screen.findByRole('button', { name: '2026-04-26' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '2026-04-01' })).toBeNull()
  })
  it('is translated in English', async () => {
    renderAt('/experiments/p1/c1/t1', { locale: 'en-US', experiments: [existing] })

    expect(await screen.findByRole('button', { name: 'New record' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Executing engineer' })).toBeTruthy()
  })
})
