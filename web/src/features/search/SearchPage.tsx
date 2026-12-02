import { Alert, Button, Pagination, Spin } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { searchProject, type SearchFile, type SearchResult } from '../../api/search.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useCatalog } from '../catalog/useCatalog.ts'
import { useTeam } from '../team/useTeam.ts'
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
export function SearchPage() {
  const { t } = useI18n()
  const { projectId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const { state: catalog } = useCatalog()
  const { state: team } = useTeam()
  const me = team.status === 'ready' ? team.team : undefined
  const q = (params.get('q') ?? '').trim()
  const recordPage = positivePage(params.get('rp'))
  const filePage = positivePage(params.get('fp'))
  const key = `${projectId}|${q}|${recordPage}|${filePage}`
  const [loaded, setLoaded] = useState<{ key: string; result?: SearchResult; failure?: string; last?: SearchResult }>()
  const [notice, setNotice] = useState<string>()
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (q === '') return
    const controller = new AbortController()
    searchProject(projectId, q, recordPage, filePage, controller.signal)
      .then((result) => setLoaded({ key, result }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoaded((current) => ({ key, failure: t(errorMessageKey(error)), last: current?.result ?? current?.last }))
      })
    return () => controller.abort()
  }, [projectId, q, recordPage, filePage, key, reloadKey, t])

  const reload = useCallback(() => setReloadKey((value) => value + 1), [])

  if (catalog.status === 'ready' && !catalog.catalog.projects.some((project) => project.id === projectId)) return <Navigate to="/experiments" replace />
  if (q === '') return <Navigate to={`/experiments/${projectId}`} replace />

  const current = loaded?.key === key ? loaded : undefined
  // Earlier results stay readable while a new query or page loads, or when it fails.
  const result = current?.result ?? loaded?.result ?? loaded?.last
  const loading = !current
  const origin = (location.state as SearchOrigin | null)?.from
  const returnState: ReturnTarget = { returnTo: { to: `${location.pathname}${location.search}`, state: { from: origin } } }
  const page = (name: 'rp' | 'fp', value: number) => {
    const next = new URLSearchParams(params)
    next.set(name, String(value))
    setParams(next, { replace: true, state: location.state })
  }
  const canWithdraw = (file: SearchFile) => me?.role === 'admin' || file.item.uploadedBy === me?.memberId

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
      {loading && !result && <Spin size="small" aria-label={t('common.loading')} />}
      {result && (
        <>
          {result.stale && <Alert type="warning" showIcon title={t('search.stale')} style={{ margin: '12px 0' }} />}
          {result.records.total === 0 && result.files.total === 0 ? (
            <p role="status" className="setup-intro">{t('search.none', { q: result.query })}</p>
          ) : (
            <>
              {group(t('search.records'), result.records.total, (
                <ul className="search-records">
                  {result.records.items.map((record) => (
                    <li key={record.id}>
                      <Link to={`/experiments/${projectId}?test=${encodeURIComponent(record.id)}`} state={returnState}>{[record.vin, record.name].filter(Boolean).join(' · ')}</Link>
                      <span className="upload-meta"> {record.testDate}</span>
                    </li>
                  ))}
                </ul>
              ), recordPage, (value) => page('rp', value), t('search.noRecords'))}
              {group(t('search.files'), result.files.total, (
                <ul className="upload-list">
                  {result.files.items.map((file) => (
                    <UploadItemRow
                      key={file.item.itemId}
                      projectId={projectId}
                      item={file.item}
                      matches={file.matches}
                      canWithdraw={canWithdraw(file)}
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
