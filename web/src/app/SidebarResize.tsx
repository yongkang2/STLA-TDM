import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { useI18n } from '../i18n/useI18n.ts'
import { Spring1D, rubberband, springPresets } from './spring.ts'

export const sidebarMin = 200
export const sidebarMax = 360

export function SidebarResize({ width, onResize, onDrag }: {
  width: number
  onResize: (width: number) => void
  onDrag: (dragging: boolean) => void
}) {
  const { t } = useI18n()
  const drag = useRef<{ left: number; grabOffset: number; startWidth: number; latest: number; workspace: HTMLElement | null }>(null)
  const raf = useRef(0)
  const spring = useRef<Spring1D | null>(null)
  const clamp = (value: number) => Math.min(sidebarMax, Math.max(sidebarMin, Math.round(value)))
  const resize = (value: number) => onResize(clamp(value))

  useEffect(() => () => {
    if (raf.current) cancelAnimationFrame(raf.current)
    spring.current?.stop()
  }, [])

  const applyDirectWidth = (workspace: HTMLElement | null, value: number) => {
    if (workspace) workspace.style.setProperty('--workspace-nav-width', `${value.toFixed(1)}px`)
  }

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return
    spring.current?.stop()
    event.currentTarget.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    const workspace = event.currentTarget.closest<HTMLElement>('.prototype-workspace')
    const sidebar = workspace?.querySelector<HTMLElement>('#sidebar')
    const rect = sidebar?.getBoundingClientRect()
    const liveWidth = rect && rect.width > 0 ? rect.width : width
    const left = rect ? rect.left : event.clientX - liveWidth
    const grabOffset = rect ? event.clientX - rect.right : 0
    drag.current = { left, grabOffset, startWidth: width, latest: liveWidth, workspace }
    onDrag(true)
  }

  const finish = (cancelled = false) => {
    const active = drag.current
    if (!active) return
    drag.current = null
    if (raf.current) {
      cancelAnimationFrame(raf.current)
      raf.current = 0
    }
    const target = cancelled ? active.startWidth : clamp(active.latest)
    onDrag(false)
    if (!cancelled && active.workspace && Math.abs(active.latest - target) > 0.5) {
      spring.current?.stop()
      const ws = active.workspace
      spring.current = new Spring1D(active.latest, { ...springPresets.criticalNav, precision: 0.2 })
        .onUpdate((v) => applyDirectWidth(ws, v))
        .onRest(() => onResize(target))
        .setTarget(target)
    } else {
      applyDirectWidth(active.workspace, target)
      onResize(target)
    }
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
        const active = drag.current
        if (!active || !event.currentTarget.hasPointerCapture(event.pointerId)) return
        const raw = event.clientX - active.left - active.grabOffset
        // FL-002: Direct rAF CSS-var update (zero per-move React re-renders) + Apple 0.55 boundary rubber-banding.
        active.latest = raw < sidebarMin
          ? sidebarMin - rubberband(sidebarMin - raw, 90, 0.55)
          : raw > sidebarMax
            ? sidebarMax + rubberband(raw - sidebarMax, 90, 0.55)
            : raw
        if (!raf.current) {
          raf.current = requestAnimationFrame(() => {
            raf.current = 0
            if (drag.current) applyDirectWidth(drag.current.workspace, drag.current.latest)
          })
        }
      }}
      onPointerCancel={() => finish(true)}
      onLostPointerCapture={() => finish(false)}
    />
  )
}
