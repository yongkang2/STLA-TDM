import { useEffect, type RefObject } from 'react'

// VD-123: observe actual overflow, including resized columns and viewport changes.
export function useTableOverflow(root: RefObject<HTMLDivElement | null>, revision: unknown) {
  useEffect(() => {
    const region = root.current
    if (!region) return
    const measure = () => {
      const scroller = region.querySelector<HTMLElement>('.ant-table-content')
      region.toggleAttribute('data-more-columns', Boolean(scroller && scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft > 2))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(region)
    region.querySelectorAll('.ant-table-content, table').forEach((element) => observer.observe(element))
    region.addEventListener('scroll', measure, true)
    measure()
    return () => { observer.disconnect(); region.removeEventListener('scroll', measure, true) }
  }, [root, revision])
}
