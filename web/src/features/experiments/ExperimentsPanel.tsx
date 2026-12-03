import { Alert, Button, Input, Select, Table } from 'antd'
import { apiFetch, newOperationId } from '../../api/client.ts'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { useEffect, useRef, useState } from 'react'
import { testPath, type TestDefinition } from '../../api/catalog.ts'
import { LayerDrawer } from '../../app/Layers.tsx'
import { errorMessageKey } from '../../api/errorMessages.ts'
import {
  getExperiment,
  ledgerExportUrl,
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
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from '../team/useTeam.ts'
import type { ReturnTarget } from '../search/SearchPage.tsx'
import { ExperimentDrawer } from './ExperimentDrawer.tsx'
import { syncMessageKey } from './syncMessage.ts'
import { validityText } from './validity.ts'

const pollIntervalMs = 20_000
const pageSize = 25

// Project ledger, with the legacy test scope retained for existing links and registration.
export function ExperimentsPanel({ projectId, test, canRegister }: { projectId: string; test?: TestDefinition; canRegister: boolean }) {
  const categoryId = test?.categoryId
  const testId = test?.id
  const { t, locale } = useI18n()
  const [link, setLink] = useSearchParams()
  const linkedId = link.get('test')
  const { state: team } = useTeam()
  const me = team.status === 'ready' ? team.team : undefined
  const [items, setItems] = useState<Experiment[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState<ExperimentFilters>(noFilters)
  const [draftText, setDraftText] = useState('')
  const [showMore, setShowMore] = useState(false)
  const [stale, setStale] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<string>()
  const [members, setMembers] = useState<MemberView[]>([])
  const [reloadKey, setReloadKey] = useState(0)
  const [opened, setOpened] = useState<Experiment>()
  const [form, setForm] = useState<'create' | 'edit'>()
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

  // Typing waits 300 ms before it filters; Enter and clearing apply at once through the same state.
  useEffect(() => {
    if (draftText === filters.text) return
    const timer = window.setTimeout(() => {
      setFilters((current) => ({ ...current, text: draftText }))
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [draftText, filters.text])

  useEffect(() => {
    const controller = new AbortController()
    const load = () =>
      listExperiments(projectId, categoryId, filters, page, pageSize, controller.signal, testId)
        .then((list) => {
          setItems(list.items)
          setTotal(list.total)
          setStale(list.stale)
          setFailure(undefined)
          setOpened((current) => (current ? (list.items.find((e) => e.id === current.id) ?? current) : current))
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setFailure(t(errorMessageKey(error)))
        })
        .finally(() => setLoading(false))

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

  const [linkFailure, setLinkFailure] = useState<string>()
  useEffect(() => {
    if (!linkedId) return
    const controller = new AbortController()
    getExperiment(projectId, linkedId, controller.signal)
      .then((experiment) => {
        if (controller.signal.aborted) return
        if ((categoryId && experiment.categoryId !== categoryId) || (testId && experiment.testId !== testId) || experiment.version < 1) {
          setLinkFailure(t('error.not-found'))
          return
        }
        setLinkFailure(undefined)
        setOpened(experiment)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLinkFailure(t(errorMessageKey(error)))
      })
    return () => controller.abort()
  }, [projectId, categoryId, linkedId, testId, t])

  const reload = () => setReloadKey((key) => key + 1)
  const change = (patch: Partial<ExperimentFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(1)
  }
  const active = Object.values(filters).some(Boolean) || draftText !== ''
  const clear = () => {
    setDraftText('')
    setFilters(noFilters)
    setPage(1)
  }
  const open = opened
  const [checking, setChecking] = useState(false)
  const [check, setCheck] = useState<{ checkedItems: number; issues: { itemId: string; path: string; code: string }[] }>()
  const [checkOpen, setCheckOpen] = useState(false)
  const [checkFailure, setCheckFailure] = useState<string>()
  const checkOriginals = async () => {
    setChecking(true)
    setCheckFailure(undefined)
    try {
      setCheck(await apiFetch(`/api/projects/${projectId}/maintenance/consistency`))
      setCheckOpen(true)
    } catch (error) {
      setCheckFailure(t(errorMessageKey(error)))
    } finally {
      setChecking(false)
    }
  }
  const isAdmin = me?.role === 'admin'
  // Any approved member edits basic fields; only the submitting member judges.
  const canEdit = open !== undefined
  const canJudge = open !== undefined && me?.memberId === open.registeredBy

  const syncText = (row: Experiment) => (row.syncState === 'synced' ? undefined : t(syncMessageKey(row.syncState, row.syncError)))

  return (
    <div>
      <div className="title-row">
        {total > 0 && (
          <Button href={ledgerExportUrl(projectId, categoryId, filters, locale, testId)} download>{t('ledger.exportExcel')}</Button>
        )}
        {isAdmin && !me?.offline && (
          <Button loading={checking} onClick={() => void checkOriginals()}>{t('consistency.check')}</Button>
        )}
        {canRegister && (
          <Button onClick={() => void navigate(test ? `${testPath(projectId, categoryId, testId)}/import` : `${testPath(projectId)}/import`)}>{t('import.button')}</Button>
        )}
        {canRegister && (
          <Button type="primary" onClick={openRegistration}>
            {t('ledger.register')}
          </Button>
        )}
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
      {linkFailure && <Alert type="error" title={linkFailure} role="alert" />}
      {checkFailure && <Alert type="error" title={checkFailure} role="alert" />}
      <LayerDrawer open={checkOpen} size={640} context={test?.name ?? t('nav.ledger')} title={t('consistency.check')} onClose={() => setCheckOpen(false)}>
        {check && (
          <>
            <p>{t('consistency.result', { checked: check.checkedItems, issues: check.issues.length })}</p>
            <Table
              size="small"
              pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
              dataSource={check.issues}
              rowKey={(issue) => JSON.stringify([issue.itemId, issue.path])}
              columns={[
                { title: t('consistency.item'), dataIndex: 'itemId' },
                { title: t('consistency.path'), dataIndex: 'path' },
                { title: t('consistency.issue'), render: (_, issue) => t(issue.code === 'not-found' ? 'consistency.missing' : 'consistency.mismatch') },
              ]}
            />
          </>
        )}
      </LayerDrawer>
      <form className="filters" role="search" onSubmit={(event) => { event.preventDefault(); change({ text: draftText }) }}>
        <Input
          allowClear
          value={draftText}
          aria-label={t('ledger.filter.text')}
          placeholder={t('ledger.filter.text')}
          onChange={(event) => setDraftText(event.target.value)}
        />
        <label>
          {t('ledger.filter.from')} <Input type="date" value={filters.from} onChange={(event) => change({ from: event.target.value })} />
        </label>
        <label>
          {t('ledger.filter.to')} <Input type="date" value={filters.to} onChange={(event) => change({ to: event.target.value })} />
        </label>
        <Select
          aria-label={t('ledger.col.validity')}
          style={{ minWidth: 140 }}
          value={filters.validity}
          onChange={(validity: Validity | '') => change({ validity })}
          options={[
            { value: '', label: t('ledger.col.validity') },
            ...(Object.keys(validityText) as Validity[]).map((v) => ({ value: v, label: t(validityText[v]) })),
          ]}
        />
        <Button aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}>
          {t('ledger.filter.more')}
        </Button>
        {showMore && (
          <>
            <Select
              aria-label={t('ledger.col.executor')}
              style={{ minWidth: 180 }}
              value={filters.executorId}
              onChange={(executorId: string) => change({ executorId })}
              options={[{ value: '', label: t('ledger.col.executor') }, ...members.filter((m) => m.enabled).map((m) => ({ value: m.memberId, label: m.displayName }))]}
            />
            <Input
              aria-label={t('ledger.col.model')}
              placeholder={t('ledger.col.model')}
              value={filters.model}
              onChange={(event) => change({ model: event.target.value })}
            />
          </>
        )}
      </form>
      <div className="result-strip">
        <span role="status">{t('ledger.count', { count: total })}</span>
        {active && (
          <button type="button" className="link-button" onClick={clear}>
            {t('ledger.filter.clear')}
          </button>
        )}
      </div>
      {stale && <Alert type="warning" showIcon title={t('ledger.staleNote')} style={{ margin: '12px 0' }} />}
      {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ margin: '12px 0' }} />}
      <div role="region" aria-label={t('nav.ledger')} tabIndex={0} style={{ overflowX: 'auto' }}>
        <Table<Experiment>
          scroll={{ x: 1130 }}
          rowKey="id"
          loading={loading}
          dataSource={items}
          pagination={{ current: page, pageSize, total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }}
          locale={{ emptyText: active ? t('ledger.noMatch') : t(test ? 'ledger.noRecords' : 'ledger.noEntries') }}
          columns={[
            { title: t('ledger.col.vehicle'), dataIndex: 'vin', width: 190, rowScope: 'row' },
            {
              title: t('ledger.col.name'), dataIndex: 'name', width: 180,
              render: (name: string, row) => (
                <>
                  <button type="button" className="link-button" onClick={() => setOpened(row)}>{name}</button>
                  {row.syncState !== 'synced' && <div>{syncText(row)}</div>}
                </>
              ),
            },
            {
              title: t('ledger.col.date'),
              dataIndex: 'testDate',
              render: (date: string, row) => (
                <button type="button" className="link-button" onClick={() => setOpened(row)}>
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
                <span className="nowrap">
                  <span className={`status-dot validity-${validity}`} aria-hidden="true" />{t(validityText[validity])}
                </span>
              ),
            },
            {
              title: t('ledger.col.files'),
              dataIndex: 'attachmentCount',
              align: 'right',
            },
            {
              title: t('ledger.field.comment'), dataIndex: 'comment', width: 210,
              render: (comment: string | null) => comment && (comment.length > 80 ? `${comment.slice(0, 80)}…` : comment),
            },
          ]}
        />
      </div>

      <ExperimentDrawer
        experiment={open}
        testName={open?.name ?? test?.name ?? t('nav.ledger')}
        fixedName={form === 'edit' ? (open?.testId ? open.name : undefined) : test?.name}
        form={form}
        members={members}
        onCancelForm={() => setForm(undefined)}
        onSubmitForm={async (fields: ExperimentFields) => {
          if (form === 'edit' && open) {
            await updateExperiment(projectId, open.id, open.version, fields)
          } else {
            const created = await registerExperiment(projectId, fields, categoryId && testId ? { categoryId, testId } : {}, registrationOp.current)
            setNotice(created.syncState === 'synced' ? 'published' : 'local')
            setOpened(undefined)
          }
          setForm(undefined)
          reload()
        }}
        canEdit={canEdit}
        canJudge={canJudge}
        memberId={me?.memberId ?? undefined}
        isAdmin={isAdmin}
        onClose={() => {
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
        }}
        onUploaded={reload}
        onEdit={() => setForm('edit')}
        onJudge={async (validity) => {
          if (!open) return
          await setValidity(projectId, open.id, open.version, validity)
          reload()
        }}
      />
    </div>
  )
}
