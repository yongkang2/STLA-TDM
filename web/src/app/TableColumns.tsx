import { useRef, useState, type HTMLAttributes, type KeyboardEvent, type PointerEvent, type ThHTMLAttributes } from 'react'
import { rememberColumnWidth, useColumnWidths } from './preferences.ts'
import './tables.css'

export type SortOrder = 'ascend' | 'descend'
export interface SortState<K extends string = string> { key: K; order: SortOrder }

// A first click sorts ascending; clicking the same heading again reverses the order.
export function nextSort<K extends string>(current: SortState<K> | undefined, key: K): SortState<K> {
  return { key, order: current?.key === key && current.order === 'ascend' ? 'descend' : 'ascend' }
}

export const columnMin = 72
export const columnMax = 640
const keyboardStep = 16

interface ResizeProps { reset: () => void; width: number; onDrag: (width: number) => void; onCommit: (width: number) => void }

// Column widths belong to the Windows user, so they are kept with the other preferences of this browser profile.
export function useResizableColumns(table: string, defaults: Record<string, number>, limits: Record<string, [number, number]> = {}) {
  const stored = useColumnWidths(table)
  const [drag, setDrag] = useState<{ key: string; width: number }>()
  const clamp = (key: string, value: number) => {
    const [min, max] = limits[key] ?? [columnMin, columnMax]
    return Math.min(max, Math.max(min, Math.round(value)))
  }
  const width = (key: string) => (drag?.key === key ? drag.width : clamp(key, stored[key] ?? defaults[key]!))
  return {
    width,
    total: (keys: string[]) => keys.reduce((sum, key) => sum + width(key), 0),
    resize: (key: string): ResizeProps => ({
      width: width(key),
      reset: () => rememberColumnWidth(table, key, defaults[key]!),
      onDrag: (next) => setDrag({ key, width: clamp(key, next) }),
      onCommit: (next) => {
        setDrag(undefined)
        rememberColumnWidth(table, key, clamp(key, next))
      },
    }),
    nudge: (key: string, delta: number) => rememberColumnWidth(table, key, clamp(key, width(key) + delta)),
  }
}

export function ResizableHeaderCell({ resize, children, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { resize?: ResizeProps }) {
  const start = useRef<{ x: number; width: number; latest: number; col: HTMLElement | null; table: HTMLTableElement | null; tableWidth: number }>(null)
  const raf = useRef(0)
  if (!resize) return <th {...rest}>{children}</th>
  const finish = () => {
    if (raf.current) {
      cancelAnimationFrame(raf.current)
      raf.current = 0
    }
    if (!start.current) return
    const { latest } = start.current
    start.current = null
    resize.onCommit(latest)
  }
  const down = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const th = event.currentTarget.closest('th')
    const table = th?.closest('table') ?? null
    const colIndex = th ? th.cellIndex : -1
    const col = table && colIndex >= 0 ? table.querySelectorAll<HTMLElement>('colgroup col')[colIndex] ?? null : null
    start.current = {
      x: event.clientX,
      width: resize.width,
      latest: resize.width,
      col,
      table,
      tableWidth: table ? table.getBoundingClientRect().width : 0,
    }
  }
  const move = (event: PointerEvent<HTMLSpanElement>) => {
    const active = start.current
    if (!active) return
    const next = Math.max(columnMin, Math.min(columnMax, Math.round(active.width + event.clientX - active.x)))
    active.latest = next
    // FL-002 C: Direct <col> width update via rAF — zero per-move AntD Table re-renders.
    if (active.col) {
      if (!raf.current) {
        raf.current = requestAnimationFrame(() => {
          raf.current = 0
          if (!start.current?.col) return
          const delta = start.current.latest - start.current.width
          start.current.col.style.width = `${start.current.latest}px`
          if (start.current.table && start.current.tableWidth > 0) {
            start.current.table.style.width = `${Math.round(start.current.tableWidth + delta)}px`
          }
        })
      }
      return
    }
    resize.onDrag(next)
  }
  return (
    <th {...rest}>
      {children}
      <span className="column-resizer" aria-hidden="true" onClick={(event) => event.stopPropagation()}
        onDoubleClick={resize.reset} onPointerDown={down} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} />
    </th>
  )
}

// Spreads the header-cell props antd passes down; the resize prop is read by ResizableHeaderCell.
export function headerCell(resize: ResizeProps | undefined, order: SortOrder | undefined) {
  return {
    resize,
    'aria-sort': order === 'ascend' ? 'ascending' : order === 'descend' ? 'descending' : undefined,
  } as HTMLAttributes<HTMLElement>
}

// A column heading that sorts on click; Alt with the arrow keys resizes the column without a pointer.
export function SortHeader({ label, order, onSort, onNudge }: {
  label: string
  order?: SortOrder
  onSort?: () => void
  onNudge?: (delta: number) => void
}) {
  const keydown = (event: KeyboardEvent<HTMLElement>) => {
    if (!onNudge || !event.altKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
    event.preventDefault()
    onNudge(event.key === 'ArrowLeft' ? -keyboardStep : keyboardStep)
  }
  if (!onSort) return <span tabIndex={0} onKeyDown={keydown} aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight">{label}</span>
  return (
    <button type="button" className="sort-head" onClick={onSort} onKeyDown={keydown}
      aria-keyshortcuts={onNudge ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined}>
      {label}
      {order && (
        <svg className="sort-arrow" data-order={order} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 19V5m-6 6 6-6 6 6" />
        </svg>
      )}
    </button>
  )
}

// A long name keeps its beginning and its ending, so the extension stays visible.
export function MiddleName({ name }: { name: string }) {
  const dot = name.lastIndexOf('.')
  const extension = dot > 0 && name.length - dot <= 12 ? name.slice(dot) : ''
  const tailLength = extension.length + 4
  const split = name.length > tailLength + 8
  return (
    <span className="mid-name" data-full={name}>
      {split ? (
        <>
          <span className="mid-head" aria-hidden="true">{name.slice(0, -tailLength)}</span>
          <span className="mid-tail" aria-hidden="true">{name.slice(-tailLength)}</span>
          <span className="sr-only">{name}</span>
        </>
      ) : <span className="mid-head">{name}</span>}
    </span>
  )
}
