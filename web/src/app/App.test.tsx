import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../i18n/messages.ts'
import { defaultProjects, installFakeApi } from '../test/fakeApi.ts'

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

describe('Workspace shell', () => {
  it.each(['en-US', 'zh-CN'] as const)(
    'offers one project navigation model and account settings in %s',
    async (locale) => {
      mount('/overview', locale)
      const user = userEvent.setup()
      await screen.findByRole('heading', { name: locale === 'en-US' ? 'Overview' : '概览' })
      await screen.findByRole('link', { name: 'byd01' })
      const sidebar = within(document.querySelector('aside')!)
      expect(sidebar.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/overview', '/experiments/p1', '/board', '/reports', '/team'])
      expect(screen.queryByText(/Favorites|Recent projects|收藏|最近项目/)).toBeNull()
      expect(document.querySelector('header time')?.textContent).toMatch(/^\d{4}\.\d{2}\.\d{2}$/)
      expect(sidebar.getByRole('link', { name: locale === 'en-US' ? 'Team management' : '团队管理' })).toBeTruthy()
      await user.click(screen.getByRole('button', { name: locale === 'en-US' ? 'Settings' : '设置' }))
      await user.click(await screen.findByRole('tab', { name: locale === 'en-US' ? 'Personal account' : '个人账户' }))
      await user.click(await screen.findByRole('button', { name: locale === 'en-US' ? 'Sign out' : '退出登录' }))
      expect(await screen.findByRole('button', { name: locale === 'en-US' ? 'Sign in' : /登\s?录/ })).toBeTruthy()
    },
  )
  it('hides Team management for members and reuses the shared folder dialog', async () => {
    mount('/experiments/p1', 'en-US', 'member')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('group', { name: 'Personal account' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Team management' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Shared drive' })).toBeNull()
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    await user.click(await screen.findByRole('tab', { name: 'Shared drive' }))
    expect(await within(await screen.findByRole('dialog')).findByText('Z:\\TDM')).toBeTruthy()
    expect(document.querySelector('header')?.textContent).toContain('byd01')
  })
  it('creates a described project while its group is collapsed', async () => {
    mount('/overview')
    const user = userEvent.setup()
    await screen.findByRole('link', { name: 'byd01' })
    const sidebar = within(document.querySelector('aside')!)
    const projects = await sidebar.findByRole('button', { name: 'Projects' })
    await user.click(projects)
    expect(projects.getAttribute('aria-expanded')).toBe('true')
    await user.click(projects)
    expect(projects.getAttribute('aria-expanded')).toBe('false')
    await user.pointer({ target: projects, keys: '[MouseRight]' })
    await user.click(await screen.findByRole('menuitem', { name: 'New project' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByRole('textbox', { name: /^Name$/ }), 'New workspace')
    await user.type(within(dialog).getByRole('textbox', { name: 'Project description (optional)' }), 'Winter calibration')
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))
    expect(await screen.findByRole('heading', { name: 'New workspace' })).toBeTruthy()
    expect(screen.getByText('Winter calibration')).toBeTruthy()
  })
  it.each(['/experiments/p1/c1/t1?test=e1', '/experiments/p1/c1?test=e1', '/resources/p1/records?record=e1'])(
    'resolves old record links at %s into Test records',
    async (path) => {
      mount(path)
      expect(await within(await screen.findByRole('dialog')).findByText('A1')).toBeTruthy()
      expect(screen.queryByText('fighter')).toBeNull()
      expect(screen.getByRole('heading', { name: 'byd01' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'New record' })).toBeTruthy()
    },
  )
  it('does not expose removed ledger workflows and preserves archive reads', async () => {
    mount('/experiments/p1', 'en-US', 'admin', true)
    expect(await screen.findByRole('button', { name: 'New record' })).toHaveProperty('disabled', true)
    expect(
      screen.queryByText(/Import Excel|Export Excel|Consistency check|More filters|New category|New test/),
    ).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Cold start' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(within(dialog).queryByLabelText('Add files')).toBeNull()
    expect(within(dialog).getByRole('radio', { name: 'Record history' })).toBeTruthy()
  })
  it('preserves scroll position when switching between Test records and Project files in the same project', async () => {
    const user = userEvent.setup()
    mount('/experiments/p1', 'en-US')
    expect(await screen.findByRole('button', { name: 'New record' })).toBeTruthy()
    const scroller = document.scrollingElement ?? document.documentElement
    scroller.scrollTop = 120
    await user.click(screen.getByRole('radio', { name: 'Project files' }))
    expect(await screen.findByRole('button', { name: 'New folder' })).toBeTruthy()
    expect(scroller.scrollTop).toBe(120)
    await user.click(screen.getByRole('radio', { name: 'Test records' }))
    expect(await screen.findByRole('button', { name: 'New record' })).toBeTruthy()
    expect(scroller.scrollTop).toBe(120)
  })
})


