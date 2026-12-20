import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { localeStorageKey } from '../i18n/messages.ts'
import { defaultProjects, installFakeApi } from '../test/fakeApi.ts'
import { App } from './App.tsx'
import { MiddleName } from './TableColumns.tsx'
import { nextSort } from './columnSizing.ts'
import { readOpenFolders, rememberColumnWidth, rememberOpenFolders, rememberView } from './preferences.ts'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  delete (HTMLElement.prototype as { popover?: unknown }).popover
  vi.unstubAllGlobals()
  localStorage.clear()
  vi.restoreAllMocks()
})

function mount(path = '/overview') {
  localStorage.setItem(localeStorageKey, 'en-US')
  installFakeApi({ signedInAs: 'ada', projects: defaultProjects() })
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </I18nProvider>,
  )
}

describe('Sort order', () => {
  it('toggles ascending and descending and never clears', () => {
    const first = nextSort<'name'>(undefined, 'name')
    expect(first).toEqual({ key: 'name', order: 'ascend' })
    const second = nextSort(first, 'name')
    expect(second.order).toBe('descend')
    expect(nextSort(second, 'name').order).toBe('ascend')
    expect(nextSort(second, 'name' as const).key).toBe('name')
  })
})

describe('Middle truncation', () => {
  it('keeps the extension in the tail and the full name for assistive technology', () => {
    render(<MiddleName name="Cold-start-calibration-report-final.xlsx" />)
    expect(document.querySelector('.mid-tail')?.textContent).toMatch(/\.xlsx$/)
    expect(screen.getByText('Cold-start-calibration-report-final.xlsx', { selector: '.sr-only' })).toBeTruthy()
    expect(document.querySelector('.mid-name')?.getAttribute('data-full')).toBe('Cold-start-calibration-report-final.xlsx')
  })
})

describe('Remembered preferences', () => {
  it('stores widths and open folders per project and per table', () => {
    rememberColumnWidth('files', 'name', 320)
    rememberColumnWidth('ledger', 'name', 200)
    expect(JSON.parse(localStorage.getItem('stla-tdm-column-widths')!)).toEqual({ files: { name: 320 }, ledger: { name: 200 } })
    rememberOpenFolders('p1', ['a', 'b'])
    expect(readOpenFolders('p1')).toEqual(['a', 'b'])
    expect(readOpenFolders('p2')).toEqual([])
  })

  it('has no sidebar shortcut and remembers the collapsed state', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
    Object.defineProperty(HTMLElement.prototype, 'popover', { value: null, configurable: true, writable: true })
    const first = mount()
    const toggle = await screen.findByRole('button', { name: 'Collapse sidebar' })
    expect(toggle.getAttribute('aria-keyshortcuts')).toBeNull()
    await user.keyboard('{Alt>}b{/Alt}')
    await user.keyboard('{Control>}b{/Control}')
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeTruthy()

    await user.click(toggle)
    await screen.findByRole('button', { name: 'Expand sidebar' })
    first.unmount()
    mount()
    expect(await screen.findByRole('button', { name: 'Expand sidebar' })).toBeTruthy()
  })

  it('opens a project on the view the user last used', async () => {
    rememberView('p1', 'resources')
    mount()
    const link = await waitFor(() => {
      const found = document.querySelector('aside a[href$="/p1"]')
      expect(found).not.toBeNull()
      return found!
    })
    expect(link.getAttribute('href')).toBe('/resources/p1')
  })
})
