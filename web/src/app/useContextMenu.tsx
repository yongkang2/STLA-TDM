import { Dropdown, type MenuProps } from 'antd'
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'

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
      // Keyboard context menus can arrive without pointer coordinates.
      const bounds = event.currentTarget.getBoundingClientRect()
      const keyboard = event.clientX === 0 && event.clientY === 0
      const x = keyboard ? Math.max(8, Math.min(bounds.left + 24, window.innerWidth - 12)) : event.clientX
      const y = keyboard ? Math.max(8, Math.min(bounds.top + bounds.height / 2, window.innerHeight - 12)) : event.clientY
      const flipX = x + 200 > window.innerWidth
      const flipY = y + 220 > window.innerHeight
      setMenu({
        x, y,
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
