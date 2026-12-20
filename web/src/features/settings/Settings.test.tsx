import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../app/App.tsx'
import { InlineTip } from '../../app/InlineTip.tsx'
import { notifyInBackground, useLeaveGuard } from '../../app/notify.ts'
import { markTipRead, rememberSearch, setNotificationsEnabled } from '../../app/preferences.ts'
import { TruncationTips } from '../../app/TruncationTips.tsx'
import { I18nProvider } from '../../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../../i18n/messages.ts'
import { installFakeApi } from '../../test/fakeApi.ts'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const computed = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = computed(element, pseudo)
    // jsdom leaves Ant Design's scale() unevaluated; browsers expose the equivalent matrix to GSAP.
    const scale = /^scale\((-?[\d.]+)\)$/.exec(style.transform)
    if (scale) Object.defineProperty(style, 'transform', { value: `matrix(${scale[1]}, 0, 0, ${scale[1]}, 0, 0)` })
    return style
  })
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mount(role: 'admin' | 'member' = 'admin', path = '/overview') {
  localStorage.setItem(localeStorageKey, 'en-US')
  const api = installFakeApi({ signedInAs: 'ada', team: { role } })
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
    </I18nProvider>,
  )
  return api
}

async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Settings' }))
  return screen.findByRole('dialog')
}

