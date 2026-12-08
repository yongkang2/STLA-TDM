import { Alert, Button, Select, Table } from 'antd'
import { ApiError, newOperationId } from '../../api/client.ts'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { useEffect, useRef, useState } from 'react'
import { type TestDefinition } from '../../api/catalog.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import {
  getExperiment,
  listExperiments,
  registerExperiment,
  setValidity,
  updateExperiment,
  type Experiment,
  noFilters,
  type ExperimentFields,
  type ExperimentFilters,
  type Validity,
} from '../../api/experiments.ts'
import { getMembers, type MemberView } from '../../api/team.ts'
import type { RecycleTarget } from '../../api/recycle.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from '../team/useTeam.ts'
import type { ReturnTarget } from '../search/SearchPage.tsx'
import { RecycleDialog } from '../catalog/RecycleDialog.tsx'
import { ExperimentDrawer } from './ExperimentDrawer.tsx'
import { syncMessageKey } from './syncMessage.ts'
import { validityText } from './validity.ts'

const pollIntervalMs = 20_000
const pageSize = 25

// Project ledger, with the legacy test scope retained for existing links and registration.
export function ExperimentsPanel({ projectId, test, canRegister }: { projectId: string; test?: TestDefinition; canRegister: boolean }) {
  const categoryId = test?.categoryId
  const testId = test?.id
  const { t } = useI18n()
  const [link, setLink] = useSearchParams()
  const linkedId = link.get('test')
  const { state: team } = useTeam()
  const me = team.status === 'ready' ? team.team : undefined
  const [items, setItems] = useState<Experiment[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState<ExperimentFilters>(noFilters)
  const [stale, setStale] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<string>()
  const [members, setMembers] = useState<MemberView[]>([])
  const [reloadKey, setReloadKey] = useState(0)
  const [opened, setOpened] = useState<Experiment>()
  const [initialTab, setInitialTab] = useState<'details' | 'files'>('details')
  const [form, setForm] = useState<'create' | Experiment>()
  const [recycle, setRecycle] = useState<RecycleTarget>()
  const [notice, setNotice] = useState<'published' | 'local'>()
  // One operation ID per registration form, so retrying a save after a failure cannot register the entry twice.
  const registrationOp = useRef('')
  const openRegistration = () => {
    registrationOp.current = newOperationId()
    setNotice(undefined)
    setForm('create')
  }
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const controller = new AbortController()
    const load = () =>
      listExperiments(projectId, categoryId, filters, page, pageSize, controller.signal, testId)
        .then((list) => {
          if (controller.signal.aborted) return
          setItems(list.items)
          setTotal(list.total)
          setStale(list.stale)
          setFailure(undefined)
          setOpened((current) => (current ? (list.items.find((e) => e.id === current.id) ?? current) : current))
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setFailure(t(errorMessageKey(error)))
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })

    void load()
    const timer = window.setInterval(() => void load(), pollIntervalMs)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [projectId, categoryId, filters, page, reloadKey, testId, t])

  useEffect(() => {
    getMembers()
      .then((roster) => setMembers(roster.members))
      .catch(() => undefined)
  }, [])

  const [linkFailure, setLinkFailure] = useState<MessageKey>()
  useEffect(() => {
    if (!linkedId) return
    const controller = new AbortController()
    getExperiment(projectId, linkedId, controller.signal)
      .then((experiment) => {
        if (controller.signal.aborted) return
        if ((categoryId && experiment.categoryId !== categoryId) || (testId && experiment.testId !== testId) || experiment.version < 1) {
          setOpened(undefined)
          setLinkFailure('error.not-found')
          return
        }
        setLinkFailure(undefined)
        setOpened(experiment)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 404) setOpened(undefined)
        setLinkFailure(errorMessageKey(error))
      })
    return () => controller.abort()
  }, [projectId, categoryId, linkedId, testId])

  const viewedId = form ? undefined : opened?.id
  useEffect(() => {
    if (!viewedId) return
    const controller = new AbortController()
    const timer = window.setInterval(() => {
      void getExperiment(projectId, viewedId, controller.signal).catch((error: unknown) => {
        if (controller.signal.aborted || !(error instanceof ApiError) || error.status !== 404) return
        setOpened((current) => current?.id === viewedId ? undefined : current)
        setRecycle((current) => current?.recordId === viewedId ? undefined : current)
        setLinkFailure(errorMessageKey(error))
      })
    }, pollIntervalMs)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [projectId, viewedId])

  const reload = () => setReloadKey((key) => key + 1)
  const change = (patch: Partial<ExperimentFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(1)
  }
  const active = Boolean(filters.validity)
  const open = opened
  const editing = typeof form === 'object' ? form : undefined
  const isAdmin = me?.role === 'admin'
  const canRecycle = isAdmin && !me?.offline && open && open.version > 0
  // Any approved member edits basic fields; only the submitting member judges.
  const canEdit = canRegister && open !== undefined
  const canJudge = canRegister && open !== undefined && me?.memberId === open.registeredBy

  const syncText = (row: Experiment) => (row.syncState === 'synced' ? undefined : t(syncMessageKey(row.syncState, row.syncError)))
  const openRecord = (row: Experiment, tab: 'details' | 'files' = 'details') => {
    setInitialTab(tab)
    setLinkFailure(undefined)
    setOpened(row)
  }
  const closeDrawer = () => {
    setInitialTab('details')
    setOpened(undefined)
    setForm(undefined)
    if (linkedId) {
      const back = (location.state as ReturnTarget | null)?.returnTo
      if (back) {
        void navigate(back.to, { replace: true, state: back.state })
        return
      }
      const next = new URLSearchParams(link)
      next.delete('test')
      setLink(next, { replace: true })
    }
  }

  return (
    <div className="ledger-panel">
      <div className="ledger-toolbar">
        <h2>{t('project.registration')} <span className="search-count" role="status">{t('ledger.count', { count: total })}</span></h2>
        <Select aria-label={t('ledger.col.validity')} style={{ minWidth: 140 }} value={filters.validity} onChange={(validity: Validity | '') => change({ validity })} options={[{ value: '', label: t('ledger.col.validity') }, ...(Object.keys(validityText) as Validity[]).map(v => ({ value: v, label: t(validityText[v]) }))]} />
        <Button type="primary" disabled={!canRegister} onClick={openRegistration}>{t('ledger.register')}</Button>
      </div>
      {notice && (
        <Alert
          role="status"
          type={notice === 'published' ? 'success' : 'warning'}
          showIcon
          closable
          title={t(notice === 'published' ? 'ledger.published' : 'ledger.savedLocally')}
          onClose={() => setNotice(undefined)}
          style={{ margin: '12px 0' }}
        />
      )}
      {linkFailure && <Alert type="error" title={t(linkFailure)} role="alert" />}
      {stale && <Alert type="warning" showIcon title={t('ledger.staleNote')} style={{ margin: '12px 0' }} />}
      {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ margin: '12px 0' }} />}
      <div role="region" aria-label={t('project.registration')} aria-busy={loading} tabIndex={0} style={{ overflowX: 'auto' }}>
        <Table<Experiment>
          scroll={{ x: 1130 }}
          rowKey="id"
          dataSource={items}
          pagination={{ current: page, pageSize, total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }}
          locale={{ emptyText: (
            <div className="ledger-empty">
              <p role="status">{t(loading ? 'common.loading' : active ? 'ledger.noMatch' : test ? 'ledger.noRecords' : 'ledger.noEntries')}</p>
              {!loading && (active ? <Button onClick={() => change({ validity: '' })}>{t('ledger.clearFilter')}</Button>
                : canRegister && <Button onClick={openRegistration}>{t('ledger.addFirst')}</Button>)}
            </div>
          ) }}
          columns={[
            { title: t('ledger.col.vehicle'), dataIndex: 'vin', width: 190, rowScope: 'row', fixed: 'left' },
            {
              title: t('ledger.col.name'), dataIndex: 'name', width: 180,
              render: (name: string, row) => (
                <>
                  <button type="button" className="link-button" onClick={() => openRecord(row)}>{name}</button>
                  {row.syncState !== 'synced' && <div className="upload-meta">{syncText(row)}</div>}
                </>
              ),
            },
            {
              title: t('ledger.col.date'),
              dataIndex: 'testDate',
              render: (date: string, row) => (
                <button type="button" className="link-button" onClick={() => openRecord(row)}>
                  {date || '-'}
                </button>
              ),
            },
            { title: t('ledger.col.executor'), dataIndex: 'executorName' },
            { title: t('ledger.field.battery'), dataIndex: 'batteryConfig' },
            {
              title: t('ledger.col.validity'),
              dataIndex: 'validity',
              render: (validity: Validity) => (
                <span className="ledger-validity" data-validity={validity}>
                  <span aria-hidden="true">{validity === 'valid' ? '✓' : validity === 'invalid' ? '×' : '◷'}</span>{t(validityText[validity])}
                </span>
              ),
            },
            {
              title: t('ledger.col.files'),
              dataIndex: 'attachmentCount',
              align: 'right',
              render: (count: number, row) => (
                <button type="button" className="ledger-attachment" aria-label={`${t('ledger.col.files')}: ${count ?? 0}`} onClick={() => openRecord(row, 'files')}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="m8 13 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l9-9 M6 15l8-8" /></svg>{count ?? 0}
                </button>
              ),
            },
            {
              title: t('ledger.field.comment'), dataIndex: 'comment', width: 210,
              render: (comment: string | null) => comment && (comment.length > 80 ? `${comment.slice(0, 80)}…` : comment),
            },
          ]}
        />
      </div>

      <ExperimentDrawer
        experiment={editing ?? open}
        initialTab={initialTab}
        testName={open?.name ?? test?.name ?? t('project.registration')}
        fixedName={editing ? (editing.testId ? editing.name : undefined) : test?.name}
        form={editing ? 'edit' : form === 'create' ? 'create' : undefined}
        members={members}
        onCancelForm={() => setForm(undefined)}
        onSubmitForm={async (fields: ExperimentFields) => {
          if (editing) {
            const updated = await updateExperiment(projectId, editing.id, editing.version, fields)
            setOpened((current) => current?.id === editing.id ? updated : current)
          } else {
            const created = await registerExperiment(projectId, fields, categoryId && testId ? { categoryId, testId } : {}, registrationOp.current)
            setNotice(created.syncState === 'synced' ? 'published' : 'local')
            setOpened(undefined)
          }
          setForm(undefined)
          reload()
        }}
        canEdit={canEdit}
        readOnly={!canRegister}
        canJudge={canJudge}
        memberId={me?.memberId ?? undefined}
        isAdmin={isAdmin}
        recycleConfirmation={recycle && <RecycleDialog inline target={recycle} onClose={() => setRecycle(undefined)} onChanged={(committed) => {
          if (committed) closeDrawer()
          reload()
        }} />}
        onRecycle={canRecycle ? () => setRecycle({ recordId: open.id, projectId, name: open.name, version: open.version }) : undefined}
        onClose={closeDrawer}
        onUploaded={reload}
        onEdit={() => setForm(open)}
        onJudge={async (validity) => {
          if (!open) return
          const updated = await setValidity(projectId, open.id, open.version, validity)
          setOpened((current) => current?.id === open.id ? updated : current)
          reload()
        }}
      />
    </div>
  )
}
