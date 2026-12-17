import { useLayoutEffect, useRef, type RefObject } from 'react'

export function reducedMotion(): boolean {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Page and tab switch: the content area fades in over 120 ms (VD-030); the sidebar is not part of it. */
export const pageFadeMs = 120

export function revealSection(target: Element | null) {
  if (!target || reducedMotion() || !target.animate) return
  return target.animate([{ opacity: 0 }, { opacity: 1 }], { duration: pageFadeMs, easing: 'ease-out' })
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

/** Durations for rows that appear, leave or move (VD-023, VD-024, VD-036). */
export const rowMotion = { insertMs: 140, fadeInMs: 200, fadeInDelayMs: 60, deleteFadeMs: 160, filterFadeMs: 150, slideMs: 200 }

export type ListIntent = 'filter' | 'delete'

interface RowSnapshot { top: number; height: number; width: number; cells: number[]; node: HTMLElement }

/**
 * Animates the table rows inside `container` whenever their set changes, without touching the data flow:
 * rows that stay slide into place, a new row fades in a little after the rows below start moving, and a
 * removed row fades out as a non-interactive copy. Set `intent.current` to 'delete' before a delete reloads.
 * Rows are matched by `data-row-key`; a change of `resetKey` (page, project) only records the new rows.
 * The container must be positioned.
 */
export function useListMotion(container: RefObject<HTMLElement | null>, resetKey: string, softKey = '') {
  const intent = useRef<ListIntent>('filter')
  const soft = useRef({ key: softKey, since: 0 })
  const previous = useRef<{ key: string; rows: Map<string, RowSnapshot> }>(null)
  useLayoutEffect(() => {
    const root = container.current
    if (!root) return
    const rootTop = root.getBoundingClientRect().top - root.scrollTop
    const live = () => Array.from(root.querySelectorAll<HTMLElement>('tr[data-row-key]')).filter((row) => !row.closest('.row-ghost'))
    const rows = new Map<string, RowSnapshot>()
    live().forEach((row) => {
      const rect = row.getBoundingClientRect()
      rows.set(row.dataset.rowKey!, {
        top: rect.top - rootTop, height: rect.height, width: rect.width,
        cells: Array.from((row as HTMLTableRowElement).cells, (cell) => cell.getBoundingClientRect().width),
        node: row.cloneNode(true) as HTMLElement,
      })
    })
    const before = previous.current
    previous.current = { key: resetKey, rows }
    if (soft.current.key !== softKey) soft.current = { key: softKey, since: Date.now() }
    const mode = intent.current
    if (!before || before.key !== resetKey) {
      intent.current = 'filter'
      return
    }
    const reordered = [...before.rows.keys()].join('|') !== [...rows.keys()].join('|')
    const sorting = soft.current.since > 0 && Date.now() - soft.current.since < 4000
    if (sorting && reordered) soft.current.since = 0
    const resized = [...rows].some(([key, now]) => {
      const old = before.rows.get(key)
      return old !== undefined && (Math.abs(old.width - now.width) > 1 || old.cells.some((w, i) => Math.abs(w - now.cells[i]) > 1))
    })
    // Column resizing re-wraps cells; a changed sort order is one calm crossfade, not per-row slides.
    if (resized) return
    if (sorting && reordered) {
      intent.current = 'filter'
      if (reducedMotion() || !root.animate) return
      live().slice(0, 12).forEach((row, index) => {
        row.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 180, delay: index * 12, easing: 'ease-out', fill: 'backwards' })
      })
      return
    }
    const removed = [...before.rows].filter(([key]) => !rows.has(key))
    const added = [...rows.keys()].filter((key) => !before.rows.has(key))
    // A render that changes no rows (for example closing the drawer) must not use up a pending delete.
    if (removed.length || added.length) intent.current = 'filter'
    if (reducedMotion() || !root.animate) return
    const fade = mode === 'delete' ? rowMotion.deleteFadeMs : rowMotion.filterFadeMs
    const slideDelay = removed.length ? (mode === 'delete' ? 120 : rowMotion.fadeInDelayMs) : 0
    const easing = 'cubic-bezier(.2,.78,.28,1)'
    live().forEach((row) => {
      const key = row.dataset.rowKey!
      const old = before.rows.get(key)
      const now = rows.get(key)!
      if (!old) {
        row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: rowMotion.fadeInMs, delay: rowMotion.fadeInDelayMs, easing: 'ease-out', fill: 'backwards' })
        return
      }
      const dy = old.top - now.top
      if (Math.abs(dy) < 1) return
      row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
        duration: removed.length ? rowMotion.slideMs : added.length ? rowMotion.insertMs : rowMotion.slideMs,
        delay: slideDelay, easing, fill: 'backwards',
      })
    })
    for (const [, old] of removed) {
      const table = document.createElement('table')
      table.className = 'row-ghost'
      table.setAttribute('aria-hidden', 'true')
      table.style.cssText = `top:${old.top}px;width:${old.width}px;height:${old.height}px`
      const body = document.createElement('tbody')
      Array.from((old.node as HTMLTableRowElement).cells).forEach((cell, index) => { cell.style.width = `${old.cells[index]}px` })
      body.append(old.node)
      table.append(body)
      root.append(table)
      const gone = table.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, easing: 'ease-out', fill: 'forwards' })
      gone.finished.then(() => table.remove(), () => table.remove())
    }
  })
  return intent
}
/** Sign-in hand-off (VD-038): the login panel fades out over 140 ms, then the workspace fades in over 260 ms. */
export const signInFadeMs = 140
export const workspaceFadeInMs = 260
export const signInHandoff = { pending: false }
export const languageFadeMs = 60
