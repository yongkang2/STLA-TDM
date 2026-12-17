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
  it('shares record actions between right-click and the row menu and keeps project actions separate', async () => {
    renderLedger()
    const user = userEvent.setup()
    const record = await screen.findByRole('button', { name: 'Cold start' })
    const row = record.closest('tr')!
    expect(screen.queryByRole('button', { name: /File actions/ })).toBeNull()
    fireEvent.contextMenu(row, { clientX: 150, clientY: 150 })
    const actions = ['View details', 'View files', 'Edit…', 'Move to recycle bin…']
    expect((await screen.findAllByRole('menuitem')).map((item) => item.textContent)).toEqual(actions)
    await user.keyboard('{Escape}')
    expect(document.activeElement).toBe(row)
    await user.click(within(row).getByRole('button', { name: 'Record actions: Cold start' }))
    await waitFor(() => expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(actions))
    await user.click(screen.getByRole('menuitem', { name: 'View details' }))
    expect(await screen.findByRole('button', { name: /^Edit/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /recycle bin/i })).toBeTruthy()
    await user.keyboard('{Escape}')
    const project = document.querySelector<HTMLElement>('.project-navigation-row')!
    fireEvent.contextMenu(project, { clientX: 50, clientY: 200 })
    await waitFor(() => expect(within(document.querySelector<HTMLElement>('[data-context-menu]')!).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Edit project…', 'Move to recycle bin…']))
  })
  it('sorts only by date through the service, reverses on the second click and marks the active column', async () => {
    const api = renderLedger()
    const user = userEvent.setup()
    const heading = () => screen.getByRole('columnheader', { name: 'Test date' })
    await screen.findByRole('button', { name: 'Cold start' })
    expect(heading().getAttribute('aria-sort')).toBe('descending')
    expect(screen.getAllByRole('columnheader').filter(h => h.querySelector('button'))).toEqual([heading()])

    await user.click(within(heading()).getByRole('button'))
    await waitFor(() => expect(heading().getAttribute('aria-sort')).toBe('ascending'))
    expect(api.calls.some((c) => c.url.includes('sort=date') && c.url.includes('dir=asc'))).toBe(true)
    expect(heading().querySelector('.sort-arrow')).not.toBeNull()
    expect(screen.getAllByRole('columnheader').filter((h) => h.querySelector('.sort-arrow'))).toHaveLength(1)

    await user.click(within(heading()).getByRole('button'))
    await waitFor(() => expect(heading().getAttribute('aria-sort')).toBe('descending'))
    expect(api.calls.some((c) => c.url.includes('sort=date') && c.url.includes('dir=desc'))).toBe(true)
  })

  it('shows alternating rows and resizes a column from the keyboard, remembering the width', async () => {
    renderLedger()
    const user = userEvent.setup()
    await screen.findByRole('button', { name: 'Cold start' })
    const rows = document.querySelectorAll('.ant-table-tbody > tr.ant-table-row')
    expect(rows[0]!.classList.contains('row-alt')).toBe(false)
    expect(rows[1]!.classList.contains('row-alt')).toBe(true)

    const resizeLabel = within(screen.getByRole('columnheader', { name: 'Test name' })).getByText('Test name')
    expect(resizeLabel.getAttribute('aria-keyshortcuts')).toBe('Alt+ArrowLeft Alt+ArrowRight')
    resizeLabel.focus()
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}')

    expect(JSON.parse(localStorage.getItem('stla-tdm-column-widths') ?? '{}')).toEqual({ ledger: { name: 276 } })
    const width = () => document.querySelector('colgroup col:nth-child(2)')?.getAttribute('style')
    await waitFor(() => expect(width()).toContain('276px'))
    await user.keyboard('{Alt>}{ArrowLeft>10/}{/Alt}')
    await waitFor(() => expect(width()).toContain('180px'))
    await user.dblClick(resizeLabel.closest('th')!.querySelector('.column-resizer')!)
    await waitFor(() => expect(width()).toContain('260px'))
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
