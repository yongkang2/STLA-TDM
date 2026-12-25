import { Glass } from 'glisse'
import { useEffect, useRef } from 'react'
import { useResolvedAppearance } from './preferences.ts'
import { useGlass } from './useGlass.ts'

// The full-width toolbar keeps the lit rim without the live displacement filter.
export function Material({ surface }: { surface: 'toolbar' | 'selection' }) {
  const glass = useGlass()
  const theme = useResolvedAppearance()
  const lens = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = lens.current
    if (!glass || !el || surface !== 'selection') return
    // Displacement exceeds the scroll budget on high-density integrated displays.
    let timer = 0
    const scroll = () => {
      if (!timer) el.dataset.scrolling = ''
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        delete el.dataset.scrolling
        timer = 0
      }, 140)
    }
    window.addEventListener('scroll', scroll, { passive: true, capture: true })
    return () => {
      window.removeEventListener('scroll', scroll, true)
      window.clearTimeout(timer)
    }
  }, [glass, surface])
  return glass ? (
    <Glass ref={lens} aria-hidden="true" className="material-lens" data-theme={theme}
      data-glisse-refraction={surface === 'toolbar' ? 'off' : 'on'} />
  ) : null
}
