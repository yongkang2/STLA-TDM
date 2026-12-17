import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { StatusAlert } from '../../app/StatusAlert.tsx'
import { ToastProvider } from '../../app/ToastProvider.tsx'
import { useToast } from '../../app/useToast.ts'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../i18n/messages.ts'
import { installFakeApi } from '../../test/fakeApi.ts'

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
  id: 'e1', projectId: 'p1', categoryId: 'c1', testId: 't1', name: 'Cold start', vin: 'A1', testDate: '2026-03-11',
  executorName: 'Ada', registeredBy: 'm1', registeredByName: 'Ada', createdAt: '2026-03-11T08:00:00Z',
  updatedAt: '2026-03-11T08:00:00Z', version: 1, validity: 'pending', syncState: 'synced', attachmentCount: 0,
}

const stubClipboard = () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  return writeText
}

describe('Record copy and revert', () => {
  it('copies the vehicle identifier with a toast, and reverts all edits in one step without a dialog (VD-098, VD-103)', async () => {
    localStorage.setItem(localeStorageKey, 'en-US')
    installFakeApi({ signedInAs: 'ada', team: { role: 'admin' }, experiments: [record] })
    render(
      <I18nProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/experiments/p1?test=e1']}>
            <App />
          </MemoryRouter>
        </ToastProvider>
      </I18nProvider>,
    )
    const user = userEvent.setup()
    const writeText = stubClipboard()
    const dialog = await screen.findByRole('dialog')

    await user.click(await within(dialog).findByRole('button', { name: 'Copy vehicle identifier' }))
    expect(writeText).toHaveBeenCalledWith('A1')
    expect(await screen.findByText('Copied A1')).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Edit' }))
    const form = await screen.findByRole('form', { name: 'Edit test record' })
    expect(within(form).queryByRole('button', { name: 'Revert changes' })).toBeNull()
    const vin = within(form).getByRole('textbox', { name: /Vehicle identifier/ }) as HTMLInputElement
    const comment = within(form).getByRole('textbox', { name: /Comment/ }) as HTMLTextAreaElement
    await user.type(vin, '-2')
    await user.type(comment, 'note')
    await user.click(await within(form).findByRole('button', { name: 'Revert changes' }))
    expect((within(form).getByRole('textbox', { name: /Vehicle identifier/ }) as HTMLInputElement).value).toBe('A1')
    expect((within(form).getByRole('textbox', { name: /Comment/ }) as HTMLTextAreaElement).value).toBe('')
    expect(within(form).queryByRole('button', { name: 'Revert changes' })).toBeNull()
    expect(screen.queryByText('Discard changes?')).toBeNull()
  })
})

function ToastHarness({ undo }: { undo: () => void }) {
  const toast = useToast()
  return (
    <>
      <button type="button" onClick={() => toast.show('Moved', { undo: { label: 'Undo', run: undo } })}>show</button>
      <button onClick={() => toast.show('Same name', { key: 'p1/r1' })}>first</button>
      <button onClick={() => toast.show('Same name', { key: 'p2/r1' })}>second</button>
      <button onClick={() => toast.dismiss('p1/r1')}>restore</button>
      <input aria-label="text" />
      <StatusAlert type="error" title="The folder is locked." />
    </>
  )
}

describe('Undo toast and copy', () => {
  const mount = (undo = vi.fn()) => {
    render(
      <I18nProvider>
        <ToastProvider>
          <ToastHarness undo={undo} />
        </ToastProvider>
      </I18nProvider>,
    )
    return undo
  }

  it('dismisses only the restored record notice, even for identical names', () => {
    mount()
    fireEvent.click(screen.getByText('first'))
    fireEvent.click(screen.getByText('second'))
    expect(screen.getAllByText('Same name')).toHaveLength(2)
    fireEvent.click(screen.getByText('restore'))
    fireEvent.click(screen.getByText('restore'))
    expect(screen.getAllByText('Same name')).toHaveLength(1)
  })

  it('runs the visible undo with Ctrl+Z outside text fields and leaves text fields to the browser (VD-099)', async () => {
    const undo = mount()
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    expect(undo).not.toHaveBeenCalled()

    await userEvent.setup().click(screen.getByRole('button', { name: 'show' }))
    expect(await screen.findByText('Moved')).toBeTruthy()
    const text = screen.getByLabelText('text')
    text.focus()
    fireEvent.keyDown(text, { key: 'z', ctrlKey: true })
    expect(undo).not.toHaveBeenCalled()

    act(() => { fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true }) })
    expect(undo).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByText('Moved')).toBeNull())
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    expect(undo).toHaveBeenCalledTimes(1)
  })

  it('offers Copy on error messages and confirms with a toast (VD-103)', async () => {
    mount()
    const user = userEvent.setup()
    const writeText = stubClipboard()
    await user.click(screen.getByRole('button', { name: 'Copy error message' }))
    expect(writeText).toHaveBeenCalledWith('The folder is locked.')
    expect(await screen.findByText('Copied The folder is locked.')).toBeTruthy()
  })
})
