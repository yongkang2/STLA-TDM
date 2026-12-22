import { Action } from './Action.tsx'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { reducedMotion } from './motion.ts'
import { ToastContext, type ToastOptions } from './toastContext.ts'

export const toastMs = 4000
export const undoToastMs = 8000
const leaveMs = 150

interface Toast { id: number; key?: string; message: string; undo?: ToastOptions['undo']; leaving?: boolean; ms: number }

// Ctrl+Z in a text field stays the browser's own text undo (VD-099).
const typesText = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

// Notice toasts (VD-024 & FL-014 C): glass cards with 240 ms spring-like FLIP reflow and hover pause.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const next = useRef(0)
  const region = useRef<HTMLDivElement>(null)
  const prevTops = useRef<Map<number, number>>(new Map())
  const timers = useRef<Map<number, number>>(new Map())

  const clearTimer = useCallback((id: number) => {
    const t = timers.current.get(id)
    if (t !== undefined) {
      window.clearTimeout(t)
      timers.current.delete(id)
    }
  }, [])

  const armDismiss = useCallback((id: number, ms: number) => {
    clearTimer(id)
    const t = window.setTimeout(() => {
      setToasts((current) => current.map((toast) => toast.id === id ? { ...toast, leaving: true } : toast))
      const t2 = window.setTimeout(() => {
        timers.current.delete(id)
        setToasts((current) => current.filter((toast) => toast.id !== id))
      }, leaveMs)
      timers.current.set(id, t2)
    }, ms)
    timers.current.set(id, t)
  }, [clearTimer])

  useEffect(() => {
    const pending = timers.current
    return () => { pending.forEach((timer) => window.clearTimeout(timer)); pending.clear() }
  }, [])

  // FL-014: Smooth 240 ms FLIP reflow when an upper toast exits.
  useLayoutEffect(() => {
    const root = region.current
    if (!root) return
    const nextTops = new Map<number, number>()
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-toast-id]'))
    for (const node of nodes) {
      const id = Number(node.dataset.toastId)
      const top = node.getBoundingClientRect().top
      nextTops.set(id, top)
      const oldTop = prevTops.current.get(id)
      if (oldTop !== undefined && Math.abs(oldTop - top) > 1 && !reducedMotion() && node.animate) {
        node.animate([{ transform: `translate3d(0, ${oldTop - top}px, 0)` }, { transform: 'none' }], {
          duration: 240,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        })
      }
    }
    prevTops.current = nextTops
  }, [toasts])

  const show = useCallback((message: string, options?: ToastOptions) => {
    const id = next.current++
    const ms = options?.undo ? undoToastMs : toastMs
    setToasts((current) => [...current.slice(-2), { id, message, key: options?.key, undo: options?.undo, ms }])
    armDismiss(id, ms)
  }, [armDismiss])

  const undo = useCallback((toast: Toast) => {
    clearTimer(toast.id)
    setToasts((current) => current.filter((item) => item.id !== toast.id))
    toast.undo?.run()
  }, [clearTimer])

  const latest = toasts.findLast((toast) => toast.undo && !toast.leaving)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || typesText(event.target) || !latest) return
      event.preventDefault()
      undo(latest)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [latest, undo])

  const dismiss = useCallback((key: string) => {
    setToasts((current) => current.filter((toast) => toast.key !== key))
  }, [])
  const value = useMemo(() => ({ show, dismiss }), [show, dismiss])

  return (
    <ToastContext value={value}>
      {children}
      <div ref={region} className="toast-region">
        {toasts.map((toast) => (
          <p
            key={toast.id}
            data-toast-id={toast.id}
            role="status"
            className="toast"
            data-leaving={toast.leaving || undefined}
            onPointerEnter={() => { if (!toast.leaving) clearTimer(toast.id) }}
            onPointerLeave={() => { if (!toast.leaving) armDismiss(toast.id, Math.min(toast.ms, 1800)) }}
          >
            <span className="toast-indicator" aria-hidden="true">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3.5 8.5 6.5 11.5 12.5 4.8" />
              </svg>
            </span>
            <span>{toast.message}</span>
            {toast.undo && <Action intent="inline" className="toast-undo" onClick={() => undo(toast)}>{toast.undo.label}</Action>}
          </p>
        ))}
      </div>
    </ToastContext>
  )
}
