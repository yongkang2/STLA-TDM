import { Button, Input } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { useI18n } from '../../i18n/useI18n.ts'

const debounceMs = 300

// Where the search began, so clearing it returns there.
export interface SearchOrigin {
  from?: string
}

const searchPath = (projectId: string, q: string) => `/search/${projectId}?${new URLSearchParams({ q })}`

// The project-top search field. It lives in the page shell so typing keeps focus when results replace the page.
export function ProjectSearchBar({ projectId }: { projectId: string }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const onResults = location.pathname.startsWith('/search/')
  const q = onResults ? (params.get('q') ?? '') : ''
  const origin = (location.state as SearchOrigin | null)?.from
  const [draft, setDraft] = useState(q)
  const timer = useRef<number>(undefined)
  const composing = useRef(false)
  const submitted = useRef(q)
  useEffect(() => () => window.clearTimeout(timer.current), [location.key])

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
    setDraft('')
    if (onResults) void navigate(origin ?? `/experiments/${projectId}`)
  }

  const schedule = (value: string) => {
    window.clearTimeout(timer.current)
    if (!composing.current) timer.current = window.setTimeout(() => submit(value), debounceMs)
  }

  return (
    <search className="project-search">
      <Input
        type="search"
        value={draft}
        aria-label={t('search.label')}
        placeholder={t('search.placeholder')}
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
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && !composing.current) submit(event.currentTarget.value)
          if (event.key === 'Escape' && draft !== '') clear()
        }}
      />
      {draft !== '' && <Button type="text" onClick={clear}>{t('search.clear')}</Button>}
    </search>
  )
}
