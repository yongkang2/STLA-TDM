import { useLayoutEffect, useRef } from 'react'
import { Material } from './Material.tsx'
import { Spring1D, springPresets } from './spring.ts'

export function NavigationHighlight() {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const highlight = ref.current
    const navigation = highlight?.parentElement
    if (!highlight || !navigation) return

    let initialized = false
    let pendingRaf = 0
    let pendingImmediate = false
    let currentX = 0
    let currentY = 0

    const applyTransform = () => {
      highlight.style.transform = `translate3d(${currentX.toFixed(1)}px, ${currentY.toFixed(1)}px, 0)`
    }

    // FL-004 & UX-001: Critically damped spring (0.22 s, damping 1.0) on pure translate3d, rAF-coalesced.
    const springY = new Spring1D(0, { ...springPresets.criticalNav, precision: 0.1 }).onUpdate((v) => {
      currentY = v
      applyTransform()
    })
    const springX = new Spring1D(0, { ...springPresets.criticalNav, precision: 0.1 }).onUpdate((v) => {
      currentX = v
      applyTransform()
    })

    const measureAndApply = (immediate: boolean) => {
      const active = navigation.querySelector<HTMLElement>('[data-nav-active="true"], [aria-current="page"]:not(.project-flyout *)')
      const box = active?.getBoundingClientRect()
      const list = active?.closest('.project-list')?.getBoundingClientRect()
      // UX-003: Allow 4 px subpixel tolerance so the bottom-most project never loses its highlight/shadow under Windows DPI scaling.
      const visible = box && box.width > 0 && (!list || (box.top >= list.top - 4 && box.bottom <= list.bottom + 4))
      highlight.style.opacity = visible ? '1' : '0'
      if (!visible) {
        initialized = false
        springX.stop()
        springY.stop()
        return
      }
      const origin = navigation.getBoundingClientRect()
      const nextX = box.left - origin.left
      const nextY = box.top - origin.top
      highlight.style.width = `${box.width}px`
      highlight.style.height = `${box.height}px`
      if (immediate || !initialized) {
        initialized = true
        springX.setImmediate(nextX)
        springY.setImmediate(nextY)
      } else {
        springX.setTarget(nextX)
        springY.setTarget(nextY)
      }
    }

    const schedule = (immediate: boolean) => {
      pendingImmediate = pendingImmediate || immediate
      if (pendingRaf) return
      pendingRaf = requestAnimationFrame(() => {
        pendingRaf = 0
        const imm = pendingImmediate
        pendingImmediate = false
        measureAndApply(imm)
      })
    }

    const onScroll = () => schedule(true)

    const mutations = new MutationObserver(() => schedule(false))
    mutations.observe(navigation, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ['aria-current', 'data-nav-active', 'hidden', 'popover'],
    })
    const resize = new ResizeObserver(() => schedule(true))
    resize.observe(navigation)
    navigation.addEventListener('scroll', onScroll, { capture: true, passive: true })
    measureAndApply(true)
    return () => {
      if (pendingRaf) cancelAnimationFrame(pendingRaf)
      springX.stop()
      springY.stop()
      resize.disconnect()
      mutations.disconnect()
      navigation.removeEventListener('scroll', onScroll, true)
    }
  }, [])

  return <div ref={ref} className="navigation-highlight" aria-hidden="true"><Material surface="navigation" /></div>
}
