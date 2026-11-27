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
  it('lists the tests of the chosen category and opens details', async () => {
    renderAt('/experiments/p1/c1', { experiments: [existing] })
    const user = userEvent.setup()

    await waitFor(async () => user.click(await screen.findByRole('button', { name: 'Cold start' })))

    const drawer = await screen.findByRole('dialog')
    expect(await within(drawer).findByText('LVSHCAMB1CE054249')).toBeTruthy()
    expect(await within(drawer).findByRole('link', { name: 'https://example.com/old' })).toBeTruthy()
    expect(await within(drawer).findByText('first run')).toBeTruthy()
  })

  it('opens a shared link at the matching test', async () => {
    renderAt('/experiments/p1/c1?test=e1', { experiments: [existing] })
    const drawer = await screen.findByRole('dialog')
    expect(await within(drawer).findByText('LVSHCAMB1CE054249')).toBeTruthy()
  })

  it('registers a test with the required fields and opens it', async () => {
    const api = renderAt('/experiments/p1/c1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '登记试验' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/试验名称/), 'Hot soak')
    await user.type(within(dialog).getByLabelText(/VIN/), ' lvshcamb1ce054249 ')
    await user.type(within(dialog).getByLabelText(/车型/), 'BYD Han')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    expect(await screen.findByRole('button', { name: 'Hot soak' })).toBeTruthy()
    expect(api.experiments[0]).toMatchObject({ name: 'Hot soak', vin: 'LVSHCAMB1CE054249', executorId: 'm1' })
  })

  it('asks for missing required fields before calling the service', async () => {
    const api = renderAt('/experiments/p1/c1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '登记试验' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    expect((await within(dialog).findAllByText('必填')).length).toBeGreaterThan(1)
    expect(api.experiments).toHaveLength(0)
  })

  it('shows the service\'s field error next to the field', async () => {
    renderAt('/experiments/p1/c1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '登记试验' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(/试验名称/), 'Hot soak')
    await user.type(within(dialog).getByLabelText(/VIN/), 'x')
    await user.type(within(dialog).getByLabelText(/车型/), 'BYD Han')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    expect(await within(dialog).findByText('该值无效。')).toBeTruthy()
  })

  it('lets the executing engineer judge validity', async () => {
    const api = renderAt('/experiments/p1/c1', { experiments: [{ ...existing }] })
    const user = userEvent.setup()

    await waitFor(async () => user.click(await screen.findByRole('button', { name: 'Cold start' })))
    const drawer = await screen.findByRole('dialog')
    await user.click(within(drawer).getByRole('radio', { name: '有效' }))
    await user.click(within(drawer).getByRole('button', { name: '保存有效性' }))

    expect((await screen.findAllByText('有效')).length).toBeGreaterThan(0)
    expect(api.experiments[0]).toMatchObject({ validity: 'valid', version: 2 })
  })

  it('shows neither edit nor judging to someone who is not involved', async () => {
    renderAt('/experiments/p1/c1', { experiments: [{ ...existing, executorId: 'm9', registeredBy: 'm9' }], team: { role: 'member' } })
    const user = userEvent.setup()

    await waitFor(async () => user.click(await screen.findByRole('button', { name: 'Cold start' })))
    const drawer = await screen.findByRole('dialog')

    expect(within(drawer).queryByRole('button', { name: '保存有效性' })).toBeNull()
    expect(within(drawer).queryByRole('button', { name: /编\s?辑/ })).toBeNull()
  })

  it('marks a test that is saved only on this computer', async () => {
    renderAt('/experiments/p1/c1', { experiments: [{ ...existing, syncState: 'pending', version: 0 }] })

    expect(await screen.findByText('本机已保存，等待同步')).toBeTruthy()
  })

  it('offers no registration in an archived category', async () => {
    renderAt('/experiments/p1/c1', { archivedCategory: true })

    await screen.findByRole('heading', { name: 'fighter' })
    expect(screen.queryByRole('button', { name: '登记试验' })).toBeNull()
  })

  it('filters by VIN or name after typing stops, shows the count, and clears', async () => {
    const other = { ...existing, id: 'e2', name: 'Hot soak', vin: 'ZZZ00000000000001' }
    const api = renderAt('/experiments/p1/c1', { experiments: [existing, other] })
    const user = userEvent.setup()

    expect(await screen.findByText('共 2 笔试验')).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: 'VIN 或试验名称' }), 'zzz')

    expect(await screen.findByText('共 1 笔试验')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cold start' })).toBeNull()
    expect(api.calls.some((c) => c.url.includes('q=zzz'))).toBe(true)

    await user.click(screen.getByRole('button', { name: '清除筛选' }))
    expect(await screen.findByText('共 2 笔试验')).toBeTruthy()
  })

  it('says when no test matches and offers to clear the filters', async () => {
    renderAt('/experiments/p1/c1', { experiments: [existing] })
    const user = userEvent.setup()

    await user.type(await screen.findByRole('textbox', { name: 'VIN 或试验名称' }), 'nothing-like-this')

    expect(await screen.findByText('没有符合筛选条件的试验。')).toBeTruthy()
    expect(screen.getByRole('button', { name: '清除筛选' })).toBeTruthy()
  })

  it('pages through long result lists from the service', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...existing, id: `e${i}`, name: `Run ${String(i).padStart(2, '0')}` }))
    const api = renderAt('/experiments/p1/c1', { experiments: many })
    const user = userEvent.setup()

    expect(await screen.findByText('共 30 笔试验')).toBeTruthy()
    await user.click(await screen.findByText('2', { selector: '.ant-pagination-item a' }))

    expect(await screen.findByRole('button', { name: 'Run 25' })).toBeTruthy()
    expect(api.calls.some((c) => c.url.includes('page=2'))).toBe(true)
  })
  it('is translated in English', async () => {
    renderAt('/experiments/p1/c1', { locale: 'en-US', experiments: [existing] })

    expect(await screen.findByRole('button', { name: 'Register test' })).toBeTruthy()
    expect(screen.getByText('Executing engineer')).toBeTruthy()
  })
})
