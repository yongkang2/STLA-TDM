import { useEffect, useState } from 'react'

interface Tip { text: string; left: number; top: number }

function truncated(target: EventTarget | null): Element | undefined {
  if (!(target instanceof Element)) return undefined
  const middle = target.closest('.mid-name')
  if (middle) {
    const head = middle.querySelector('.mid-head')
    return head && isClipped(head) ? head : undefined
  }
  const candidates = [target, ...target.querySelectorAll('*')].slice(0, 40)
  const own = candidates.find((el) => isClipped(el))
  if (own) return own
  for (let el = target.parentElement, depth = 0; el && depth < 4; el = el.parentElement, depth++) {
    if (isClipped(el)) return el
  }
  return undefined
}

// Project links and folder names already carry their own tooltip.
const covered = '.project-link, .folder-name'

function isClipped(el: Element) {
  if (el.closest(covered)) return false
  return el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis'
}

// An icon-only control (VD-080) names itself and its shortcut on hover and keyboard focus.
function iconButtonTip(target: EventTarget | null): { el: Element; text: string } | undefined {
  if (!(target instanceof Element)) return undefined
  const el = target.closest('button[aria-label], a[aria-label]')
  const name = el?.getAttribute('aria-label')?.trim()
  if (!el || !name || el.textContent?.trim() || el.closest('.ant-modal-close, .ant-drawer-close')) return undefined
  const shortcut = el.getAttribute('aria-keyshortcuts')
  return { el, text: shortcut ? `${name} (${shortcut})` : name }
}

// Truncated text (VD-048) shows its full text on hover and on keyboard focus, so it never has to be guessed.
export function TruncationTips() {
  const [tip, setTip] = useState<Tip>()
  useEffect(() => {
    const show = (event: Event) => {
      const icon = iconButtonTip(event.target)
      const el = icon?.el ?? truncated(event.target)
      const text = icon?.text ?? el?.closest('[data-full]')?.getAttribute('data-full') ?? el?.textContent?.trim()
      if (!el || !text) return setTip(undefined)
      const rect = el.getBoundingClientRect()
      setTip({ text, left: Math.max(8, Math.min(rect.left, window.innerWidth - 328)), top: rect.bottom + 6 })
    }
    const hide = () => setTip(undefined)
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
    document.addEventListener('pointerover', show)
    document.addEventListener('focusin', show)
    document.addEventListener('pointerout', hide)
    document.addEventListener('focusout', hide)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerover', show)
      document.removeEventListener('focusin', show)
      document.removeEventListener('pointerout', hide)
      document.removeEventListener('focusout', hide)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  return tip ? <div className="truncation-tip" role="tooltip" style={{ left: tip.left, top: tip.top }}>{tip.text}</div> : null
}
