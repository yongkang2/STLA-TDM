import { Dropdown, type MenuProps } from 'antd'
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactElement } from 'react'

export function ActionMenu({ items, children }: { items: MenuProps['items']; children: ReactElement }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLSpanElement>(null)
  const close = () => { setOpen(false); trigger.current?.querySelector<HTMLElement>('button')?.focus() }
  useEffect(() => {
    if (!open) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); setOpen(false); trigger.current?.querySelector<HTMLElement>('button')?.focus() }
    }
    document.addEventListener('keydown', dismiss, true)
    return () => document.removeEventListener('keydown', dismiss, true)
  }, [open])
  return <span ref={trigger} data-menu-open={open} style={{ display: 'contents' }}><Dropdown open={open} autoFocus destroyOnHidden trigger={['click']} onOpenChange={setOpen}
    menu={{ items, onClick: close }} popupRender={(content) => <div onKeyDown={(event) => {
      if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); close() }
    }}>{content}</div>}>{children}</Dropdown></span>
}

// VD-114 & FL-013: Quadrant-aware transform-origin context menu anchored to the cursor corner.
export function useContextMenu() {
  const [menu, setMenu] = useState<{ x: number; y: number; origin: string; items: MenuProps['items'] }>()
  const origin = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!menu) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); setMenu(undefined); origin.current?.focus({ preventScroll: true }) }
    }
    document.addEventListener('keydown', dismiss, true)
    return () => document.removeEventListener('keydown', dismiss, true)
  }, [menu])
  const close = () => {
    setMenu(undefined)
    origin.current?.focus({ preventScroll: true })
  }
  return {
    show(event: ReactMouseEvent<HTMLElement>, items: NonNullable<MenuProps['items']>) {
      event.preventDefault()
      origin.current = event.currentTarget
      event.currentTarget.focus({ preventScroll: true })
      const flipX = event.clientX + 200 > window.innerWidth
      const flipY = event.clientY + 220 > window.innerHeight
      setMenu({
        x: event.clientX,
        y: event.clientY,
        origin: `${flipX ? '100%' : '0%'} ${flipY ? '100%' : '0%'}`,
        items: items.filter((item) => item && !('disabled' in item && item.disabled)),
      })
    },
    popup: menu && <Dropdown open autoFocus destroyOnHidden menu={{ items: menu.items, onClick: close }}
      onOpenChange={(open) => { if (!open) close() }}
      popupRender={(content) => <div data-context-menu style={{ transformOrigin: menu.origin }} onKeyDown={(event) => { if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); close() } }}>{content}</div>}>
      <span style={{ position: 'fixed', left: menu.x, top: menu.y, width: 1, height: 1, pointerEvents: 'none' }} />
    </Dropdown>,
  }
}

export function MenuIcon({ action }: { action: 'edit' | 'download' | 'move' | 'open' | 'delete' | 'team' | 'folder' | 'logout' }) {
  const paths = {
    edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
    download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
    move: 'M3 7h6l2 2h10v10H3zM12 13h6m-2-2 2 2-2 2',
    open: 'M9 5H4v15h15v-5M13 4h7v7M20 4L10 14',
    delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    team: 'M3 20v-3a5 5 0 0 1 10 0v3M15 12a5 5 0 0 1 6 5v3M5 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 3a3 3 0 0 1 0 6',
    folder: 'M3 7h6l2 2h10v11H3z',
    logout: 'M9 4H4v16h5M11 12h10M17 8l4 4-4 4',
  }
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[action]} /></svg>
}
