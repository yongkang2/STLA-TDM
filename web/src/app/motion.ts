import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

export function reducedMotion(): boolean {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export type PageTransitionDirection = 'peer' | 'forward' | 'backward'

// Smooth desktop page settle: directional push/pop for hierarchy depth, vertical settle for peer routes,
// and gentle opacity cross-fade under prefers-reduced-motion. Always interruptible.
export function revealSection(target: Element | null, direction: PageTransitionDirection = 'peer') {
  if (!target || !target.animate) return
  if (typeof target.getAnimations === 'function') {
    for (const running of target.getAnimations()) running.cancel()
  }
  if (reducedMotion()) {
    return target.animate(
      [{ opacity: 0.65 }, { opacity: 1 }],
      { duration: 150, easing: 'ease-out' },
    )
  }
  if (direction === 'forward') {
    return target.animate(
      [
        { opacity: 0, transform: 'translate3d(18px, 0, 0) scale(0.992)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
      ],
      { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  }
  if (direction === 'backward') {
    return target.animate(
      [
        { opacity: 0, transform: 'translate3d(-18px, 0, 0) scale(0.992)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
      ],
      { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  }
  return target.animate(
    [
      { opacity: 0.35, transform: 'translate3d(0, 7px, 0)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ],
    { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  )
}

// Horizontal tab settle: matches segmented control thumb direction without vertical jump.
export function revealTab(target: Element | null, direction: -1 | 1) {
  if (!target || reducedMotion() || !target.animate) return
  return target.animate(
    [
      { opacity: 0.45, transform: `translate3d(${direction * 10}px, 0, 0)` },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ],
    { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  )
}

/** Validation shake (VD-026, VD-083): one 0.24 s horizontal move of about 4 px each way. */
export const shakeMs = 240
export const shakeDistance = 4

export function shake(target: Element | null) {
  if (!target || reducedMotion() || !target.animate) return
  return target.animate(
    [{ translate: '0' }, { translate: `-${shakeDistance}px` }, { translate: `${shakeDistance}px` }, { translate: '0' }],
    { duration: shakeMs, easing: 'ease-in-out' },
  )
}

/** Shakes the inputs of every invalid form field below `root` once the error state has rendered. */
export function shakeInvalid(root: ParentNode | null) {
  if (!root) return
  requestAnimationFrame(() => {
    root.querySelectorAll('.ant-form-item-has-error .ant-input, .ant-form-item-has-error .ant-input-affix-wrapper, .ant-form-item-has-error .ant-select-selector')
      .forEach((field) => shake(field))
  })
}

/** Durations for rows that appear, leave or move (FL-001: critically damped 200 ms, 30 ms insert fade delay). */
export const rowMotion = { insertMs: 200, fadeInMs: 180, fadeInDelayMs: 30, deleteFadeMs: 150, filterFadeMs: 140, slideMs: 200 }

export type ListIntent = 'filter' | 'delete'

interface RowPosition { top: number; height: number }

/**
 * Animates visible table rows inside `container` only when their row-key order actually changes (FL-001).
 * Avoids forced synchronous layout and `cloneNode(true)` on unrelated renders (hover, selection, drawer open, resize).
 */
export function useListMotion(container: RefObject<HTMLElement | null>, resetKey: string, softKey = '') {
  const intent = useRef<ListIntent>('filter')
  const soft = useRef({ key: softKey, since: 0 })
  const previous = useRef<{ key: string; signature: string; rows: Map<string, RowPosition> } | null>(null)

  useLayoutEffect(() => {
    const root = container.current
    if (!root) return
    const liveNodes = Array.from(root.querySelectorAll<HTMLElement>('tr[data-row-key]'))
    const signature = liveNodes.map((row) => row.dataset.rowKey!).join('|')

    if (soft.current.key !== softKey) soft.current = { key: softKey, since: Date.now() }

    const before = previous.current
    // Fast path: identical row keys within the same scope — skip all getBoundingClientRect() calls!
    if (before && before.key === resetKey && before.signature === signature) {
      return
    }

    const scroller = root.querySelector<HTMLElement>('.ant-table-content') ?? root
    const scrollerRect = scroller.getBoundingClientRect()
    const rootTop = root.getBoundingClientRect().top - root.scrollTop
    const rows = new Map<string, RowPosition>()

    // Viewport-only measurement for large tables (FL-001)
    for (const row of liveNodes) {
      const rect = row.getBoundingClientRect()
      if (liveNodes.length > 40 && (rect.bottom < scrollerRect.top - 80 || rect.top > scrollerRect.bottom + 80)) {
        continue
      }
      rows.set(row.dataset.rowKey!, { top: rect.top - rootTop, height: rect.height })
    }

    previous.current = { key: resetKey, signature, rows }
    const mode = intent.current
    if (!before || before.key !== resetKey) {
      intent.current = 'filter'
      return
    }

    const sorting = soft.current.since > 0 && Date.now() - soft.current.since < 4000
    if (sorting) {
      soft.current.since = 0
      intent.current = 'filter'
      if (reducedMotion() || !root.animate) return
      // Keep identifiers readable while a sort settles. No stagger or full-table flash.
      for (const row of liveNodes) {
        if (rows.has(row.dataset.rowKey!)) {
          row.animate([{ opacity: .78 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' })
        }
      }
      return
    }

    let removedCount = 0
    for (const key of before.rows.keys()) {
      if (!rows.has(key)) removedCount++
    }
    let addedCount = 0
    for (const key of rows.keys()) {
      if (!before.rows.has(key)) addedCount++
    }

    if (removedCount || addedCount) intent.current = 'filter'
    if (reducedMotion() || !root.animate) return

    const slideDelay = removedCount ? (mode === 'delete' ? 60 : rowMotion.fadeInDelayMs) : 0
    const easing = 'cubic-bezier(0.22, 1, 0.36, 1)'

    for (const row of liveNodes) {
      const key = row.dataset.rowKey!
      const now = rows.get(key)
      if (!now) continue
      const old = before.rows.get(key)
      if (!old) {
        row.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: rowMotion.fadeInMs,
          delay: rowMotion.fadeInDelayMs,
          easing: 'ease-out',
          fill: 'backwards',
        })
        continue
      }
      const dy = old.top - now.top
      if (Math.abs(dy) < 1) continue
      row.animate([{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'none' }], {
        duration: rowMotion.slideMs,
        delay: slideDelay,
        easing,
        fill: 'backwards',
      })
    }
  })

  return intent
}

/**
 * Anti-flicker loading state (FL-017): waits `delayMs` before showing, and once shown stays
 * visible for at least `minShowMs` so fast SMB responses never flash a transient indicator.
 */
export function useDelayedBusy(busy: boolean, delayMs = 250, minShowMs = 300): boolean {
  const [visible, setVisible] = useState(false)
  const shownAt = useRef(0)

  useEffect(() => {
    if (busy) {
      if (visible) return
      const timer = window.setTimeout(() => {
        shownAt.current = performance.now()
        setVisible(true)
      }, delayMs)
      return () => window.clearTimeout(timer)
    }
    if (!visible) return
    const elapsed = performance.now() - shownAt.current
    const remaining = Math.max(0, minShowMs - elapsed)
    if (remaining === 0) {
      setVisible(false)
      return
    }
    const timer = window.setTimeout(() => setVisible(false), remaining)
    return () => window.clearTimeout(timer)
  }, [busy, visible, delayMs, minShowMs])

  return visible
}
