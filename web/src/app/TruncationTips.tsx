import { useEffect, useRef, useState } from 'react'

interface Tip { text: string; left: number; top: number }

const enterDelayMs = 320
const warmupDelayMs = 50
const warmupWindowMs = 450

// Project links and folder names already carry their own tooltip.
const covered = '.project-link, .folder-name'

function isClipped(el: Element) {
  if (el.closest(covered)) return false
  return el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis'
}

// FL-003: Scoped candidate lookup without document-wide 40-node TreeWalker on every pointerover.
function candidateElement(target: EventTarget | null): { el: Element; text?: string; isIcon: boolean } | undefined {
  if (!(target instanceof Element)) return undefined
  const icon = target.closest('button[aria-label], a[aria-label]')
  // UX-006 & REL-002: Exclude menu triggers (.project-actions, [aria-haspopup="menu"]) so clicking/hovering them never spawns a dark tooltip box.
  if (
    icon &&
    !icon.textContent?.trim() &&
    !icon.closest('.ant-modal-close, .ant-drawer-close, .project-actions') &&
    icon.getAttribute('aria-haspopup') !== 'menu'
  ) {
    const name = icon.getAttribute('aria-label')?.trim()
    if (name) {
      const shortcut = icon.getAttribute('aria-keyshortcuts')
      return { el: icon, text: shortcut ? `${name} (${shortcut})` : name, isIcon: true }
    }
  }
  const middle = target.closest('.mid-name')
  if (middle) {
    const head = middle.querySelector('.mid-head')
    if (head) return { el: head, isIcon: false }
  }
  const tagged = target.closest('[data-full]')
  if (tagged) return { el: tagged, isIcon: false }
  const accountTrigger = target.closest('.account-trigger')
  if (accountTrigger) {
    const label = accountTrigger.querySelector('.navigation-label')
    if (label) return { el: label, isIcon: false }
  }
  const crumb = target.closest('.toolbar-crumb span:last-child, .project-identity h1, .project-card-name, .account-trigger .navigation-label, td, th')
  if (crumb) return { el: crumb, isIcon: false }
  return undefined
}

function resolveTip(candidate: { el: Element; text?: string; isIcon: boolean }): Tip | undefined {
  if (!candidate.isIcon && !candidate.el.matches('[data-full][tabindex]') && !isClipped(candidate.el)) {
    return undefined
  }
  const text = candidate.text ?? candidate.el.closest('[data-full]')?.getAttribute('data-full') ?? candidate.el.textContent?.trim()
  if (!text) return undefined
  const rect = candidate.el.getBoundingClientRect()
  return { text, left: Math.max(8, Math.min(rect.left, window.innerWidth - 328)), top: rect.bottom + 6 }
}

// Truncated text (VD-048) and icon buttons (VD-080) with FL-003 hover intent (320 ms / 50 ms warm-up).
export function TruncationTips() {
  const [tip, setTip] = useState<Tip>()
  const warmUntil = useRef(0)
  const timer = useRef(0)
  const pointerDown = useRef(false)

  useEffect(() => {
    const clearPending = () => {
      window.clearTimeout(timer.current)
      timer.current = 0
    }
    const showOnKeyboardFocus = (event: Event) => {
      clearPending()
      // REL-002: Suppress focus tooltips triggered by pointer click; allow keyboard/programmatic focus.
      if (pointerDown.current) {
        setTip(undefined)
        return
      }
      const candidate = candidateElement(event.target)
      const next = candidate ? resolveTip(candidate) : undefined
      if (next) warmUntil.current = performance.now() + warmupWindowMs
      setTip(next)
    }
    const onPointerDown = () => {
      pointerDown.current = true
      clearPending()
      setTip(undefined)
    }
    const onPointerUp = () => {
      window.setTimeout(() => { pointerDown.current = false }, 0)
    }
    const onPointerOver = (event: Event) => {
      clearPending()
      const candidate = candidateElement(event.target)
      if (!candidate) {
        setTip(undefined)
        return
      }
      const delay = performance.now() < warmUntil.current ? warmupDelayMs : enterDelayMs
      timer.current = window.setTimeout(() => {
        const next = resolveTip(candidate)
        if (next) warmUntil.current = performance.now() + warmupWindowMs
        setTip(next)
      }, delay)
    }
    const hide = () => {
      clearPending()
      setTip(undefined)
    }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
    document.addEventListener('pointerover', onPointerOver, { passive: true })
    document.addEventListener('pointerdown', onPointerDown, { passive: true })
    document.addEventListener('pointerup', onPointerUp, { passive: true })
    document.addEventListener('focusin', showOnKeyboardFocus)
    document.addEventListener('pointerout', hide, { passive: true })
    document.addEventListener('focusout', hide)
    document.addEventListener('keydown', escape)
    return () => {
      clearPending()
      document.removeEventListener('pointerover', onPointerOver)
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('pointerup', onPointerUp)
      document.removeEventListener('focusin', showOnKeyboardFocus)
      document.removeEventListener('pointerout', hide)
      document.removeEventListener('focusout', hide)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  return tip ? <div className="truncation-tip" role="tooltip" style={{ left: tip.left, top: tip.top }}>{tip.text}</div> : null
}
