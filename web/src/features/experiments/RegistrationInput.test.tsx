import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { ExperimentForm } from './ExperimentForm.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../i18n/messages.ts'

afterEach(() => { cleanup(); localStorage.clear() })

it('defaults to local today and the member, filters executors and accepts a free battery value (VD-126, VD-127)', async () => {
  localStorage.setItem(localeStorageKey, 'en-US')
  const save = vi.fn().mockResolvedValue(undefined)
  render(<I18nProvider><ExperimentForm mode="create" memberId="m1" members={[
    { memberId: 'm1', displayName: 'Ada', enabled: true, role: 'admin', devices: [] },
    { memberId: 'm2', displayName: 'Lin', enabled: true, role: 'member', devices: [] },
  ]} batteryOptions={['Pack A', 'Pack B']} onClose={() => undefined} onDirtyChange={() => undefined} onSavingChange={() => undefined} onSubmit={save} /></I18nProvider>)
  const user = userEvent.setup()
  const date = document.querySelector<HTMLInputElement>('input[type="date"]')!
  const now = new Date()
  expect(date.value).toBe(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`)
  expect(screen.getByText('Ada')).toBeTruthy()
  await user.type(screen.getByRole('textbox', { name: /Vehicle identifier/ }), 'A1')
  await user.type(screen.getByRole('textbox', { name: /Test name/ }), 'Range')
  const battery = screen.getByRole('combobox', { name: /battery/i })
  await user.click(battery)
  expect(await screen.findByRole('option', { name: 'Pack A' })).toBeTruthy()
  await user.type(battery, 'Custom pack')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ executorId: 'm1', batteryConfig: 'Custom pack', testDate: date.value })))
})
