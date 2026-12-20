import { Action } from '../../app/Action.tsx'
import { Select, Table } from 'antd'
import { ActionMenu, MenuIcon } from '../../app/ContextMenu.tsx'
import { useContextMenu } from '../../app/useContextMenu.tsx'
import { LoadingSkeleton } from '../../app/LoadingSkeleton.tsx'
import { useTableOverflow } from '../../app/TableOverflow.tsx'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useDelayedBusy, useListMotion } from '../../app/motion.ts'
import { RollingText } from '../../app/RollingNumber.tsx'
import { ResizableHeaderCell, SortHeader } from '../../app/TableColumns.tsx'
import { headerCell, nextSort, useResizableColumns, type SortState } from '../../app/columnSizing.ts'
import { useToast } from '../../app/useToast.ts'
import { readViewCache, writeViewCache } from '../../app/viewCache.ts'
import { ApiError, newOperationId } from '../../api/client.ts'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { useEffect, useRef, useState } from 'react'
import { type TestDefinition } from '../../api/catalog.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import {
  getExperiment,
  getBatteryOptions,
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
import { keepIfEqual, startPolling } from '../../app/polling.ts'
import { useTeam } from '../team/useTeam.ts'
import type { ReturnTarget } from '../search/SearchPage.tsx'
import { RecycleDialog } from '../catalog/RecycleDialog.tsx'
import { ExperimentDrawer } from './ExperimentDrawer.tsx'
import { syncMessageKey } from './syncMessage.ts'
import { validityText } from './validity.ts'

const pollIntervalMs = 20_000
const pageSize = 25

type LedgerColumn = 'vehicle' | 'name' | 'date' | 'executor' | 'battery' | 'validity' | 'files' | 'comment'
const ledgerWidths: Record<LedgerColumn, number> = { vehicle: 190, name: 260, date: 120, executor: 140, battery: 140, validity: 120, files: 90, comment: 210 }

const ledgerLimits: Record<LedgerColumn, [number, number]> = {
  vehicle: [120, 320], name: [180, 480], date: [120, 180], executor: [110, 240],
  battery: [120, 320], validity: [110, 160], files: [80, 120], comment: [140, 480],
}

