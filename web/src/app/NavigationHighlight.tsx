import { useLayoutEffect, useRef } from 'react'

export function NavigationHighlight() {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const highlight = ref.current
    const navigation = highlight?.parentElement
    if (!highlight || !navigation) return

    const update = () => {
      const active = navigation.querySelector<HTMLElement>('[data-nav-active="true"], [aria-current="page"]:not(.project-flyout *)')
      const box = active?.getBoundingClientRect()
      const list = active?.closest('.project-list')?.getBoundingClientRect()
      const row = active?.closest('.project-navigation-row')
      const transform = row && getComputedStyle(row).transform
      const offset = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m42 : 0
      const visible = box && box.width > 0 && (!list || (box.top - offset >= list.top && box.bottom - offset <= list.bottom))
      highlight.style.opacity = visible ? '1' : '0'
      if (!visible) return
      const origin = navigation.getBoundingClientRect()
      highlight.style.transform = `translate(${box.left - origin.left}px, ${box.top - offset - origin.top}px)`
      highlight.style.width = `${box.width}px`
      highlight.style.height = `${box.height}px`
    }

    let settle = 0
    const mutations = new MutationObserver(update)
    mutations.observe(navigation, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ['aria-current', 'data-nav-active', 'hidden', 'popover'],
    })
    const resize = new ResizeObserver(() => {
      // While the sidebar width animates, the highlight must follow every frame instead of easing behind it.
      highlight.dataset.tracking = ''
      window.clearTimeout(settle)
      settle = window.setTimeout(() => delete highlight.dataset.tracking, 120)
      update()
    })
    resize.observe(navigation)
    navigation.addEventListener('scroll', update, true)
    update()
    return () => {
      window.clearTimeout(settle)
      resize.disconnect()
      mutations.disconnect()
      navigation.removeEventListener('scroll', update, true)
    }
  }, [])

  return <span ref={ref} className="navigation-highlight" aria-hidden="true" />
}
