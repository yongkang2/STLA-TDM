import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Modal } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey, type Locale } from '../../i18n/messages.ts'
import { defaultProjects, installFakeApi, type FakeProject, type FakeTeam } from '../../test/fakeApi.ts'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  Modal.destroyAll()
  cleanup()
  document.body.querySelectorAll('.ant-modal-root, .ant-modal-wrap, .ant-modal-mask, .ant-dropdown').forEach((node) => node.remove())
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function renderAt(path: string, options: { projects?: FakeProject[]; team?: Partial<FakeTeam>; locale?: Locale } = {}) {
  localStorage.setItem(localeStorageKey, options.locale ?? 'zh-CN')
  const api = installFakeApi({ signedInAs: 'ada', ...(options.projects ? { projects: options.projects } : {}), ...(options.team ? { team: options.team } : {}) })
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

describe('Vehicles and categories', () => {
  it('opens the first vehicle and shows its category tree', async () => {
    renderAt('/experiments')

    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
    expect(await screen.findByText('challenger')).toBeTruthy()
    expect(screen.getByText('2026 winter')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Cold start' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '新增记录' })).toBeNull()
  })

  it('shows the path of a nested category and opens it from the tree', async () => {
    renderAt('/experiments')
    const user = userEvent.setup()

    await user.click(await screen.findByText('2026 winter'))

    expect(await screen.findByRole('heading', { name: '2026 winter' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'byd01' })).toBeTruthy()
  })

  it('asks to create the first vehicle when there are none', async () => {
    renderAt('/experiments', { projects: [] })

    expect(await screen.findByText(/新建项目后可添加试验/)).toBeTruthy()
  })

  it('creates a vehicle and opens it', async () => {
    const api = renderAt('/experiments')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '新建项目' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('名称'), 'link08')
    await user.click(within(dialog).getByRole('button', { name: /创\s?建/ }))

    expect(await screen.findByRole('heading', { name: 'link08' })).toBeTruthy()
    expect(api.projects.map((p) => p.name)).toContain('link08')
  })

  it('explains a name Windows would refuse and a duplicate next to the field', async () => {
    renderAt('/experiments')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '新建项目' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('名称'), 'a|b')
    await user.click(within(dialog).getByRole('button', { name: /创\s?建/ }))
    expect(await within(dialog).findByText('该名称不能用作共享盘上的目录名。')).toBeTruthy()

    await user.clear(within(dialog).getByLabelText('名称'))
    await user.type(within(dialog).getByLabelText('名称'), 'BYD01')
    await user.click(within(dialog).getByRole('button', { name: /创\s?建/ }))
    expect(await within(dialog).findByText('同一位置已有同名项。请改名或取消。')).toBeTruthy()
  })

  it('opens a test from the project and only then offers record registration', async () => {
    renderAt('/experiments/p1')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('link', { name: 'Cold start' }))
    expect(await screen.findByRole('heading', { name: 'Cold start' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '新增记录' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '新建子分类' })).toBeNull()
  })

  it('opens a draft-only test without offering new record registration', async () => {
    const projects = defaultProjects()
    projects[0]!.tests!.push({ id: 'draft-test', categoryId: 'c1', name: 'Saved offline', pendingOnly: true })
    renderAt('/experiments/p1', { projects })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('link', { name: 'Saved offline' }))
    expect(await screen.findByRole('heading', { name: 'Saved offline' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '新增记录' })).toBeNull()
  })

  it('can create a leaf category from the new test form and select it', async () => {
    const api = renderAt('/experiments/p1')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '新建试验' }))
    const testForm = await screen.findByRole('dialog')
    await user.type(within(testForm).getByLabelText('试验名称'), 'Thermal validation')
    await user.click(within(testForm).getByRole('button', { name: '新建分类' }))
    await user.type(await screen.findByLabelText('名称', { exact: true }), 'Heat management')
    const input = screen.getByLabelText('名称', { exact: true })
    const categoryForm = input.closest<HTMLElement>('[role=dialog]')!
    await user.click(within(categoryForm).getByRole('button', { name: /创\s?建/ }))
    await waitFor(async () => user.click(within(testForm).getByRole('button', { name: /创\s?建/ })))
    expect(await screen.findByRole('heading', { name: 'Thermal validation' })).toBeTruthy()
    const category = api.projects[0]?.categories.find((item) => item.name === 'Heat management')
    expect(api.projects[0]?.tests).toContainEqual(expect.objectContaining({ name: 'Thermal validation', categoryId: category?.id }))
  })

  it('creates a subcategory under the selected category', async () => {
    const api = renderAt('/experiments/p1/c2')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: '新建子分类' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('名称'), 'spring')
    await user.click(within(dialog).getByRole('button', { name: /创\s?建/ }))

    expect(await screen.findByRole('heading', { name: 'spring' })).toBeTruthy()
    expect(api.projects[0]?.categories.find((c) => c.name === 'spring')?.parentId).toBe('c2')
  })

  it('lets an administrator rename a vehicle and keeps its folder name', async () => {
    const api = renderAt('/experiments/p1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: /管\s?理/ }))
    await user.click(await screen.findByText('重命名项目'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/共享盘上的目录名保持不变/)).toBeTruthy()
    await user.clear(within(dialog).getByLabelText('名称'))
    await user.type(within(dialog).getByLabelText('名称'), 'BYD 01')
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))

    expect(await screen.findByRole('heading', { name: 'BYD 01' })).toBeTruthy()
    expect(api.projects[0]?.directoryName).toBe('byd01')
  })

  it('hides archived vehicles until asked, and offers no management to regular members', async () => {
    const projects = defaultProjects()
    projects.push({ ...defaultProjects()[0]!, id: 'p2', name: 'old-model', directoryName: 'old-model', archived: true })
    renderAt('/experiments', { projects, team: { state: 'approved', role: 'member' } })
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: 'byd01' })
    expect(screen.queryByRole('button', { name: /管\s?理/ })).toBeNull()
    await user.click(screen.getByRole('combobox', { name: '项目' }))
    expect(screen.queryByText(/old-model/)).toBeNull()
    await user.click(screen.getByRole('switch', { name: '显示已归档' }))
    await user.click(screen.getByRole('combobox', { name: '项目' }))
    expect((await screen.findAllByText(/old-model · 已归档/)).length).toBeGreaterThan(0)
  })

  it('lists resource folders under Project Resources', async () => {
    renderAt('/resources')

    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
    expect(within(screen.getByRole('navigation', { name: '项目文件夹' })).getByRole('link', { name: 'instructions' })).toBeTruthy()
    expect(within(screen.getByRole('main')).getByRole('button', { name: '新建文件夹' })).toBeTruthy()
  })

  it('shows the catalog in English', async () => {
    renderAt('/experiments', { locale: 'en-US' })

    expect(await screen.findByRole('button', { name: 'New project' })).toBeTruthy()
    expect(screen.getByText('Show archived')).toBeTruthy()
  })
})
