import { useEffect, type RefObject } from 'react'

// VD-123 & FL-012 C: Observe horizontal/vertical scroll via passive + rAF for dynamic header & fixed-column shadows.
export function useTableOverflow(root: RefObject<HTMLDivElement | null>, revision: unknown) {
  useEffect(() => {
    const region = root.current
    if (!region) return
    let raf = 0
    const measure = () => {
      raf = 0
      const scroller = region.querySelector<HTMLElement>('.ant-table-content')
      region.toggleAttribute('data-more-columns', Boolean(scroller && scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft > 2))
      region.toggleAttribute('data-scrolled-y', Boolean(scroller && scroller.scrollTop > 2))
      region.toggleAttribute('data-scrolled-x', Boolean(scroller && scroller.scrollLeft > 2))
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(region)
    region.querySelectorAll('.ant-table-content, table').forEach((element) => observer.observe(element))
    region.addEventListener('scroll', schedule, { capture: true, passive: true })
    measure()
    return () => {
      if (raf) cancelAnimationFrame(raf)
      observer.disconnect()
      region.removeEventListener('scroll', schedule, true)
    }
  }, [root, revision])
}
