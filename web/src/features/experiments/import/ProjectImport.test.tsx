import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../../app/App.tsx'
import { I18nProvider } from '../../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../../i18n/messages.ts'
import { installFakeApi } from '../../../test/fakeApi.ts'
import { tableFromCells, withEvidence } from './importRows.ts'

const reader = vi.hoisted(() => ({ read: vi.fn() }))
vi.mock('./readWorkbook.ts', () => ({ readWorkbook: reader.read }))

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  document.body.querySelectorAll('.ant-modal-root, .ant-modal-wrap, .ant-modal-mask, .ant-select-dropdown').forEach((node) => node.remove())
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  reader.read.mockReset()
})

// Rows 2 and 3 repeat the same test, vehicle and date; row 2 is colored; row 4 has nothing but the required values;
// row 5 is colored but its status text says invalid.
const sheet = () =>
  withEvidence(
    tableFromCells([
      ['Test name', 'Vehicle ID', 'Date', 'Dataset', 'Path', 'Status'],
      ['Cold start', 'A1', '2026-03-11', 'D1', '\\\\share\\old\\run1', ''],
      ['Cold start', 'A1', '2026-03-11', 'D1', '\\\\share\\old\\run1', ''],
      ['Bare', 'A2', '', '', '', ''],
      ['Conflict', 'A3', '', '', '', 'invalid'],
    ]),
    new Map([
      [2, 'rgb FFC6EFCE'],
      [5, 'rgb FFC6EFCE'],
    ]),
  )

async function openProjectImport() {
  localStorage.setItem(localeStorageKey, 'en-US')
  reader.read.mockResolvedValue(sheet())
  const api = installFakeApi({ signedInAs: 'ada', experiments: [] })
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={['/experiments/p1']}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  const user = userEvent.setup()
  await waitFor(async () => user.click(await screen.findByRole('button', { name: 'Import Excel' })))
  const page = await screen.findByRole('region', { name: 'Import tests from Excel' })
  await user.upload(within(page).getByLabelText('Choose an .xlsx file'), new File(['x'], 'ledger.xlsx'))
  return { api, user, page }
}

const importBodies = (api: ReturnType<typeof installFakeApi>) =>
  api.calls.filter((c) => c.url.endsWith('/experiments/import')).map((c) => c.body as { batchId: string; rows: { row: number; validity: string; evidence?: string; fields: Record<string, string | null> }[] })

describe('project-level Excel import', () => {
  it('imports into the project with only the test name and vehicle required, keeps repeated rows and asks about unsettled validity', async () => {
    const { api, user, page } = await openProjectImport()

    expect(await within(page).findByText(/4 rows found/)).toBeTruthy()
    expect(within(page).getByRole('combobox', { name: 'Test name' })).toBeTruthy()
    await user.click(within(page).getByRole('button', { name: 'Preview rows' }))

    // The colored row is valid by its evidence; the rest of the evidence is on show and nothing was guessed.
    expect(await within(page).findByText(/1 ready to import · 3 need fixing · 0 skipped/)).toBeTruthy()
    expect(within(page).getAllByText(/Colored \(rgb FFC6EFCE\)/)).toHaveLength(2)
    expect(within(page).getAllByText('Not colored')).toHaveLength(2)
    expect(within(page).getAllByText(/Needs: Validity/)).toHaveLength(3)

    // Settle the unresolved rows in one step; the conflicting row keeps what the sheet wrote until it is confirmed too.
    await user.click(within(page).getByRole('combobox', { name: 'Validity: fill 3 rows' }))
    const option = await waitFor(() => {
      const found = [...document.querySelectorAll<HTMLElement>('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find((o) => o.textContent === 'Pending')
      if (!found) throw new Error('The list is not open yet')
      return found
    })
    await user.click(option)
    await user.click(await within(page).findByRole('button', { name: 'Import 4 rows' }))

    expect(await within(page).findByText(/4 imported · 0 skipped/)).toBeTruthy()
    const [call] = importBodies(api)
    expect(call).not.toHaveProperty('categoryId')
    expect(call).not.toHaveProperty('testId')
    expect(call!.rows.map((r) => [r.row, r.validity, r.evidence])).toEqual([
      [2, 'valid', 'colored:rgb FFC6EFCE'],
      [3, 'pending', 'uncolored'],
      [4, 'pending', 'uncolored'],
      [5, 'pending', 'colored:rgb FFC6EFCE'],
    ])
    expect(call!.rows[0]!.fields).toMatchObject({ name: 'Cold start', vin: 'A1', testDate: '2026-03-11', dataset: 'D1', legacyUrl: '\\\\share\\old\\run1' })
    expect(call!.rows[2]!.fields).toMatchObject({ name: 'Bare', vin: 'A2', testDate: '', vehicleModel: '', executorId: '', dataset: null })
    expect(api.experiments).toHaveLength(4)
  })

  it('keeps the preview and the same batch when sending fails, so a retry does not create anything twice', async () => {
    const { api, user, page } = await openProjectImport()
    await user.click(await within(page).findByRole('button', { name: 'Preview rows' }))
    await user.click(within(page).getByRole('combobox', { name: 'Validity: fill 3 rows' }))
    const option = await waitFor(() => {
      const found = [...document.querySelectorAll<HTMLElement>('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find((o) => o.textContent === 'Valid')
      if (!found) throw new Error('The list is not open yet')
      return found
    })
    await user.click(option)

    const real = globalThis.fetch
    let failed = false
    const batches: string[] = []
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/experiments/import')) {
        batches.push((JSON.parse(String(init?.body)) as { batchId: string }).batchId)
        if (!failed) {
          failed = true
          return Promise.reject(new TypeError('network'))
        }
      }
      return real(input, init)
    })
    await user.click(await within(page).findByRole('button', { name: 'Import 4 rows' }))

    expect(await within(page).findByRole('alert')).toBeTruthy()
    expect(within(page).getByText(/4 ready to import · 0 need fixing · 0 skipped/)).toBeTruthy()
    await user.click(await within(page).findByRole('button', { name: /Import 4 rows/ }))

    expect(await within(page).findByText(/4 imported · 0 skipped/)).toBeTruthy()
    expect(batches).toHaveLength(2)
    expect(batches[1]).toBe(batches[0])
    expect(api.experiments).toHaveLength(4)
  })
})
