import { useEffect, useRef, useState } from 'react'

/** Returns true for `ms` after each change of `token` (a counter bumped by the caller). */
export function useTransient(token: number, ms: number): boolean {
  const [visible, setVisible] = useState(false)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      if (token === 0) return
    }
    setVisible(true)
    const timer = window.setTimeout(() => setVisible(false), ms)
    return () => window.clearTimeout(timer)
  }, [token, ms])
  return visible
}
