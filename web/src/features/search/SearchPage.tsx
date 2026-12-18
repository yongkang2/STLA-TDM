import { Button, Pagination } from 'antd'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { searchProject, type SearchResult } from '../../api/search.ts'
import { Spring1D, springPresets } from '../../app/spring.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { Highlight } from '../../app/Highlight.tsx'
import { UploadItemRow } from '../uploads/UploadItemRow.tsx'
import type { SearchOrigin } from './ProjectSearchBar.tsx'
import './search.css'

const pageSize = 10

const positivePage = (value: string | null) => Math.max(1, Number.parseInt(value ?? '1', 10) || 1)

// Where a record opens from search, and where closing it returns to.
export interface ReturnTarget {
  returnTo?: { to: string; state: SearchOrigin | null }
}

// Results of the project-top search: test records and project files in separate groups, each with its own paging.
export function SearchPage({ onLoadingChange }: { onLoadingChange?: (loading: boolean) => void } = {}) {
  const { t } = useI18n()
  const { projectId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const { state: catalog } = useCatalog()
  const q = (params.get('q') ?? '').trim()
  const show = params.get('show') === 'records' || params.get('show') === 'files' ? params.get('show') : 'all'
  const projectName = catalog.status === 'ready' ? catalog.catalog.projects.find((project) => project.id === projectId)?.name : undefined
  const recordPage = positivePage(params.get('rp'))
  const filePage = positivePage(params.get('fp'))
  const key = `${projectId}|${q}|${recordPage}|${filePage}`
  const [loaded, setLoaded] = useState<{ key: string; result?: SearchResult; failure?: string; last?: SearchResult }>()
  const [notice, setNotice] = useState<string>()
  const [reloadKey, setReloadKey] = useState(0)
  const switchRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLSpanElement>(null)
  const thumbSpringX = useRef<Spring1D | null>(null)
  const thumbSpringW = useRef<Spring1D | null>(null)
  const thumbInit = useRef(false)

  useEffect(() => () => {
    thumbSpringX.current?.stop()
    thumbSpringW.current?.stop()
  }, [])

  // REL-003: Spring sliding thumb for SearchPage filter switch (all/records/files).
  useLayoutEffect(() => {
    const bar = switchRef.current
    const thumb = thumbRef.current
    if (!bar || !thumb) return
    const active = bar.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!active) return
    const barRect = bar.getBoundingClientRect()
    const box = active.getBoundingClientRect()
    if (box.width === 0) return
    const nextX = box.left - barRect.left
    const nextW = box.width
    thumb.style.height = `${box.height}px`
    thumb.style.opacity = '1'
    let curX = nextX
    if (!thumbSpringX.current) thumbSpringX.current = new Spring1D(nextX, { ...springPresets.tabElastic, precision: 0.1 })
    if (!thumbSpringW.current) thumbSpringW.current = new Spring1D(nextW, { ...springPresets.tabElastic, precision: 0.1 })
    thumbSpringX.current.onUpdate((v) => { curX = v; thumb.style.transform = `translate3d(${curX.toFixed(1)}px, 0, 0)` })
    thumbSpringW.current.onUpdate((w) => { thumb.style.width = `${w.toFixed(1)}px` })
    if (!thumbInit.current) {
      thumbInit.current = true
      thumbSpringX.current.setImmediate(nextX)
      thumbSpringW.current.setImmediate(nextW)
    } else {
      thumbSpringX.current.setTarget(nextX)
      thumbSpringW.current.setTarget(nextW)
    }
  }, [show, loaded])

  useEffect(() => {
    if (q === '') return
    const controller = new AbortController()
    onLoadingChange?.(true)
    searchProject(projectId, q, recordPage, filePage, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setLoaded({ key, result }) })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoaded((current) => ({ key, failure: t(errorMessageKey(error)), last: current?.result ?? current?.last }))
      }).finally(() => { if (!controller.signal.aborted) onLoadingChange?.(false) })
    return () => controller.abort()
  }, [projectId, q, recordPage, filePage, key, reloadKey, t, onLoadingChange])

  const reload = useCallback(() => setReloadKey((value) => value + 1), [])

  if (catalog.status === 'ready' && !catalog.catalog.projects.some((project) => project.id === projectId)) return <Navigate to="/experiments" replace />
  if (q === '') return <Navigate to={`/experiments/${projectId}`} replace />

  const current = loaded?.key === key ? loaded : undefined
  // Earlier results stay readable while a new query or page loads, or when it fails.
  const result = current?.result ?? loaded?.result ?? loaded?.last
  const loading = !current
  const origin = (location.state as SearchOrigin | null)?.from
  const resetParams = new URLSearchParams(params)
  resetParams.delete('rp')
  resetParams.delete('fp')
  const returnState: ReturnTarget = { returnTo: { to: `${location.pathname}?${resetParams}`, state: { from: origin } } }
  const page = (name: 'rp' | 'fp', value: number) => {
    const next = new URLSearchParams(params)
    next.set(name, String(value))
    setParams(next, { replace: true, state: location.state })
  }

  const choose = (value: 'all' | 'records' | 'files') => {
    const next = new URLSearchParams(params)
    if (value === 'all') next.delete('show')
    else next.set('show', value)
    setParams(next, { replace: true, state: location.state })
  }

  const group = (name: string, total: number, children: React.ReactNode, current: number, onPage: (page: number) => void, empty: string) => (
    <section aria-label={name} className="search-group">
      <h2>{name} <span className="search-count">{t('search.matches', { count: total })}</span></h2>
      {total === 0 ? <p className="setup-intro">{empty}</p> : children}
      <nav aria-label={t('search.page', { group: name })}>
        <Pagination current={current} total={total} pageSize={pageSize} showSizeChanger={false} hideOnSinglePage onChange={onPage} />
      </nav>
    </section>
  )

  return (
    <section aria-busy={loading} className="search-results">
      <h1>{t('search.label')}</h1>
      {(current?.failure ?? notice) && (
        <Alert
          type="error"
          showIcon
          role="alert"
          title={current?.failure ? t('search.failed', { reason: current.failure }) : notice}
          action={<Button size="small" onClick={() => { setNotice(undefined); reload() }}>{t('common.retry')}</Button>}
          style={{ margin: '12px 0' }}
        />
      )}
      {loading && !result && <p role="status" className="setup-intro">{t('common.loading')}</p>}
      {result && (
        <>
          {result.stale && <Alert type="warning" showIcon title={t('search.stale')} style={{ margin: '12px 0' }} />}
          {result.records.total === 0 && result.files.total === 0 ? (
            <div>
              <p role="status" className="setup-intro">{t('search.none', { q: result.query })}</p>
              <Link to={origin ?? `/experiments/${projectId}`}>{t('search.clearResults')}</Link>
            </div>
          ) : (
            <>
              <p className="search-scope">{projectName ? t('search.scope', { project: projectName }) : t('search.scopeThis')} · {t('search.matches', { count: result.records.total + result.files.total })}</p>
              <div ref={switchRef} className="search-switch" role="group" aria-label={t('search.show')}>
                <span ref={thumbRef} className="search-switch-thumb" aria-hidden="true" />
                {([['all', t('search.all'), result.records.total + result.files.total], ['records', t('search.records'), result.records.total], ['files', t('search.files'), result.files.total]] as const).map(([value, label, count]) => (
                  <button key={value} type="button" aria-pressed={show === value} onClick={() => choose(value)}>{label} <span>{count}</span></button>
                ))}
              </div>
              {show !== 'files' && group(t('search.records'), result.records.total, (
                <ul className="search-records">
                  {result.records.items.map((record) => (
                    <li key={record.id}>
                      <Link to={`/experiments/${projectId}?test=${encodeURIComponent(record.id)}`} state={returnState}><Highlight text={[record.vin, record.name].filter(Boolean).join(' · ')} query={result.query} /></Link>
                      <span className="upload-meta"> {record.testDate}</span>
                    </li>
                  ))}
                </ul>
              ), recordPage, (value) => page('rp', value), t('search.noRecords'))}
              {show !== 'records' && group(t('search.files'), result.files.total, (
                <ul className="upload-list">
                  {result.files.items.map((file) => (
                    <UploadItemRow
                      key={file.item.itemId}
                      projectId={projectId}
                      item={file.item}
                      matches={file.matches}
                      query={result.query}
                      canWithdraw={false}
                      extra={file.source === 'record' && file.recordId ? (
                        <>
                          <div className="upload-meta">{t('resources.ofRecord', { record: [file.vin, file.testName].filter(Boolean).join(' · '), date: file.testDate ?? '' })}</div>
                          <Link to={`/experiments/${projectId}?test=${encodeURIComponent(file.recordId)}`} state={returnState}>{t('resources.openRecord')}</Link>
                        </>
                      ) : (
                        <div className="upload-meta">
                          {file.folderPath.slice(0, -1).map((name, index) => <span key={index}>{name} / </span>)}
                          {file.folderId && file.folderPath.length > 0 && <Link to={`/resources/${projectId}/${file.folderId}`}>{file.folderPath.at(-1)}</Link>}
                        </div>
                      )}
                      onChanged={reload}
                      onFailure={setNotice}
                    />
                  ))}
                </ul>
              ), filePage, (value) => page('fp', value), t('search.noFiles'))}
            </>
          )}
        </>
      )}
    </section>
  )
}
