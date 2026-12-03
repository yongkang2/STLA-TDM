import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { localeStorageKey, type Locale } from '../i18n/messages.ts'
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

function renderAt(path: string, locale: Locale) {
  localStorage.setItem(localeStorageKey, locale)
  const projects = [...defaultProjects(), { ...defaultProjects()[0]!, id: 'p2', name: 'STLA_m', directoryName: 'STLA_m' }]
  const api = installFakeApi({ signedInAs: 'ada', projects })
  render(<I18nProvider><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></I18nProvider>)
  return api
}

describe('Project workspace navigation', () => {
  it.each(['en-US', 'zh-CN'] as const)('keeps project registration and files reachable without the sidebar in %s', async (locale) => {
    renderAt('/experiments/p2', locale)
    const user = userEvent.setup()
    const english = locale === 'en-US'
    await screen.findByRole('heading', { name: 'STLA_m' })
    await user.click(screen.getByRole('button', { name: english ? 'Hide sidebar' : '隐藏侧栏' }))
    expect(screen.getByRole('button', { name: english ? 'Show sidebar' : '显示侧栏' }).getAttribute('aria-expanded')).toBe('false')
    const projectNav = () => within(screen.getByRole('main')).getByRole('navigation', { name: english ? 'Project workspace' : '项目工作区' })
    const registration = () => within(projectNav()).getByRole('link', { name: english ? 'Test registration' : '试验登记' })
    const files = () => within(projectNav()).getByRole('link', { name: english ? 'Project files' : '项目文件' })
    expect(registration().getAttribute('href')).toBe('/experiments/p2')
    expect(registration().getAttribute('aria-current')).toBe('page')
    expect(files().getAttribute('href')).toBe('/resources/p2')
    await user.click(files())
    expect(await within(screen.getByRole('main')).findByRole('button', { name: english ? 'New folder' : '新建文件夹' })).toBeTruthy()
    expect(files().getAttribute('aria-current')).toBe('page')
    expect(registration().getAttribute('aria-current')).toBeNull()
    registration().focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('button', { name: english ? 'Add record' : '新增记录' })).toBeTruthy()
    expect(registration().getAttribute('aria-current')).toBe('page')
  })
})


describe('Drawer language switching', () => {
  it('changes language inside a partially completed registration without losing values or focus', async () => {
    const api = renderAt('/experiments/p2', 'zh-CN')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '新增记录' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('车辆标识'), 'A1')
    await user.type(within(dialog).getByLabelText('试验名称'), '冷启动 test')
    await user.type(within(dialog).getByLabelText('Comment'), 'Preserve this draft 原文')
    const toggle = within(dialog).getByRole('button', { name: '切换语言：English' })
    await user.click(toggle)
    expect((within(dialog).getByLabelText('Vehicle identifier') as HTMLInputElement).value).toBe('A1')
    expect((within(dialog).getByLabelText('Test name') as HTMLInputElement).value).toBe('冷启动 test')
    expect((within(dialog).getByLabelText('Comment') as HTMLTextAreaElement).value).toBe('Preserve this draft 原文')
    expect(document.activeElement).toBe(toggle)
    expect(within(dialog).getByRole('button', { name: 'Switch language: 中文' })).toBe(toggle)
    await user.keyboard('{Enter}')
    expect((within(dialog).getByLabelText('车辆标识') as HTMLInputElement).value).toBe('A1')
    expect((within(dialog).getByLabelText('试验名称') as HTMLInputElement).value).toBe('冷启动 test')
    expect(document.activeElement).toBe(toggle)
    await waitFor(() => expect(api.accounts[0]?.preferredLocale).toBe('zh-CN'))
    await user.click(within(dialog).getByRole('button', { name: /保\s?存/ }))
    expect(await screen.findByText('已保存并发布到共享盘')).toBeTruthy()
    expect(api.experiments).toEqual([expect.objectContaining({ projectId: 'p2', vin: 'A1', name: '冷启动 test', comment: 'Preserve this draft 原文' })])
  })
})
