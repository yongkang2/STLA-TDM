import { Dropdown, type MenuProps } from 'antd'
import { useEffect, useRef, useState, type ReactElement } from 'react'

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

export function MenuIcon({ action }: { action: 'edit' | 'download' | 'move' | 'open' | 'delete' | 'team' | 'folder' | 'logout' | 'favorite' }) {
  const paths = {
    edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
    download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
    move: 'M3 7h6l2 2h10v10H3zM12 13h6m-2-2 2 2-2 2',
    open: 'M9 5H4v15h15v-5M13 4h7v7M20 4L10 14',
    delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    team: 'M3 20v-3a5 5 0 0 1 10 0v3M15 12a5 5 0 0 1 6 5v3M5 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 3a3 3 0 0 1 0 6',
    folder: 'M3 7h6l2 2h10v11H3z',
    logout: 'M9 4H4v16h5M11 12h10M17 8l4 4-4 4',
    favorite: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z',
  }
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[action]} /></svg>
}
