import { useSyncExternalStore } from 'react'
import type { ExperimentFilters } from '../api/experiments.ts'
import type { Locale } from '../i18n/messages.ts'

// Preferences belong to the Windows user of this computer, so they live in this browser profile's storage.
const prefix = 'stla-tdm-'
const listeners = new Set<() => void>()

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(prefix + key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value))
  } catch {
    // Storage may be blocked; the preference then lasts only for this page.
  }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useProjectFavorites(accountId: string, memberId: string | null | undefined) {
  return useFavorites('favorite-projects.' + JSON.stringify([accountId, memberId]), Boolean(memberId))
}

export function useFavorites(key: string, enabled: boolean) {
  const favorites = useStored<string[]>(key, [])
  return {
    favorites,
    toggle(projectId: string) {
      if (!enabled) return
      const current = read<string[]>(key, [])
      const next = current.includes(projectId) ? current.filter(id => id !== projectId) : [...current, projectId]
      write(key, next)
      return next
    },
  }
}

// useSyncExternalStore needs a stable snapshot, so the serialized value is the snapshot.
function useStored<T>(key: string, fallback: T): T {
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(prefix + key) ?? '')
  if (raw === '') return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export type TipId = 'drop' | 'createProject' | 'projectMenu' | 'reorder' | 'multiselect'
export const tipIds: TipId[] = ['drop', 'createProject', 'projectMenu', 'reorder', 'multiselect']

export function useReadTips(): TipId[] {
  return useStored<TipId[]>('tips-read', [])
}

export function markTipRead(id: TipId) {
  const current = read<TipId[]>('tips-read', [])
  if (!current.includes(id)) write('tips-read', [...current, id])
}

export function showAllTips() {
  write('tips-read', [])
}

export function useNotificationsEnabled(): boolean {
  return useStored<boolean>('notifications', false)
}

export function notificationsEnabled(): boolean {
  return read<boolean>('notifications', false)
}

export function setNotificationsEnabled(value: boolean) {
  write('notifications', value)
}

const recentLimit = 5

export function useRecentSearches(): string[] {
  return useStored<string[]>('recent-searches', [])
}

export function rememberSearch(term: string) {
  const text = term.trim()
  if (text === '') return
  const next = [text, ...read<string[]>('recent-searches', []).filter((item) => item !== text)].slice(0, recentLimit)
  write('recent-searches', next)
}

export function clearRecentSearches() {
  write('recent-searches', [])
}

export function useSidebarCollapsed(): boolean {
  return useStored<boolean>('sidebar-collapsed', false)
}

export function setSidebarCollapsed(value: boolean) {
  write('sidebar-collapsed', value)
}

export type Appearance = 'light' | 'dark' | 'system'

export function useAppearance(): Appearance {
  return useStored<Appearance>('appearance', 'light')
}

export function setAppearance(value: Appearance) {
  write('appearance', value)
}

const subscribeColorScheme = (listener: () => void) => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

const getSystemDark = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false

export function useResolvedAppearance(): 'light' | 'dark' {
  const appearance = useAppearance()
  const systemDark = useSyncExternalStore(subscribeColorScheme, getSystemDark, () => false)
  if (appearance === 'system') return systemDark ? 'dark' : 'light'
  return appearance
}

export type ProjectPage = 'experiments' | 'resources'

export function useLastViews(): Record<string, ProjectPage> {
  return useStored<Record<string, ProjectPage>>('project-views', {})
}

export function rememberView(projectId: string, view: ProjectPage) {
  const views = read<Record<string, ProjectPage>>('project-views', {})
  if (views[projectId] !== view) write('project-views', { ...views, [projectId]: view })
}

export function readOpenFolders(projectId: string): string[] {
  return read<Record<string, string[]>>('open-folders', {})[projectId] ?? []
}

export function rememberOpenFolders(projectId: string, keys: string[]) {
  const all = read<Record<string, string[]>>('open-folders', {})
  if (JSON.stringify(all[projectId] ?? []) !== JSON.stringify(keys)) write('open-folders', { ...all, [projectId]: keys })
}

export function useColumnWidths(table: string): Record<string, number> {
  return useStored<Record<string, Record<string, number>>>('column-widths', {})[table] ?? {}
}

export function rememberColumnWidth(table: string, column: string, width: number) {
  const all = read<Record<string, Record<string, number>>>('column-widths', {})
  write('column-widths', { ...all, [table]: { ...all[table], [column]: width } })
}

export type ColumnLayout = { order: string[]; hidden: string[] }
const defaultColumnLayout: ColumnLayout = { order: [], hidden: [] }

export type ExportTemplate = ColumnLayout & { name: string; locale: Locale; filters: ExperimentFilters }

export function useExportTemplates(memberId: string | null | undefined) {
  const key = 'export-templates.' + JSON.stringify(memberId)
  return {
    templates: useStored<ExportTemplate[]>(key, []),
    save: (templates: ExportTemplate[]) => write(key, templates),
  }
}

export function useColumnLayout(table: string, memberId: string | null | undefined) {
  const key = 'column-layout.' + JSON.stringify([table, memberId])
  return {
    layout: useStored<ColumnLayout>(key, defaultColumnLayout),
    save: (layout: ColumnLayout) => write(key, layout),
    resetWidths: () => {
      const widths = read<Record<string, Record<string, number>>>('column-widths', {})
      delete widths[table]
      write('column-widths', widths)
    },
  }
}
