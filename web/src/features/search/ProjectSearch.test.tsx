import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../i18n/messages.ts'
import { installFakeApi } from '../../test/fakeApi.ts'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  document.body.querySelectorAll('.ant-drawer, .ant-popover').forEach((node) => node.remove())
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const record = (id: string, vin: string, name: string) => ({
  id, projectId: 'p1', categoryId: '', name, testDate: '2026-03-11', vin,
  vehicleModel: '', executorId: '', executorName: '', registeredBy: 'm1', registeredByName: 'Ada',
  createdAt: '2026-03-11T08:00:00Z', updatedAt: '2026-03-11T08:00:00Z', validity: 'pending', batteryConfig: null, comment: null,
  dataset: null, legacyUrl: null, version: 1, syncState: 'synced', syncError: null, attachmentCount: 0,
})

const stored = (itemId: string, experimentId: string, rootName: string, folder = false) => ({
  itemId, projectId: 'p1', experimentId, kind: 'file' as const, rootName, comment: null,
  entries: new Map<string, { kind: string; size: number }>([['', { kind: 'file', size: 3 }]]), published: true, folder,
})

function renderAt(path: string, locale: 'en-US' | 'zh-CN' = 'en-US', records = [record('e1', 'A1', 'Cold start'), record('e2', 'B2', 'Hot soak')]) {
  localStorage.setItem(localeStorageKey, locale)
  const api = installFakeApi({ signedInAs: 'ada', experiments: records })
  api.uploads.push(stored('u1', 'e1', 'A1 trace.7z'), stored('u2', 'f1', 'A1 wiring.pdf', true), stored('u3', 'e2', 'other.7z'))
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

const searchCalls = (api: ReturnType<typeof installFakeApi>) => api.calls.filter((call) => call.url.includes('/search?'))

describe('Project search', () => {
  it('shows grouped Test records and Project files for a query and opens a record in its context', async () => {
    renderAt('/experiments/p1')
    const user = userEvent.setup()

    await user.type(await screen.findByRole('searchbox', { name: 'Search this project' }), 'A1{Enter}')

    const records = await screen.findByRole('region', { name: 'Test records' })
    expect(within(records).getByRole('link', { name: /A1 · Cold start/ })).toBeTruthy()
    expect(within(records).queryByText(/B2/)).toBeNull()
    const files = screen.getByRole('region', { name: 'Project files' })
    const recordFile = within(files).getAllByRole('listitem').find((li) => li.textContent?.startsWith('A1 trace.7z'))!
    expect(within(recordFile).getByText(/A1 · Cold start/)).toBeTruthy()
    const folderFile = within(files).getAllByRole('listitem').find((li) => li.textContent?.startsWith('A1 wiring.pdf'))!
    expect(within(folderFile).getByRole('link', { name: 'instructions' }).getAttribute('href')).toBe('/resources/p1/f1')
    expect(within(files).queryByText('other.7z')).toBeNull()

    await user.click(within(records).getByRole('link', { name: /A1 · Cold start/ }))
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByText('Cold start', { exact: true })).toBeTruthy()
    expect(within(drawer).getByText('A1', { exact: true })).toBeTruthy()
    await user.click(within(drawer).getByRole('button', { name: /close/i }))
    expect(await screen.findByRole('region', { name: 'Test records' })).toBeTruthy()
    expect((screen.getByRole('searchbox', { name: 'Search this project' }) as HTMLInputElement).value).toBe('A1')
  })

  it('shows localized group names in Chinese', async () => {
    renderAt('/search/p1?q=A1', 'zh-CN')

    expect(await screen.findByRole('region', { name: '试验记录' })).toBeTruthy()
    expect(screen.getByRole('region', { name: '项目文件' })).toBeTruthy()
    expect(screen.getByRole('searchbox', { name: '在项目中搜索' })).toBeTruthy()
  })

  it('debounces typing, submits on Enter, and waits out IME composition', async () => {
    const api = renderAt('/experiments/p1')
    const user = userEvent.setup()
    const box = await screen.findByRole('searchbox', { name: 'Search this project' })

    fireEvent.compositionStart(box)
    fireEvent.change(box, { target: { value: 'A' } })
    await new Promise((resolve) => setTimeout(resolve, 450))
    expect(searchCalls(api)).toHaveLength(0)

    fireEvent.compositionEnd(box, { data: 'A1' })
    fireEvent.change(box, { target: { value: 'A1' } })
    expect(searchCalls(api)).toHaveLength(0)
    await waitFor(() => expect(searchCalls(api)).toHaveLength(1), { timeout: 2000 })

    await user.clear(box)
    await user.type(box, 'B2{Enter}')
    expect(await screen.findByRole('link', { name: /B2 · Hot soak/ })).toBeTruthy()
  })

  it('distinguishes no matches, clears with the keyboard, and returns to where the search began', async () => {
    renderAt('/experiments/p1')
    const user = userEvent.setup()

    await user.type(await screen.findByRole('searchbox', { name: 'Search this project' }), 'zzz{Enter}')
    expect(await screen.findByText('No test records or project files match “zzz”. Try a different keyword.')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull())
    expect(await screen.findByRole('button', { name: 'New record' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'byd01' })).toBeTruthy()
    expect((screen.getByRole('searchbox', { name: 'Search this project' }) as HTMLInputElement).value).toBe('')
  })

  it('pages each group on its own and keeps the other group in place', async () => {
    const many = Array.from({ length: 12 }, (_, index) => record(`r${index}`, `VIN${String(index).padStart(2, '0')}`, 'Sweep'))
    const api = renderAt('/search/p1?q=VIN', 'en-US', many)
    const user = userEvent.setup()

    const records = await screen.findByRole('region', { name: 'Test records' })
    expect(within(records).getByText('12 matches')).toBeTruthy()
    await user.click(within(records).getByText('2', { selector: 'a' }))

    expect(await within(records).findByRole('link', { name: /VIN10/ })).toBeTruthy()
    expect(searchCalls(api).at(-1)?.url).toContain('recordPage=2')
    expect(searchCalls(api).at(-1)?.url).toContain('filePage=1')
  })

  it('reports a failed search and retries it', async () => {
    const api = renderAt('/search/p1?q=A1')
    await screen.findByRole('region', { name: 'Test records' })
    const original = globalThis.fetch
    let failing = true
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
      failing && String(input).includes('/search?')
        ? Promise.resolve(Response.json({ code: 'lock-busy', message: 'busy' }, { status: 409 }))
        : original(input, init))
    const user = userEvent.setup()

    await user.type(screen.getByRole('searchbox', { name: 'Search this project' }), '0{Enter}')
    const alert = await screen.findByRole('alert')
    failing = false
    await user.click(within(alert).getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('No test records or project files match “A10”. Try a different keyword.')).toBeTruthy()
    expect(searchCalls(api).length).toBeGreaterThan(0)
  })

  it('names the project, marks matched terms, and filters the results with counts (VD-086, VD-088, VD-089)', async () => {
    renderAt('/search/p1?q=a1')
    const user = userEvent.setup()

    await screen.findByRole('region', { name: 'Test records' })
    expect(screen.getByRole('searchbox', { name: 'Search this project' }).getAttribute('placeholder')).toBe('Search in byd01')
    expect(screen.getByText(/Searching in byd01 · 3 matches/)).toBeTruthy()
    const marks = [...document.querySelectorAll('.search-results mark')]
    expect(marks.length).toBeGreaterThan(0)
    expect(marks.every((mark) => mark.textContent?.toLowerCase() === 'a1')).toBe(true)

    expect(screen.getByText('1 match')).toBeTruthy()
    const filter = screen.getByRole('radiogroup', { name: 'Show' })
    expect(within(filter).getByRole('radio', { name: 'All 3' }).getAttribute('aria-checked')).toBe('true')
    await user.click(within(filter).getByRole('radio', { name: 'Project files 2' }))
    expect(screen.queryByRole('region', { name: 'Test records' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Project files' })).toBeTruthy()
    await user.click(within(filter).getByRole('radio', { name: 'Test records 1' }))
    expect(screen.queryByRole('region', { name: 'Project files' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Test records' })).toBeTruthy()
  })

  it('offers up to five recent searches on focus and clears them (VD-087)', async () => {
    localStorage.setItem('stla-tdm-recent-searches', JSON.stringify(['A1', 'B2']))
    renderAt('/experiments/p1')
    const user = userEvent.setup()
    const box = await screen.findByRole('searchbox', { name: 'Search this project' })

    await user.click(box)
    const recent = await screen.findByRole('group', { name: 'Recent searches' })
    expect(within(recent).getAllByRole('button').map((button) => button.textContent)).toEqual(['Clear', 'A1', 'B2'])
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(document.activeElement).toBe(within(recent).getByRole('button', { name: 'A1' })))
    await user.keyboard('{ArrowDown}{Enter}')
    expect(document.activeElement).toBe(box)
    expect(await screen.findByRole('link', { name: /B2 · Hot soak/ })).toBeTruthy()

    await user.clear(box)
    await user.click(box)
    await user.click(within(await screen.findByRole('group', { name: 'Recent searches' })).getByRole('button', { name: 'Clear' }))
    expect(screen.queryByRole('group', { name: 'Recent searches' })).toBeNull()
    expect(JSON.parse(localStorage.getItem('stla-tdm-recent-searches') ?? '[]')).toEqual([])
  })
})
