import { useEffect } from 'react'

// Keeps a lightweight SSE connection open while any workspace tab is alive so the
// local desktop service knows when the last page closes and can start its idle timer.
export function useLifecycleStream() {
  useEffect(() => {
    if (typeof EventSource === 'undefined') return
    const source = new EventSource('/api/lifecycle/stream')
    const close = () => source.close()
    window.addEventListener('pagehide', close)
    return () => {
      window.removeEventListener('pagehide', close)
      source.close()
    }
  }, [])
}
