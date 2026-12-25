import { EmptyState } from '../../app/EmptyState.tsx'
import { Action } from '../../app/Action.tsx'
import { Pagination } from 'antd'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { searchProject, type SearchResult } from '../../api/search.ts'
import { ViewChoice } from '../../app/Choices.tsx'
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
  const requested = params.get('show')
  const show = requested === 'records' || requested === 'files' ? requested : 'all'
  const projectName = catalog.status === 'ready' ? catalog.catalog.projects.find((project) => project.id === projectId)?.name : undefined
  const recordPage = positivePage(params.get('rp'))
  const filePage = positivePage(params.get('fp'))
  const key = `${projectId}|${q}|${recordPage}|${filePage}`
  const [loaded, setLoaded] = useState<{ key: string; result?: SearchResult; failure?: string; last?: SearchResult }>()
  const [notice, setNotice] = useState<string>()
  const [reloadKey, setReloadKey] = useState(0)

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

  const choose = (value: string) => {
    const next = new URLSearchParams(params)
    if (value === 'all') next.delete('show')
    else next.set('show', value)
    setParams(next, { replace: true, state: location.state })
  }

  const matches = (count: number) => t(count === 1 ? 'search.match' : 'search.matches', { count })
  const group = (name: string, total: number, children: React.ReactNode, current: number, onPage: (page: number) => void, empty: string) => (
    <section aria-label={name} className="search-group">
      <h2>{name} <span className="search-count">{matches(total)}</span></h2>
      {total === 0 ? <p className="setup-intro">{empty}</p> : children}
      <nav aria-label={t('search.page', { group: name })}>
        <Pagination current={current} total={total} pageSize={pageSize} showSizeChanger={false} hideOnSinglePage onChange={onPage} />
      </nav>
    </section>
  )

  return (
    <section aria-busy={loading} className="search-results">
      <h1>{t('search.label')}</h1>
      {current?.failure && (
        <Alert
          type="error"
          showIcon
          role="alert"
          title={t('search.failed', { reason: current.failure })}
          action={<Action intent="utility" size="small" onClick={reload}>{t('common.retry')}</Action>}
          style={{ margin: '12px 0' }}
        />
      )}
      {notice && (
        <Alert
          type="error"
          showIcon
          role="alert"
          title={notice}
          action={<Action intent="utility" size="small" onClick={() => setNotice(undefined)}>{t('common.dismiss')}</Action>}
          style={{ margin: '12px 0' }}
        />
      )}
      {loading && !result && <p role="status" className="setup-intro">{t('common.loading')}</p>}
      {result && (
        <>
          {result.stale && <Alert type="warning" showIcon title={t('search.stale')} style={{ margin: '12px 0' }} />}
          {result.records.total === 0 && result.files.total === 0 ? (
            <EmptyState
              icon="search"
              title={t('search.none', { q: result.query })}
              action={<Link to={origin ?? `/experiments/${projectId}`}>{t('search.clearResults')}</Link>}
            />
          ) : (
            <>
              <p className="search-scope">{result.query !== q && <strong>“{result.query}” · </strong>}{projectName ? t('search.scope', { project: projectName }) : t('search.scopeThis')} · {matches(result.records.total + result.files.total)}</p>
              <ViewChoice scope="search" label={t('search.show')} value={show} onChange={choose} items={[
                { value: 'all', label: t('search.all') + ' ' + (result.records.total + result.files.total) },
                { value: 'records', label: t('search.records') + ' ' + result.records.total },
                { value: 'files', label: t('search.files') + ' ' + result.files.total },
              ]} />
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