// Project ledger, with the legacy test scope retained for existing links and registration.
export function ExperimentsPanel({ projectId, test, canRegister }: { projectId: string; test?: TestDefinition; canRegister: boolean }) {
  const categoryId = test?.categoryId
  const testId = test?.id
  const { t } = useI18n()
  const [link, setLink] = useSearchParams()
  const linkedId = link.get('test')
  const { state: team } = useTeam()
  const me = team.status === 'ready' ? team.team : undefined
  const [filters, setFilters] = useState<ExperimentFilters>(noFilters)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<SortState<LedgerColumn>>({ key: 'date', order: 'descend' })
  const columns = useResizableColumns('ledger', ledgerWidths, ledgerLimits)
  const viewKey = `ledger/${projectId}/${categoryId}/${testId}/${page}/${JSON.stringify(filters)}/${sort.key}${sort.order}`
  const cached = readViewCache<{ items: Experiment[]; total: number; stale: boolean }>(viewKey)
  const [items, setItems] = useState<Experiment[]>(cached?.items ?? [])
  const [total, setTotal] = useState(cached?.total)
  const [stale, setStale] = useState(cached?.stale ?? false)
  const [pending, setPending] = useState(true)
  const loading = pending && total === undefined
  const updating = useDelayedBusy(pending && total !== undefined, 250, 300)
  const [failure, setFailure] = useState<string>()
  const [members, setMembers] = useState<MemberView[]>([])
  const [batteryOptions, setBatteryOptions] = useState<string[]>([])
  const [form, setForm] = useState<'create' | Experiment>()
  useEffect(() => {
    if (!form) return
    const controller = new AbortController()
    void getBatteryOptions(projectId, controller.signal).then((values) => {
      if (!controller.signal.aborted) setBatteryOptions(values)
    }).catch(() => undefined)
    return () => controller.abort()
  }, [projectId, form])
  const [reloadKey, setReloadKey] = useState(0)
  const [opened, setOpened] = useState<Experiment>()
  const [initialTab, setInitialTab] = useState<'details' | 'files'>('details')
  const [recycle, setRecycle] = useState<RecycleTarget>()
  const [notice, setNotice] = useState<'published' | 'local'>()
  // One operation ID per registration form, so retrying a save after a failure cannot register the entry twice.
  const registrationOp = useRef('')
  const openRegistration = () => {
    registrationOp.current = newOperationId()
    setNotice(undefined)
    setForm('create')
  }
  const regionRef = useRef<HTMLDivElement>(null)
  useTableOverflow(regionRef, items)
  const listIntentRef = useListMotion(regionRef, `${projectId}/${categoryId}/${testId}/${page}`, `${sort.key}${sort.order}`)
  const toast = useToast()
  const contextMenu = useContextMenu()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const controller = new AbortController()
    const earlier = readViewCache<{ items: Experiment[]; total: number; stale: boolean }>(viewKey)
    // Keep the last table mounted while a sort refreshes so the active header retains keyboard focus.
    // oxlint-disable-next-line react/set-state-in-effect -- The request effect marks the rendered table busy before starting the fetch.
    setPending(true)
    setFailure(undefined)
    if (earlier) {
      setItems(earlier.items)
      setTotal(earlier.total)
      setStale(earlier.stale)
    }
    const load = () =>
      listExperiments(projectId, categoryId, filters, page, pageSize, controller.signal, testId, sort)
        .then((list) => {
          if (controller.signal.aborted) return
          writeViewCache(viewKey, { items: list.items, total: list.total, stale: list.stale })
          setItems((current) => keepIfEqual(current, list.items))
          setTotal(list.total)
          setStale(list.stale)
          setFailure(undefined)
          setOpened((current) => (current ? keepIfEqual(current, list.items.find((e) => e.id === current.id) ?? current) : current))
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setFailure(t(errorMessageKey(error)))
        })
        .finally(() => { if (!controller.signal.aborted) setPending(false) })

    void load()
    const stop = startPolling(() => void load(), pollIntervalMs)
    return () => {
      controller.abort()
      stop()
    }
  }, [projectId, categoryId, filters, page, reloadKey, testId, viewKey, t, sort])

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
    const stop = startPolling(() => {
      void getExperiment(projectId, viewedId, controller.signal).catch((error: unknown) => {
        if (controller.signal.aborted || !(error instanceof ApiError) || error.status !== 404) return
        setOpened((current) => current?.id === viewedId ? undefined : current)
        setRecycle((current) => current?.recordId === viewedId ? undefined : current)
        setLinkFailure(errorMessageKey(error))
      })
    }, pollIntervalMs)
    return () => {
      controller.abort()
      stop()
    }
  }, [projectId, viewedId])

  const reload = () => setReloadKey((key) => key + 1)
  const change = (patch: Partial<ExperimentFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(1)
  }
  const active = Boolean(filters.validity)
  const changeSort = () => {
    setSort((current) => nextSort(current, 'date'))
    setPage(1)
  }
  const column = (key: LedgerColumn, label: string) => ({
    key,
    title: <SortHeader label={label} order={sort.key === key ? sort.order : undefined} onSort={key === 'date' ? changeSort : undefined} onNudge={(delta) => columns.nudge(key, delta)} />,
    width: columns.width(key),
    onHeaderCell: () => headerCell(columns.resize(key), sort.key === key ? sort.order : undefined),
  })
  const open = opened
  const editing = typeof form === 'object' ? form : undefined
  const isAdmin = me?.role === 'admin'
  const canRecycle = isAdmin && !me?.offline && open && open.version > 0
  // Any approved member edits basic fields; only the submitting member judges.
  const canEdit = canRegister && open !== undefined
  const canJudge = canRegister && open !== undefined && me?.memberId === open.registeredBy

  const drawerTrigger = useRef<HTMLElement | null>(null)
  const syncText = (row: Experiment) => (row.syncState === 'synced' ? undefined : t(syncMessageKey(row.syncState, row.syncError)))
  const openRecord = (row: Experiment, tab: 'details' | 'files' = 'details') => {
    if (!opened && document.activeElement instanceof HTMLElement) {
      drawerTrigger.current = document.activeElement
    }
    setInitialTab(tab)
    setLinkFailure(undefined)
    setOpened(row)
  }
  const recycleRecord = (row: Experiment) => setRecycle({ recordId: row.id, projectId, name: row.name, version: row.version })
  const actions = (row: Experiment) => {
    const reason = me?.offline ? t('menu.offlineReason') : row.version <= 0 ? t('ledger.publishFirst') : undefined
    return [
      { key: 'details', icon: <MenuIcon action="open" />, label: t('ledger.viewDetails'), onClick: () => openRecord(row) },
      { key: 'files', icon: <MenuIcon action="folder" />, label: t('ledger.viewFiles'), onClick: () => openRecord(row, 'files') },
      { key: 'edit', icon: <MenuIcon action="edit" />, disabled: !canRegister,
        label: canRegister ? t('ledger.edit') + '…' : t('ledger.edit') + '… · ' + t('menu.archivedReason'),
        onClick: () => { openRecord(row); setForm(row) } },
      ...(isAdmin ? [{ key: 'recycle', icon: <MenuIcon action="delete" />, danger: true, disabled: Boolean(reason),
        label: t('recycle.move') + '…' + (reason ? ' · ' + reason : ''),
        onClick: () => { openRecord(row); recycleRecord(row) } }] : []),
    ]
  }
  const closeDrawer = () => {
    // UX-005 & FL-019 B: Preserve exact page, table scroll, window scroll, and restore focus to entry trigger.
    setInitialTab('details')
    setOpened(undefined)
    setForm(undefined)
    const trigger = drawerTrigger.current
    drawerTrigger.current = null
    if (trigger?.isConnected) {
      requestAnimationFrame(() => trigger.focus({ preventScroll: true }))
    }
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
        <h2>{t('project.registration')} {total !== undefined && <span className="search-count" role="status"><RollingText format={(n) => t(n === 1 ? 'ledger.singleCount' : 'ledger.count', { count: n })} values={[total]} /></span>}{updating && <span className="updating-note" role="status">{t('common.updating')}</span>}</h2>
        <Select variant="borderless" className="validity-filter" aria-label={t('ledger.col.validity')} value={filters.validity} onChange={(validity: Validity | '') => change({ validity })} options={[{ value: '', label: t('ledger.all') }, ...(Object.keys(validityText) as Validity[]).map(v => ({ value: v, label: t(validityText[v]) }))]} />
        <Action intent="primary" disabled={!canRegister} onClick={openRegistration}>{t('ledger.register')}</Action>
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
      {failure && <Alert type="error" title={total === undefined ? failure : t('ledger.refreshFailed') + ' ' + failure}
        action={<Action intent="utility" onClick={reload}>{t('common.retry')}</Action>} role="alert" style={{ margin: '12px 0' }} />}
      <div ref={regionRef} role="region" aria-label={t('project.registration')} aria-busy={pending} tabIndex={0} style={{ position: 'relative' }}>
        {loading && <LoadingSkeleton />}
        {total !== undefined && <Table<Experiment>
          className="data-table"
          style={{ '--vehicle-width': columns.width('vehicle') + 'px' } as React.CSSProperties}
          tableLayout="fixed"
          components={{ header: { cell: ResizableHeaderCell } }}
          scroll={{ x: columns.total(Object.keys(ledgerWidths)) + 56 }}
          rowKey="id"
          rowClassName={(row, index) => [index % 2 ? 'row-alt' : '', row.id === open?.id ? 'row-open' : ''].filter(Boolean).join(' ')}
          onRow={(row) => ({
            tabIndex: 0, 'aria-current': row.id === open?.id ? true : undefined,
            onContextMenu: (event) => contextMenu.show(event, actions(row)),
          })}
          dataSource={items}
          pagination={{ current: page, pageSize, total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }}
          locale={{ emptyText: failure || updating ? <></> : (
            <div className="ledger-empty">
              <p role="status">{t(active ? 'ledger.noMatch' : test ? 'ledger.noRecords' : 'ledger.noEntries')}</p>
              {active ? <Action intent="utility" onClick={() => change({ validity: '' })}>{t('ledger.clearFilter')}</Action>
                : canRegister && <Action intent="primary" onClick={openRegistration}>{t('ledger.addFirst')}</Action>}
            </div>
          ) }}
          columns={[
            { ...column('vehicle', t('ledger.col.vehicle')), dataIndex: 'vin', rowScope: 'row', fixed: 'left' },
            {
              ...column('name', t('ledger.col.name')), dataIndex: 'name',
              render: (name: string, row) => (
                <>
                  <Action intent="inline" className="link-button record-name" onClick={() => openRecord(row)}>{name}</Action>
                  {row.syncState !== 'synced' && <div className="upload-meta">{syncText(row)}</div>}
                </>
              ),
            },
            {
              ...column('date', t('ledger.col.date')),
              dataIndex: 'testDate',
              render: (date: string, row) => (
                <Action intent="inline" className="link-button record-date" onClick={() => openRecord(row)}>
                  {date || '-'}
                  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="m6 4 4 4-4 4" /></svg>
                </Action>
              ),
            },
            { ...column('executor', t('ledger.col.executor')), dataIndex: 'executorName' },
            { ...column('battery', t('ledger.field.battery')), dataIndex: 'batteryConfig' },
            {
              ...column('validity', t('ledger.col.validity')),
              dataIndex: 'validity',
              render: (validity: Validity) => (
                <span className="ledger-validity" data-validity={validity}>
                  <span aria-hidden="true">{validity === 'valid' ? '✓' : validity === 'invalid' ? '×' : '◷'}</span>{t(validityText[validity])}
                </span>
              ),
            },
            {
              ...column('files', t('ledger.col.files')),
              dataIndex: 'attachmentCount',
              align: 'right',
              render: (count: number, row) => (
                <Action intent="icon" size="small" className="ledger-attachment" aria-label={`${t('ledger.col.files')}: ${count ?? 0}`} onClick={() => openRecord(row, 'files')}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="m8 13 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l9-9 M6 15l8-8" /></svg>{count ?? 0}
                </Action>
              ),
            },
            {
              ...column('comment', t('ledger.field.comment')), dataIndex: 'comment',
              render: (comment: string | null) => comment && (comment.length > 80 ? <span tabIndex={0} data-full={comment} aria-label={comment}>{`${comment.slice(0, 80)}…`}</span> : comment),
            },
            {
              key: 'actions', width: 56,
              title: <span className="sr-only">{t('ledger.actions')}</span>,
              render: (_, row) => (
                <ActionMenu items={actions(row)}>
                  <Action intent="icon" size="small" aria-label={t('ledger.actions') + ': ' + row.name}>···</Action>
                </ActionMenu>
              ),
            },
          ]}
        />}
      </div>
      {contextMenu.popup}

      <ExperimentDrawer
        experiment={editing ?? open}
        initialTab={initialTab}
        testName={open?.name ?? test?.name ?? t('project.registration')}
        fixedName={editing ? (editing.testId ? editing.name : undefined) : test?.name}
        form={editing ? 'edit' : form === 'create' ? 'create' : undefined}
        members={members}
        batteryOptions={batteryOptions}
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
          if (committed) {
            listIntentRef.current = 'delete'
            toast.show(t('recycle.moved', { name: recycle.name }), { key: projectId + '/' + recycle.recordId })
            closeDrawer()
          }
          reload()
        }} />}
        onRecycle={canRecycle ? () => recycleRecord(open) : undefined}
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
