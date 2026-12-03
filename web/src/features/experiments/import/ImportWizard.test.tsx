import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../../app/App.tsx'
import { I18nProvider } from '../../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../../i18n/messages.ts'
import { installFakeApi } from '../../../test/fakeApi.ts'
import { tableFromCells } from './importRows.ts'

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

const sheet = () =>
  tableFromCells([
    ['Scratch', 'Test name', 'Date', 'VIN', 'Model', 'Engineer', 'Status', 'Link'],
    ['x', 'Cold start', '2026/3/11', 'lvshcamb1ce054249', 'BYD Han', 'Ada', '有效', 'https://example.com/old'],
    ['x', 'Hot soak', '2026-03-12', 'LVSHCAMB1CE054250', '', 'Nobody', '', ''],
    ['x', 'Wrong one', '2026-03-13', 'LVSHCAMB1CE054251', 'BYD Han', 'Ada', 'no', ''],
  ])

async function openWizard() {
  localStorage.setItem(localeStorageKey, 'en-US')
  reader.read.mockResolvedValue(sheet())
  const api = installFakeApi({ signedInAs: 'ada', experiments: [] })
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={['/experiments/p1/c1/t1']}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
  const user = userEvent.setup()
  await waitFor(async () => user.click(await screen.findByRole('button', { name: 'Import Excel' })))
  // The import is a page of its own below the test, not an overlay on the ledger.
  const dialog = await screen.findByRole('region', { name: 'Import tests from Excel' })
  await user.upload(within(dialog).getByLabelText('Choose an .xlsx file'), new File(['x'], 'ledger.xlsx'))
  return { api, user, dialog }
}

describe('Excel import', () => {
  it('guesses the columns, lets the person fix or skip rows, imports the rest, and reports what was skipped', async () => {
    const { api, user, dialog } = await openWizard()

    // The sheet's own columns are matched; the unrelated first column is not imported.
    expect(await within(dialog).findByText(/3 rows found/)).toBeTruthy()
    expect(within(dialog).queryByRole('combobox', { name: 'Test name' })).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Preview rows' }))

    // Row 3 has no model and an unknown engineer; row 4 is skipped by the person.
    expect(await within(dialog).findByText(/2 ready to import · 1 need fixing · 0 skipped/)).toBeTruthy()
    expect(within(dialog).getByText(/Not found: Nobody/)).toBeTruthy()
    await user.click(within(dialog).getByRole('checkbox', { name: 'Skip row 4' }))
    expect(await within(dialog).findByText(/1 ready to import · 1 need fixing · 1 skipped/)).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Import 1 rows' }))

    expect(await within(dialog).findByText(/1 imported · 2 skipped/)).toBeTruthy()
    const call = api.calls.find((c) => c.url.endsWith('/experiments/import'))!
    expect(call.body).toMatchObject({
      categoryId: 'c1',
      testId: 't1',
      rows: [{ row: 2, validity: 'valid', fields: { name: 'Cold start', testDate: '2026-03-11', vin: 'LVSHCAMB1CE054249', vehicleModel: 'BYD Han', executorId: 'm1' } }],
    })
    expect(within(dialog).getByText(/Skipped by you/)).toBeTruthy()
    expect(within(dialog).getByText(/Missing or not valid: Vehicle model, Executing engineer/)).toBeTruthy()
    expect(api.experiments).toHaveLength(1)

    await user.click(within(dialog).getByRole('button', { name: 'Back to test' }))
    expect(await screen.findByRole('heading', { name: 'Cold start' })).toBeTruthy()
    expect(await screen.findByText('1 records')).toBeTruthy()
  })

  it('fills a missing value for every row at once and then imports all of them, empty states as pending', async () => {
    const { api, user, dialog } = await openWizard()
    await user.click(await within(dialog).findByRole('button', { name: 'Preview rows' }))

    await user.type(await within(dialog).findByLabelText('Vehicle model: fill 1 rows'), 'BYD Seal{Enter}')
    await user.click(within(dialog).getByRole('combobox', { name: /Executing engineer \(Row 3\)/ }))
    const option = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
      if (!found) throw new Error('The list is not open yet')
      return found
    })
    await user.click(option)
    // Row 3 has no status and no color, so its validity is chosen by the person before it can be sent.
    await user.click(within(dialog).getByRole('combobox', { name: 'Validity: fill 1 rows' }))
    await user.click(
      await waitFor(() => {
        const found = [...document.querySelectorAll<HTMLElement>('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find((o) => o.textContent === 'Pending')
        if (!found) throw new Error('The list is not open yet')
        return found
      }),
    )
    await user.click(await within(dialog).findByRole('button', { name: 'Import 3 rows' }))

    expect(await within(dialog).findByText(/3 imported · 0 skipped/)).toBeTruthy()
    const rows = (api.calls.find((c) => c.url.endsWith('/experiments/import'))!.body as { rows: { validity: string; fields: { vehicleModel: string } }[] }).rows
    expect(rows.map((r) => r.validity)).toEqual(['valid', 'pending', 'invalid'])
    expect(rows[1]!.fields.vehicleModel).toBe('BYD Seal')
  })

  it('says so when the file cannot be read', async () => {
    localStorage.setItem(localeStorageKey, 'en-US')
    reader.read.mockRejectedValue(new Error('not a workbook'))
    installFakeApi({ signedInAs: 'ada', experiments: [] })
    render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/experiments/p1/c1/t1']}>
          <App />
        </MemoryRouter>
      </I18nProvider>,
    )
    const user = userEvent.setup()
    await waitFor(async () => user.click(await screen.findByRole('button', { name: 'Import Excel' })))
    // The import is a page of its own below the test, not an overlay on the ledger.
  const dialog = await screen.findByRole('region', { name: 'Import tests from Excel' })

    await user.upload(within(dialog).getByLabelText('Choose an .xlsx file'), new File(['x'], 'bad.xlsx'))

    expect(await within(dialog).findByText(/could not be read/)).toBeTruthy()
  })
})
