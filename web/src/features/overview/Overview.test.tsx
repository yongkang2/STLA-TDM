import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActivityItem } from '../../api/overview.ts'
import { App } from '../../app/App.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey, type Locale } from '../../i18n/messages.ts'
import { defaultProjects, installFakeApi } from '../../test/fakeApi.ts'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 2, 9, 0))
})

afterEach(() => {
  cleanup()
  document.body.querySelectorAll('.ant-select-dropdown').forEach((node) => node.remove())
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const item = (id: string, kind: ActivityItem['kind'], at: Date, extra: Partial<ActivityItem> = {}): ActivityItem => ({
  id, kind, at: at.toISOString(), projectId: 'p1', projectName: 'byd01', actorId: 'm1', actorName: 'Ada',
  recordId: 'r1', recordName: 'Cold start', vin: 'A1', validity: null, fields: [], uploadItemId: null, uploadName: null,
  parentKind: null, folderId: null, folderName: null, ...extra,
})

const activity = (): ActivityItem[] => [
  item('a1', 'registered', new Date(2026, 11, 2, 10, 30)),
  item('a2', 'uploaded', new Date(2026, 11, 2, 11, 0), { uploadItemId: 'u1', uploadName: 'run.bin', parentKind: 'experiment' }),
  item('a3', 'uploaded', new Date(2026, 11, 2, 12, 0), { recordId: null, recordName: null, vin: null, uploadItemId: 'u2', uploadName: 'manual.pdf', parentKind: 'folder', folderId: 'f1', folderName: 'instructions' }),
  item('a4', 'validity', new Date(2026, 11, 3, 8, 0), { validity: 'valid' }),
  item('a5', 'edited', new Date(2026, 10, 15, 8, 0), { fields: ['comment'] }),
  item('a6', 'registered', new Date(2026, 11, 2, 15, 0), { projectId: 'p2', projectName: 'STLA_m', recordId: 'r2', recordName: 'Hot soak', vin: 'B2' }),
]

function renderAt(path: string, options: { locale?: Locale; items?: ActivityItem[] } = {}) {
  localStorage.setItem(localeStorageKey, options.locale ?? 'en-US')
  const projects = [...defaultProjects(), { ...defaultProjects()[0]!, id: 'p2', name: 'STLA_m', directoryName: 'STLA_m' }]
  const api = installFakeApi({ signedInAs: 'ada', projects, activity: options.items ?? activity() })
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

const dayButton = (label: string) => screen.findByRole('button', { name: label })
const feed = () => screen.getByRole('region', { name: 'Daily activity' })

describe('Overview', () => {
  it('is the workspace entry and leads with the real month calendar and the selected day without project cards', async () => {
    renderAt('/')

    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeTruthy()
    const today = await dayButton('2026-12-02, 4 changes')
    expect(today.getAttribute('aria-pressed')).toBe('true')
    expect(today.getAttribute('aria-current')).toBe('date')
    expect(screen.getByRole('button', { name: '2026-12-03, 1 changes' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '2026-12-01, 0 changes' })).toBeTruthy()
    const entries = within(feed()).getAllByRole('link')
    expect(entries.map((link) => link.textContent)).toEqual([
      expect.stringContaining('STLA_m'),
      expect.stringContaining('manual.pdf'),
      expect.stringContaining('run.bin'),
      expect.stringContaining('Cold start'),
    ])
    expect(screen.queryByRole('region', { name: 'Projects' })).toBeNull()
  })

  it('opens the associated record, original or folder from an activity item, and opens Projects cards from the sidebar', async () => {
    renderAt('/overview')
    const user = userEvent.setup()
    await dayButton('2026-12-02, 4 changes')

    const hrefs = within(feed()).getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(hrefs).toEqual(['/experiments/p2?test=r2', '/resources/p1/f1', '/experiments/p1?test=r1', '/experiments/p1?test=r1'])

    await user.click(screen.getByRole('button', { name: 'Projects' }))
    const cards = within(await screen.findByRole('region', { name: 'Projects' })).getAllByRole('link')
    expect(cards.map((link) => link.getAttribute('href'))).toEqual(['/experiments/p1', '/experiments/p2'])

    await user.click(cards[0]!)
    expect(await screen.findByRole('heading', { name: 'byd01' })).toBeTruthy()
  })

  it('selects another day and another month and asks the service for exactly that window', async () => {
    const api = renderAt('/')
    const user = userEvent.setup()
    await dayButton('2026-12-02, 4 changes')

    await user.click(screen.getByRole('button', { name: '2026-12-03, 1 changes' }))
    expect(within(feed()).getAllByRole('link')).toHaveLength(1)
    expect(within(feed()).getByText(/Validity changed/)).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeTruthy()
    expect(await dayButton('2026-11-15, 1 changes')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: '2026-11-15, 1 changes' }))
    expect(within(feed()).getByText(/Edited/)).toBeTruthy()
    const requests = api.calls.filter((call) => call.url.startsWith('/api/overview/activity'))
    const last = new URLSearchParams(requests.at(-1)!.url.split('?')[1])
    expect(new Date(last.get('from')!).getTime()).toBeLessThanOrEqual(new Date(2026, 10, 1).getTime())
    expect(new Date(last.get('to')!).getTime()).toBeGreaterThanOrEqual(new Date(2026, 11, 1).getTime())

    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(await screen.findByRole('heading', { name: 'December 2026' })).toBeTruthy()
  })

  it('filters daily activity by project', async () => {
    const api = renderAt('/')
    const user = userEvent.setup()
    await dayButton('2026-12-02, 4 changes')

    await user.click(screen.getByRole('combobox', { name: 'Project' }))
    await user.click(await screen.findByTitle('STLA_m'))

    expect(await dayButton('2026-12-02, 1 changes')).toBeTruthy()
    expect(within(feed()).getAllByRole('link')).toHaveLength(1)
    expect(api.calls.at(-1)!.url).toContain('projectId=p2')
  })

  it('moves the selected day with the arrow keys and shows an empty day without sample data', async () => {
    renderAt('/')
    const user = userEvent.setup()
    const today = await dayButton('2026-12-02, 4 changes')

    today.focus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('2026-12-04, 0 changes')
    expect(within(feed()).queryAllByRole('link')).toHaveLength(0)
    expect(within(feed()).getByText('No changes on this day')).toBeTruthy()
    await user.keyboard('{ArrowUp}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('2026-11-27, 0 changes')
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeTruthy()
  })

  it('keeps day cells free of tooltips, and moves by Home, End, PageUp and PageDown (VD-102, VD-104)', async () => {
    renderAt('/')
    const user = userEvent.setup()
    const today = await dayButton('2026-12-02, 4 changes')

    expect(today.hasAttribute('title')).toBe(false)
    expect(document.querySelectorAll('.calendar-day[title], .calendar-day [title]')).toHaveLength(0)
    const tabStops = document.querySelectorAll('.calendar-day[tabindex="0"]')
    expect(tabStops).toHaveLength(1)
    expect(tabStops[0]).toBe(today)

    today.focus()
    await user.keyboard('{End}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('2026-12-31, 0 changes')
    await user.keyboard('{Home}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('2026-12-01, 0 changes')
    await user.keyboard('{PageUp}')
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeTruthy()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('2026-11-01, 0 changes')
    await user.keyboard('{PageDown}{PageDown}')
    expect(await screen.findByRole('heading', { name: 'January 2027' })).toBeTruthy()
  })

  it('selects a year and month directly without a monthly summary', async () => {
    renderAt('/')
    const user = userEvent.setup()
    const title = await screen.findByRole('button', { name: 'December 2026' })
    expect(screen.queryByText(/changes this month/)).toBeNull()
    await user.click(title)
    await user.click(title)
    await user.click(screen.getByRole('button', { name: '2027' }))
    await user.click(screen.getByRole('button', { name: 'Feb' }))
    expect(await screen.findByRole('heading', { name: 'February 2027' })).toBeTruthy()
    expect(await dayButton('2027-02-01, 0 changes')).toBeTruthy()
  })

  it('says so when the activity cannot be read, and retries', async () => {
    const api = renderAt('/')
    const user = userEvent.setup()
    await dayButton('2026-12-02, 4 changes')
    const real = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) =>
      url.startsWith('/api/overview/activity') ? Promise.resolve(Response.json({ code: 'unavailable', message: 'x' }, { status: 503 })) : real(url, init)))

    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    vi.stubGlobal('fetch', real)
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(api.calls.some((call) => call.url.startsWith('/api/overview/activity'))).toBe(true)
  })

  it('follows the chosen language', async () => {
    renderAt('/', { locale: 'zh-CN' })

    expect(await screen.findByRole('heading', { name: '概览' })).toBeTruthy()
    expect(await dayButton('2026-12-02，4 项变更')).toBeTruthy()
    expect(screen.getByRole('heading', { name: '2026年12月' })).toBeTruthy()
    expect(screen.getByRole('region', { name: '当日操作' })).toBeTruthy()
  })
})

describe('Selected overview shell', () => {
  it('shows STLA-TDM in the toolbar, the wordmark once in the sidebar, and no avatar or comparison bar', async () => {
    renderAt('/')
    await screen.findByRole('heading', { name: 'Overview' })

    const toolbar = document.querySelector('header')!
    expect(within(toolbar).getByText('STLA-TDM')).toBeTruthy()
    expect(within(toolbar).queryByRole('img')).toBeNull()
    expect(screen.queryByText('Workspace')).toBeNull()
    expect(document.querySelector('.avatar, .comparison-bar')).toBeNull()
    expect(within(document.querySelector('aside')!).getAllByRole('img', { name: 'Stellantis' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBe('page')
  })

  it('opens the Projects index on first click and collapses and expands the project group on repeat clicks', async () => {
    renderAt('/')
    const user = userEvent.setup()
    const group = await screen.findByRole('button', { name: 'Projects' })
    const sidebar = within(document.querySelector('aside')!)

    expect(group.getAttribute('aria-expanded')).toBe('true')
    expect(sidebar.getByRole('link', { name: 'byd01' })).toBeTruthy()
    expect(sidebar.getByRole('region', { name: 'Project list' }).getAttribute('tabindex')).toBe('0')
    expect(sidebar.queryByRole('button', { name: 'New project' })).toBeNull()
    await user.click(group)
    expect(await screen.findByRole('heading', { name: /^Projects/ })).toBeTruthy()
    expect(group.getAttribute('aria-current')).toBe('page')
    expect(group.parentElement?.dataset.navActive).toBe('true')
    expect(group.getAttribute('aria-expanded')).toBe('true')
    await user.click(group)
    expect(group.getAttribute('aria-expanded')).toBe('false')
    expect(sidebar.queryByRole('link', { name: 'byd01' })).toBeNull()
    expect(sidebar.queryByRole('button', { name: 'New project' })).toBeNull()
    await user.click(group)
    expect(sidebar.getByRole('link', { name: 'STLA_m' })).toBeTruthy()
  })
})
