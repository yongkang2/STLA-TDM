import { Action, WidgetButton } from '../../app/Action.tsx'
import { Input, Spin, type InputRef } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { clearRecentSearches, rememberSearch, useRecentSearches } from '../../app/preferences.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useCatalog } from '../catalog/useCatalog.ts'

const debounceMs = 300

// Where the search began, so clearing it returns there.
export interface SearchOrigin {
  from?: string
}

const searchPath = (projectId: string, q: string) => `/search/${projectId}?${new URLSearchParams({ q })}`

// The project-top search field. It lives in the page shell so typing keeps focus when results replace the page.
export function ProjectSearchBar({ projectId, searching = false }: { projectId: string; searching?: boolean }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const input = useRef<InputRef>(null)
  const suggestions = useRef<HTMLUListElement>(null)
  const location = useLocation()
  const [params] = useSearchParams()
  const onResults = location.pathname.startsWith('/search/')
  const q = onResults ? (params.get('q') ?? '') : ''
  const origin = (location.state as SearchOrigin | null)?.from
  const [draft, setDraft] = useState(q)
  const timer = useRef<number>(undefined)
  const composing = useRef(false)
  const submitted = useRef(q)
  const recent = useRecentSearches()
  const [focused, setFocused] = useState(false)
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)
  const { state: catalog } = useCatalog()
  const projectName = catalog.status === 'ready' ? catalog.catalog.projects.find((project) => project.id === projectId)?.name : undefined
  useEffect(() => () => window.clearTimeout(timer.current), [location.key])

  // Global Ctrl+K / Cmd+K shortcut to focus and select the search box (Apple HIG discoverability).
  useEffect(() => {
    const onGlobalKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      event.preventDefault()
      setFocused(true)
      input.current?.focus()
      input.current?.select()
    }
    window.addEventListener('keydown', onGlobalKey)
    return () => window.removeEventListener('keydown', onGlobalKey)
  }, [])

  // A query that arrives from navigation (back, a shared link) replaces the draft; one this field just submitted does not.
  useEffect(() => {
    if (q === submitted.current) return
    submitted.current = q
    setDraft(q)
  }, [q])

  const submit = (value: string) => {
    window.clearTimeout(timer.current)
    const text = value.trim()
    if (text === '') {
      clear()
      return
    }
    if (onResults && text === q) return
    submitted.current = text
    void navigate(searchPath(projectId, text), { replace: onResults, state: { from: onResults ? origin : `${location.pathname}${location.search}` } satisfies SearchOrigin })
  }

  const clear = () => {
    window.clearTimeout(timer.current)
    submitted.current = ''
    input.current?.focus()
    setDraft('')
    if (onResults) void navigate(origin ?? `/experiments/${projectId}`)
  }

  const schedule = (value: string) => {
    window.clearTimeout(timer.current)
    if (composing.current) return
    // FL-017: Clearing the search field returns immediately with 0 ms debounce.
    if (value.trim() === '') {
      submit('')
      return
    }
    timer.current = window.setTimeout(() => submit(value), debounceMs)
  }

  return (
    <search className="project-search" onFocus={() => setFocused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}>
      <Input
        ref={input}
        type="search"
        role="searchbox"
        onClick={() => setFocused(true)}
        prefix={<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10" cy="10" r="6.75"/><path d="m15 15 5.5 5.5"/></svg>}
        value={draft}
        aria-label={t('search.label')}
        aria-keyshortcuts="Control+K Meta+K"
        placeholder={projectName ? t('search.placeholderIn', { project: projectName }) : t('search.placeholder')}
        suffix={<>
          {searching && <span role="status" aria-label={t('common.loading')}><Spin size="small" /></span>}
          {!searching && !focused && draft === '' && (
            <kbd className="search-kbd" aria-hidden="true">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          )}
          {draft !== '' && <Action intent="icon" className="search-clear" aria-label={t('search.clear')} onClick={clear}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </Action>}
        </>}
        onChange={(event) => {
          setDraft(event.target.value)
          schedule(event.target.value)
        }}
        onCompositionStart={() => {
          composing.current = true
          window.clearTimeout(timer.current)
        }}
        onCompositionEnd={(event) => {
          composing.current = false
          schedule(event.currentTarget.value)
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || composing.current) return
          if (event.key === 'ArrowDown' && !draft && recent.length) {
            event.preventDefault()
            setFocused(true)
            requestAnimationFrame(() => suggestions.current?.querySelector('button')?.focus())
          }
          if (event.key === 'Enter') {
            rememberSearch(event.currentTarget.value)
            submit(event.currentTarget.value)
          }
          if (event.key === 'Escape' && draft !== '') clear()
          else if (event.key === 'Escape') setFocused(false)
        }}
      />
      {focused && draft === '' && recent.length > 0 && (
        <div className="search-recent" role="group" aria-label={t('search.recent')}>
          <div className="search-recent-head">
            <span>{t('search.recent')}</span>
            <Action intent="inline" size="small" onClick={() => { clearRecentSearches(); input.current?.focus(); setFocused(false) }}>{t('search.recentClear')}</Action>
          </div>
          <ul ref={suggestions} onKeyDown={event => {
            if (!['ArrowUp', 'ArrowDown', 'Escape'].includes(event.key)) return
            event.preventDefault()
            const options = Array.from(event.currentTarget.querySelectorAll('button'))
            const index = options.findIndex(item => item === event.target)
            if (event.key === 'Escape' || (index === 0 && event.key === 'ArrowUp')) {
              input.current?.focus()
              if (event.key === 'Escape') setFocused(false)
            } else options[index + (event.key === 'ArrowUp' ? -1 : 1)]?.focus()
          }}>
            {recent.map((term) => (
              <li key={term}>
                <WidgetButton part="option" onClick={() => { setDraft(term); rememberSearch(term); submit(term); input.current?.focus(); setFocused(false) }}>{term}</WidgetButton>
              </li>
            ))}
          </ul>
        </div>
      )}
    </search>
  )
}