describe('Workspace replacement boundaries', () => {
  const cases = (['en-US', 'zh-CN'] as const).flatMap(locale =>
    (['admin', 'member'] as const).flatMap(role =>
      (['experiments', 'resources'] as const).map(section => ({ locale, role, section }))))
  it.each(cases)('has one search and only canonical navigation in $section for $role / $locale', async ({ locale, role, section }) => {
    mount('/' + section + '/p1', locale, role)
    await screen.findByRole('heading', { level: 1, name: 'byd01' })
    await waitFor(() => {
      expect(screen.getByRole('searchbox', { name: locale === 'en-US' ? 'Search this project' : '在项目中搜索' })).toBeTruthy()
      expect(screen.getAllByRole('searchbox')).toHaveLength(1)
    })
    const sidebar = within(document.querySelector('aside')!)
    await waitFor(() => expect(sidebar.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['/overview', `/${section}/p1`, '/board', '/reports', ...(role === 'admin' ? ['/team'] : [])]))
    const retired = /^(Import Excel|Export Excel|Consistency check|More filters|New category|New subcategory|New test|Move folder|Organization history|Favorites|Recent projects|Test Ledger|Project Resources|导入 Excel|一致性检查|更多筛选|新建分类|新建子分类|新建试验|移动文件夹|组织历史|收藏|最近项目|试验台账|项目资源)$/
    expect(screen.queryAllByRole('region', { name: /^(Test Ledger|试验台账)$/ })).toHaveLength(0)
    expect(screen.queryAllByRole('button', { name: retired })).toHaveLength(0)
    expect(screen.queryAllByRole('link', { name: retired })).toHaveLength(0)
    await userEvent.setup().click(screen.getByRole('button', { name: locale === 'en-US' ? 'Settings' : '设置' }))
    await userEvent.setup().click(await screen.findByRole('tab', { name: locale === 'en-US' ? 'Personal account' : '个人账户' }))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByRole('tab', { selected: true }).textContent).toBe(locale === 'en-US' ? 'Personal account' : '个人账户')
    expect(dialog.getByRole('button', { name: locale === 'en-US' ? 'Sign out' : '退出登录' })).toBeTruthy()
    expect(dialog.queryByRole('button', { name: /Change password|修改密码/ })).toBeNull()
  })
  it.each(['/experiments/p1/import', '/experiments/p1/c1/t1/import', '/experiments/p1/c1/t1'])('resolves the old page %s without reviving its controls', async path => {
    mount(path)
    expect(await screen.findByRole('button', { name: 'New record' })).toBeTruthy()
    await waitFor(() => expect(screen.getAllByRole('searchbox')).toHaveLength(1))
    expect(screen.queryAllByRole('button', { name: /^(Import Excel|New category|New test)$/ })).toHaveLength(0)
    expect(screen.queryByText('fighter')).toBeNull()
  })
})



it.each([['en-US', 'New record', 'Test records'], ['zh-CN', '新建登记', '试验登记']] as const)(
  'names the registration drawer from the current workspace in %s', async (locale, action, context) => {
    mount('/experiments/p1', locale)
    await userEvent.setup().click(await screen.findByRole('button', { name: action }))
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByText(context, { exact: true })).toBeTruthy()
    expect(within(drawer).queryByText(/^(Test Ledger|试验台账)$/)).toBeNull()
  })
