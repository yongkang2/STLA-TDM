import { useLayoutEffect, useRef } from 'react'
import { Spring1D, springPresets } from './spring.ts'

function findActiveTarget(navigation: HTMLElement): HTMLElement | null {
  const candidates = navigation.querySelectorAll<HTMLElement>('[aria-current="page"]')
  for (const el of candidates) {
    if (el.closest('.project-flyout')) continue
    if (el.closest('[inert]')) continue
    if (el.closest('.project-accordion[data-closed]')) continue
    return el
  }
  return navigation.querySelector<HTMLElement>('[data-has-current="true"] > .project-group-toggle')
}

export function NavigationPill() {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const pill = ref.current
    const navigation = pill?.parentElement
    if (!pill || !navigation) return

    let initialized = false
    let pendingRaf = 0
    let pendingImmediate = false
    let trackRaf = 0
    let trackUntil = 0
    let lastActive: HTMLElement | null = null
    let currentX = 0
    let currentY = 0
    let currentW = 0
    let currentH = 0
    let currentR = 20
    let visible = false
    let topClip = 0
    let bottomClip = 0

    const paint = (tracking: boolean) => {
      pill.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0)`
      pill.style.width = `${Math.max(0, currentW).toFixed(2)}px`
      pill.style.height = `${Math.max(0, currentH).toFixed(2)}px`
      pill.style.borderRadius = `${currentR.toFixed(2)}px`
      pill.style.opacity = tracking || visible ? '1' : '0'
      pill.style.clipPath =
        !tracking && (topClip > 0 || bottomClip > 0)
          ? `inset(${topClip.toFixed(1)}px 0 ${bottomClip.toFixed(1)}px 0 round ${currentR.toFixed(1)}px)`
          : 'none'
    }

    const springOpts = { ...springPresets.criticalNav, precision: 0.1 }
    const springX = new Spring1D(0, springOpts).onUpdate((v) => {
      currentX = v
      paint(performance.now() < trackUntil)
    })
    const springY = new Spring1D(0, springOpts).onUpdate((v) => {
      currentY = v
      paint(performance.now() < trackUntil)
    })
    const springW = new Spring1D(0, springOpts).onUpdate((v) => {
      currentW = v
      paint(performance.now() < trackUntil)
    })
    const springH = new Spring1D(0, springOpts).onUpdate((v) => {
      currentH = v
      paint(performance.now() < trackUntil)
    })
    const springR = new Spring1D(20, springOpts).onUpdate((v) => {
      currentR = v
      paint(performance.now() < trackUntil)
    })

    const stopAll = () => {
      springX.stop()
      springY.stop()
      springW.stop()
      springH.stop()
      springR.stop()
    }

    const setImmediateAll = (x: number, y: number, w: number, h: number, r: number) => {
      currentX = x
      currentY = y
      currentW = w
      currentH = h
      currentR = r
      springX.setImmediate(x)
      springY.setImmediate(y)
      springW.setImmediate(w)
      springH.setImmediate(h)
      springR.setImmediate(r)
    }

    const measure = (active: HTMLElement) => {
      const origin = navigation.getBoundingClientRect()
      const box = active.getBoundingClientRect()
      const list = active.closest<HTMLElement>('.project-list')
      let isVisible = box.width > 0 && box.height > 0
      let clipTop = 0
      let clipBottom = 0
      if (list) {
        const bounds = list.getBoundingClientRect()
        clipTop = Math.max(0, bounds.top - box.top)
        clipBottom = Math.max(0, box.bottom - bounds.bottom)
        if (box.bottom <= bounds.top + 1 || box.top >= bounds.bottom - 1) {
          isVisible = false
        }
      }
      return {
        x: box.left - origin.left,
        y: box.top - origin.top,
        w: box.width,
        h: box.height,
        r: Math.max(box.height / 2, 18),
        isVisible,
        clipTop,
        clipBottom,
      }
    }

    const apply = (immediate: boolean) => {
      const active = findActiveTarget(navigation)
      const tracking = performance.now() < trackUntil
      if (!active) {
        visible = false
        topClip = 0
        bottomClip = 0
        initialized = false
        lastActive = null
        stopAll()
        paint(false)
        return
      }
      const m = measure(active)
      visible = m.isVisible
      topClip = m.clipTop
      bottomClip = m.clipBottom

      if (!initialized || immediate) {
        initialized = true
        lastActive = active
        setImmediateAll(m.x, m.y, m.w, m.h, m.r)
        paint(tracking)
        return
      }

      if (tracking && active === lastActive) {
        setImmediateAll(m.x, m.y, m.w, m.h, m.r)
        paint(true)
        return
      }

      springX.setTarget(m.x)
      springY.setTarget(m.y)
      springW.setTarget(m.w)
      springH.setTarget(m.h)
      springR.setTarget(m.r)
      lastActive = active
      paint(tracking)
    }

    const startTracking = (durationMs: number) => {
      trackUntil = Math.max(trackUntil, performance.now() + durationMs)
      if (trackRaf) return
      const step = () => {
        trackRaf = 0
        const now = performance.now()
        apply(false)
        if (now < trackUntil) {
          trackRaf = requestAnimationFrame(step)
        } else {
          apply(true)
        }
      }
      trackRaf = requestAnimationFrame(step)
    }

    const schedule = (immediate: boolean) => {
      pendingImmediate = pendingImmediate || immediate
      if (pendingRaf) return
      pendingRaf = requestAnimationFrame(() => {
        pendingRaf = 0
        const imm = pendingImmediate
        pendingImmediate = false
        apply(imm)
      })
    }

    const onScroll = () => schedule(true)
    const onTransitionRun = (event: TransitionEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.classList.contains('project-accordion')) {
        startTracking(260)
      }
    }
    const onTransitionEnd = (event: TransitionEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.classList.contains('project-accordion')) {
        trackUntil = 0
        schedule(true)
      }
    }

    const mutations = new MutationObserver((records) => {
      const accordionChanged = records.some(
        (r) =>
          r.attributeName === 'data-closed' ||
          (r.target instanceof HTMLElement && r.target.classList.contains('project-accordion')),
      )
      if (accordionChanged) {
        startTracking(260)
      } else {
        schedule(false)
      }
    })
    mutations.observe(navigation, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['aria-current', 'data-nav-active', 'data-has-current', 'data-closed', 'inert', 'hidden'],
    })

    const resize = new ResizeObserver(() => schedule(true))
    resize.observe(navigation)
    navigation.addEventListener('scroll', onScroll, { capture: true, passive: true })
    navigation.addEventListener('transitionrun', onTransitionRun, true)
    navigation.addEventListener('transitionend', onTransitionEnd, true)
    apply(true)

    return () => {
      if (pendingRaf) cancelAnimationFrame(pendingRaf)
      if (trackRaf) cancelAnimationFrame(trackRaf)
      stopAll()
      resize.disconnect()
      mutations.disconnect()
      navigation.removeEventListener('scroll', onScroll, true)
      navigation.removeEventListener('transitionrun', onTransitionRun, true)
      navigation.removeEventListener('transitionend', onTransitionEnd, true)
    }
  }, [])

  return <div ref={ref} className="nav-pill" aria-hidden="true" />
}