describe('Settings dialog (VD-090 to VD-095)', () => {
  it('opens from the gear, lists the four panes and closes with Escape', async () => {
    mount('member')
    const user = userEvent.setup()
    const dialog = await openSettings(user)
    expect(within(dialog).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Shared drive', 'Notifications', 'Usage tips', 'This computer'])
    expect(within(dialog).getByRole('tab', { name: 'Notifications' }).getAttribute('aria-selected')).toBe('true')
    within(dialog).getByRole('tab', { name: 'Notifications' }).focus()
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(within(dialog).getByRole('tab', { name: 'Usage tips', selected: true }))
    await user.keyboard('{Home}')
    expect(document.activeElement).toBe(within(dialog).getByRole('tab', { name: 'Shared drive', selected: true }))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('opens the Shared drive tab from the gear', async () => {
    mount('member')
    const user = userEvent.setup()
    const dialog = await openSettings(user)
    await user.click(within(dialog).getByRole('tab', { name: 'Shared drive' }))
    expect(within(dialog).getByRole('tab', { name: 'Shared drive' }).getAttribute('aria-selected')).toBe('true')
    expect(await within(dialog).findByText('Z:\\TDM')).toBeTruthy()
  })

  it('reaches the recycle bin only from Settings and only as an administrator', async () => {
    mount('admin')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Account menu' }))
    expect(screen.queryByRole('menuitem', { name: 'Recycle bin' })).toBeNull()
    await user.keyboard('{Escape}')
    const dialog = await openSettings(user)
    await user.click(within(dialog).getByRole('tab', { name: 'Recycle bin' }))
    await user.click(within(dialog).getByRole('button', { name: 'Open recycle bin' }))
    expect(await screen.findByRole('heading', { name: 'Recycle bin' })).toBeTruthy()
  })

  it('shows this computer and clears recent searches', async () => {
    const api = mount('member')
    const user = userEvent.setup()
    rememberSearch('cold start')
    const dialog = await openSettings(user)
    await user.click(within(dialog).getByRole('tab', { name: 'This computer' }))
    expect(await within(dialog).findByText('LAB-PC-07')).toBeTruthy()
    expect(within(dialog).getByText('ada.lin')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Clear recent searches' }))
    expect(await within(dialog).findByText('Recent searches cleared.')).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Clear recent searches' })).toHaveProperty('disabled', true)
    await user.click(within(dialog).getByRole('button', { name: 'Open data location' }))
    expect(api.calls.some((call) => call.method === 'POST' && call.url === '/api/computer/open-data')).toBe(true)
  })

  it('asks for notification permission only when the switch turns on, and explains a refusal', async () => {
    mount('member')
    const user = userEvent.setup()
    const request = vi.fn().mockResolvedValue('denied')
    vi.stubGlobal('Notification', Object.assign(vi.fn(), { permission: 'default', requestPermission: request }))
    const dialog = await openSettings(user)
    const toggle = within(dialog).getByRole('switch', { name: 'Background system notifications' })
    // jsdom dispatches the pointer events but does not implement pointer capture.
    Object.assign(toggle, { setPointerCapture: vi.fn(), hasPointerCapture: () => true, releasePointerCapture: vi.fn() })
    expect(request).not.toHaveBeenCalled()
    await user.click(toggle)
    expect(await within(dialog).findByRole('alert')).toBeTruthy()
    expect(request).toHaveBeenCalledTimes(1)
    expect(toggle.getAttribute('aria-checked')).toBe('false')
  })

  it('keeps usage tips with read state and shows them all again', async () => {
    mount('member')
    const user = userEvent.setup()
    markTipRead('drop')
    const dialog = await openSettings(user)
    await user.click(within(dialog).getByRole('tab', { name: 'Usage tips' }))
    expect(within(dialog).getAllByText('Read')).toHaveLength(1)
    expect(within(dialog).getAllByText('Not read yet')).toHaveLength(2)
    await user.click(within(dialog).getByRole('button', { name: 'Show all tips again' }))
    expect(within(dialog).getAllByText('Not read yet')).toHaveLength(3)
  })
})

describe('Background notifications and leave confirmation', () => {
  const stubNotification = () => {
    const shown = vi.fn()
    vi.stubGlobal('Notification', Object.assign(function (title: string, options: unknown) { shown(title, options) }, { permission: 'granted' }))
    return shown
  }
  const hidden = (value: boolean) => vi.spyOn(document, 'hidden', 'get').mockReturnValue(value)

  it('notifies only when enabled, granted and the page is in the background', () => {
    const shown = stubNotification()
    hidden(true)
    notifyInBackground('a', 'off')
    expect(shown).not.toHaveBeenCalled()
    setNotificationsEnabled(true)
    notifyInBackground('a', 'on')
    expect(shown).toHaveBeenCalledTimes(1)
    hidden(false)
    notifyInBackground('a', 'visible')
    expect(shown).toHaveBeenCalledTimes(1)
  })

  it('registers beforeunload only while there is something to lose', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    const { rerender } = renderHook(({ active }) => useLeaveGuard(active), { initialProps: { active: false } })
    expect(add.mock.calls.filter(([type]) => type === 'beforeunload')).toHaveLength(0)
    rerender({ active: true })
    expect(add.mock.calls.filter(([type]) => type === 'beforeunload')).toHaveLength(1)
    rerender({ active: false })
    expect(remove.mock.calls.filter(([type]) => type === 'beforeunload')).toHaveLength(1)
  })
})

describe('Inline tips and icon-button tooltips', () => {
  it('shows a tip once and never again after Got it', async () => {
    const user = userEvent.setup()
    localStorage.setItem(localeStorageKey, 'en-US')
    const { unmount } = render(<I18nProvider><InlineTip id="drop" /></I18nProvider>)
    expect(screen.getByRole('note').textContent).toContain('drag files or folders')
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('note')).toBeNull()
    unmount()
    render(<I18nProvider><InlineTip id="drop" /></I18nProvider>)
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('names an icon-only button and its shortcut on hover and focus', async () => {
    render(
      <>
        <button type="button" aria-label="Collapse sidebar" aria-keyshortcuts="Alt+B"><svg /></button>
        <button type="button">Save</button>
        <TruncationTips />
      </>,
    )
    const user = userEvent.setup()
    await user.hover(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect((await screen.findByRole('tooltip')).textContent).toBe('Collapse sidebar (Alt+B)')
    await user.unhover(screen.getByRole('button', { name: 'Collapse sidebar' }))
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    await act(async () => { screen.getByRole('button', { name: 'Collapse sidebar' }).focus() })
    expect(await screen.findByRole('tooltip')).toBeTruthy()
    await user.hover(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
  })
})
