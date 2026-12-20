import { useState, type HTMLAttributes } from 'react'
import { rememberColumnWidth, useColumnWidths } from './preferences.ts'

export type SortOrder = 'ascend' | 'descend'
export interface SortState<K extends string = string> { key: K; order: SortOrder }

// A first click sorts ascending; clicking the same heading again reverses the order.
export function nextSort<K extends string>(current: SortState<K> | undefined, key: K): SortState<K> {
  return { key, order: current?.key === key && current.order === 'ascend' ? 'descend' : 'ascend' }
}

export const columnMin = 72
export const columnMax = 640

export interface ResizeProps { reset: () => void; width: number; onDrag: (width: number) => void; onCommit: (width: number) => void }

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

// Spreads the header-cell props antd passes down; the resize prop is read by ResizableHeaderCell.
export function headerCell(resize: ResizeProps | undefined, order: SortOrder | undefined) {
  return {
    resize,
    'aria-sort': order === 'ascend' ? 'ascending' : order === 'descend' ? 'descending' : undefined,
  } as HTMLAttributes<HTMLElement>
}
