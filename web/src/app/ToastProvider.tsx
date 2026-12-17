import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ToastContext, type ToastOptions } from './toastContext.ts'

export const toastMs = 4000
export const undoToastMs = 8000
const leaveMs = 150

interface Toast { id: number; key?: string; message: string; undo?: ToastOptions['undo']; leaving?: boolean }

// Ctrl+Z in a text field stays the browser's own text undo (VD-099).
const typesText = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

// Notice toasts (VD-024) sit at the top right above every layer and never take focus or block input.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const next = useRef(0)
  const timers = useRef(new Set<number>())
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach((timer) => window.clearTimeout(timer))
  }, [])
  const show = useCallback((message: string, options?: ToastOptions) => {
    const id = next.current++
    const ms = options?.undo ? undoToastMs : toastMs
    setToasts((current) => [...current.slice(-2), { id, message, key: options?.key, undo: options?.undo }])
    timers.current.add(window.setTimeout(() => setToasts((current) => current.map((toast) => toast.id === id ? { ...toast, leaving: true } : toast)), ms))
    timers.current.add(window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), ms + leaveMs))
  }, [])
  const undo = useCallback((toast: Toast) => {
    setToasts((current) => current.filter((item) => item.id !== toast.id))
    toast.undo?.run()
  }, [])
  const latest = useRef<Toast>(undefined)
  latest.current = toasts.findLast((toast) => toast.undo && !toast.leaving)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || typesText(event.target) || !latest.current) return
      event.preventDefault()
      undo(latest.current)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo])
  const dismiss = useCallback((key: string) => {
    setToasts((current) => current.filter((toast) => toast.key !== key))
  }, [])
  const value = useMemo(() => ({ show, dismiss }), [show, dismiss])
  return (
    <ToastContext value={value}>
      {children}
      <div className="toast-region">
        {toasts.map((toast) => (
          <p key={toast.id} role="status" className="toast" data-leaving={toast.leaving || undefined}>
            {toast.message}
            {toast.undo && <button type="button" className="toast-undo" onClick={() => undo(toast)}>{toast.undo.label}</button>}
          </p>
        ))}
      </div>
    </ToastContext>
  )
}
