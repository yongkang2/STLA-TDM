import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
})

const record = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id, projectId: 'p1', categoryId: 'c1', name, testDate: '2026-03-11', vin: 'LVSHCAMB1CE054249', vehicleModel: 'BYD Han',
  executorId: 'm1', executorName: 'Ada', registeredBy: 'm1', registeredByName: 'Ada', createdAt: '2026-03-11T08:00:00Z',
  updatedAt: '2026-03-11T08:00:00Z', validity: 'pending', batteryConfig: null, comment: null, dataset: null, legacyUrl: null,
  version: 1, syncState: 'synced', syncError: null, ...extra,
})

function renderLedger() {
  localStorage.setItem(localeStorageKey, 'en-US')
  const api = installFakeApi({ signedInAs: 'ada', projects: defaultProjects(), experiments: [record('e1', 'Cold start'), record('e2', 'Hot soak')] })
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={['/experiments/p1']}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  return api
}

describe('Registration table columns', () => {
  it('shares record and project context actions with ellipsis menus, closes on Escape, and keeps destructive actions last (VD-114, VD-116, VD-122)', async () => {
    renderLedger()
    const user = userEvent.setup()
    const record = await screen.findByRole('button', { name: 'Cold start' })
    const row = record.closest('tr')!
    const contextItems = () => within(document.querySelector<HTMLElement>('[data-context-menu]')!).getAllByRole('menuitem')
    await user.click(screen.getByRole('button', { name: 'File actions: Cold start' }))
    const expected = screen.getAllByRole('menuitem').map((item) => item.textContent)
    expect(expected.at(-1)).toBe('Move to recycle bin…')
    expect(expected).not.toContain('Open in new tab')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByRole('button', { name: 'File actions: Cold start' }).closest('[data-menu-open]')?.getAttribute('data-menu-open')).toBe('false'))
    fireEvent.contextMenu(row, { clientX: 150, clientY: 150 })
    await waitFor(() => expect(contextItems().map((item) => item.textContent)).toEqual(expected))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(row))
    const project = document.querySelector<HTMLElement>('.project-navigation-row')!
    fireEvent.contextMenu(project, { clientX: 50, clientY: 200 })
    await waitFor(() => expect(contextItems().map((item) => item.textContent)).toEqual(['Edit project…', 'Move to recycle bin…']))
  })
  it('sorts by a heading through the service, reverses on the second click and marks the active column', async () => {
    const api = renderLedger()
    const user = userEvent.setup()
    const heading = () => screen.getByRole('columnheader', { name: 'Test name' })
    await screen.findByRole('button', { name: 'Cold start' })
    expect(heading().getAttribute('aria-sort')).toBeNull()

    await user.click(within(heading()).getByRole('button'))
    await waitFor(() => expect(heading().getAttribute('aria-sort')).toBe('ascending'))
    expect(api.calls.some((c) => c.url.includes('sort=name') && c.url.includes('dir=asc'))).toBe(true)
    expect(heading().querySelector('.sort-arrow')).not.toBeNull()
    expect(screen.getAllByRole('columnheader').filter((h) => h.querySelector('.sort-arrow'))).toHaveLength(1)

    await user.click(within(heading()).getByRole('button'))
    await waitFor(() => expect(heading().getAttribute('aria-sort')).toBe('descending'))
    expect(api.calls.some((c) => c.url.includes('sort=name') && c.url.includes('dir=desc'))).toBe(true)
  })

  it('shows alternating rows and resizes a column from the keyboard, remembering the width', async () => {
    renderLedger()
    const user = userEvent.setup()
    await screen.findByRole('button', { name: 'Cold start' })
    const rows = document.querySelectorAll('.ant-table-tbody > tr.ant-table-row')
    expect(rows[0]!.classList.contains('row-alt')).toBe(false)
    expect(rows[1]!.classList.contains('row-alt')).toBe(true)

    const sortButton = within(screen.getByRole('columnheader', { name: 'Test name' })).getByRole('button')
    expect(sortButton.getAttribute('aria-keyshortcuts')).toBe('Alt+ArrowLeft Alt+ArrowRight')
    sortButton.focus()
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}')

    expect(JSON.parse(localStorage.getItem('stla-tdm-column-widths') ?? '{}')).toEqual({ ledger: { name: 196 } })
    await waitFor(() => expect(document.querySelector('colgroup col:nth-child(2)')?.getAttribute('style')).toContain('196px'))
  })

  it('keeps the opened record highlighted while its drawer is open', async () => {
    renderLedger()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Hot soak' }))
    await screen.findByRole('dialog')
    const open = document.querySelectorAll('.ant-table-tbody > tr.row-open')
    expect(open).toHaveLength(1)
    expect(open[0]!.textContent).toContain('Hot soak')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /close/i }))
    await waitFor(() => expect(document.querySelector('tr.row-open')).toBeNull())
  })
})
