import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Action, DownloadAction, WidgetButton } from './Action.tsx'

it('keeps native refs, names, form ownership and submit behavior', () => {
  const ref = createRef<HTMLButtonElement>()
  const save = vi.fn(event => event.preventDefault())
  render(<><form id="edit" onSubmit={save}><Action intent="secondary">Cancel</Action></form>
    <Action intent="primary" form="edit" type="submit" ref={ref}>Save</Action></>)
  fireEvent.click(screen.getByText('Cancel'))
  expect(save).not.toHaveBeenCalled()
  expect(ref.current).toBe(screen.getByRole('button', { name: 'Save' }))
  fireEvent.click(ref.current!)
  expect(save).toHaveBeenCalledTimes(1)
})

it('blocks busy actions and preserves composite and download semantics', () => {
  const run = vi.fn()
  render(<><Action intent="utility" loading onClick={run}>Retry</Action>
    <WidgetButton part="tab" role="tab" aria-selected>Files</WidgetButton>
    <DownloadAction href="/download">Download</DownloadAction></>)
  fireEvent.click(screen.getByText('Retry'))
  expect(run).not.toHaveBeenCalled()
  expect(screen.getByText('Retry').getAttribute('aria-busy')).toBe('true')
  expect(screen.getByRole('tab').getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('link').getAttribute('href')).toBe('/download')
})
