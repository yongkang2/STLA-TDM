import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { useI18n } from '../i18n/useI18n.ts'

export const sidebarMin = 200
export const sidebarMax = 360

export function SidebarResize({ width, onResize, onDrag }: {
  width: number
  onResize: (width: number) => void
  onDrag: (dragging: boolean) => void
}) {
  const { t } = useI18n()
  const drag = useRef<{ x: number; width: number }>(null)
  const resize = (value: number) => onResize(Math.min(sidebarMax, Math.max(sidebarMin, value)))

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return
    event.currentTarget.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, width }
    onDrag(true)
  }
  const finish = () => {
    drag.current = null
    onDrag(false)
  }
  const keydown = (event: KeyboardEvent<HTMLDivElement>) => {
    const values: Record<string, number> = {
      ArrowLeft: width - 8, ArrowRight: width + 8, Home: sidebarMin, End: sidebarMax,
    }
    const value = values[event.key]
    if (value === undefined) return
    event.preventDefault()
    resize(value)
  }

  return (
    <div className="sidebar-resize" role="separator" tabIndex={0}
      aria-label={t('nav.resize')} aria-orientation="vertical" aria-controls="sidebar"
      aria-valuemin={sidebarMin} aria-valuemax={sidebarMax} aria-valuenow={width}
      onKeyDown={keydown} onPointerDown={start}
      onPointerMove={(event) => {
        if (drag.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
          resize(drag.current.width + event.clientX - drag.current.x)
        }
      }}
      onPointerCancel={() => {
        if (drag.current) onResize(drag.current.width)
        finish()
      }}
      onLostPointerCapture={finish}
    />
  )
}
