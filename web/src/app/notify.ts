import { useEffect } from 'react'
import { notificationsEnabled } from './preferences.ts'

// System notifications (VD-076): only when the user turned them on, permission was granted and the page is in the background.
export function notifyInBackground(title: string, body: string) {
  if (!document.hidden || !notificationsEnabled()) return
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  try {
    new Notification(title, { body })
  } catch {
    // A browser that refuses to show it has nothing else to fall back to.
  }
}

// Native leave confirmation (VD-077), registered only while there is something to lose.
export function useLeaveGuard(active: boolean) {
  useEffect(() => {
    if (!active) return
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [active])
}
