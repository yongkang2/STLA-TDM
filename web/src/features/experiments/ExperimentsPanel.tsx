import { Action } from '../../app/Action.tsx'
import { Table } from 'antd'
import { ActionMenu, MenuIcon } from '../../app/ContextMenu.tsx'
import { useContextMenu } from '../../app/useContextMenu.tsx'
import { EmptyState } from '../../app/EmptyState.tsx'
import { LoadingSkeleton } from '../../app/LoadingSkeleton.tsx'
import { useTableOverflow } from '../../app/TableOverflow.tsx'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useDelayedBusy, useListMotion } from '../../app/motion.ts'
import { RollingText } from '../../app/RollingNumber.tsx'
import { ResizableHeaderCell, SortHeader } from '../../app/TableColumns.tsx'
import { headerCell, nextSort, useResizableColumns, type SortState } from '../../app/columnSizing.ts'
import { useToast } from '../../app/useToast.ts'
import { useColumnLayout, useFavorites } from '../../app/preferences.ts'
import { readViewCache, writeViewCache } from '../../app/viewCache.ts'
import { ApiError, newOperationId } from '../../api/client.ts'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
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
import { LedgerFilter } from './LedgerFilters.tsx'
import { LedgerColumns } from './LedgerColumns.tsx'
import { syncMessageKey } from './syncMessage.ts'
import { validityText } from './validity.ts'

const LedgerExport = lazy(() => import('./LedgerExport.tsx').then((m) => ({ default: m.LedgerExport })))

const pollIntervalMs = 20_000
const pageSize = 25

type LedgerColumn = 'vehicle' | 'name' | 'date' | 'executor' | 'battery' | 'validity' | 'files' | 'comment'
const ledgerWidths: Record<LedgerColumn, number> = { vehicle: 190, name: 260, date: 120, executor: 184, battery: 276, validity: 120, files: 108, comment: 210 }
const compactWidths: Record<LedgerColumn, number> = { vehicle: 132, name: 180, date: 120, executor: 122, battery: 138, validity: 96, files: 84, comment: 140 }
const optionalColumns = ['date', 'executor', 'battery', 'validity', 'files', 'comment'] as const
const columnLabels: Record<(typeof optionalColumns)[number], MessageKey> = {
  date: 'ledger.col.date', executor: 'ledger.col.executor', battery: 'ledger.field.battery',
  validity: 'ledger.col.validity', files: 'ledger.col.files', comment: 'ledger.field.comment',
}

const ledgerLimits: Record<LedgerColumn, [number, number]> = {
  vehicle: [120, 320], name: [180, 480], date: [120, 180], executor: [110, 240],
  battery: [120, 320], validity: [96, 160], files: [84, 150], comment: [140, 480],
}

// Project ledger, with the legacy test scope retained for existing links and registration.
export function ExperimentsPanel({ projectId, test, canRegister, visible = true }: { projectId: string; test?: TestDefinition; canRegister: boolean; visible?: boolean }) {
  const categoryId = test?.categoryId
  const testId = test?.id
  const { t, locale } = useI18n()
  const [link, setLink] = useSearchParams()
  const linkedId = link.get('test')
  const { state: team } = useTeam()
  const me = team.status === 'ready' ? team.team : undefined
  const [filters, setFilters] = useState<ExperimentFilters>(noFilters)
  const [onlyFavorite, setOnlyFavorite] = useState(false)
  const personalScope = JSON.stringify([me?.memberId, projectId])
  const recordFavorites = useFavorites('favorite-records.' + personalScope, Boolean(me?.memberId))
  const favoriteIds = onlyFavorite ? JSON.stringify(recordFavorites.favorites) : undefined
  const queryFilters = useMemo(() => ({ ...filters, favorites: favoriteIds ? JSON.parse(favoriteIds) as string[] : undefined }),
    [filters, favoriteIds])
  // False keeps the dialog mounted through its exit. Undefined releases the closed session.
  const [columnOpen, setColumnOpen] = useState<boolean>()
  const [exportOpen, setExportOpen] = useState<boolean>()
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<SortState<LedgerColumn>>({ key: 'date', order: 'descend' })
  const columns = useResizableColumns('ledger', locale === 'zh-CN' ? compactWidths : ledgerWidths, ledgerLimits)
  const columnLayout = useColumnLayout('ledger', me?.memberId)
  const optionalOrder = [...optionalColumns].sort((a, b) => {
    const rank = (id: string) => columnLayout.layout.order.includes(id) ? columnLayout.layout.order.indexOf(id) : optionalColumns.length
    return rank(a) - rank(b)
  })
  const shownColumns: string[] = ['vehicle', 'name', ...optionalOrder.filter(id => !columnLayout.layout.hidden.includes(id)), 'actions']
  const viewKey = `ledger/${projectId}/${categoryId}/${testId}/${page}/${JSON.stringify(queryFilters)}/${sort.key}${sort.order}`
  const cached = readViewCache<{ items: Experiment[]; total: number; stale: boolean }>(viewKey)
  const [items, setItems] = useState<Experiment[]>(cached?.items ?? [])
  // Ant Table can reuse cells when only the drawer or row highlight changes.
  // Rebuild their snapshots for every input used by a cell or its menu callbacks.
  const cellKey = JSON.stringify([locale, personalScope, me?.role, me?.offline, recordFavorites.favorites, onlyFavorite])
  const tableRows = useMemo(() => items.map(source => ({ ...source, source, cellKey })), [items, cellKey])
  type LedgerRow = typeof tableRows[number]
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
      listExperiments(projectId, categoryId, queryFilters, page, pageSize, controller.signal, testId, sort)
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

    if (!visible) return
    void load()
    const stop = startPolling(() => void load(), pollIntervalMs)
    return () => {
      controller.abort()
      stop()
    }
  }, [projectId, categoryId, queryFilters, page, reloadKey, testId, viewKey, t, sort, visible])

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
  const active = onlyFavorite || Boolean(Object.keys(filters.selections ?? {}).length)
  const resetFilters = () => {
    setFilters(noFilters)
    setOnlyFavorite(false)
    setPage(1)
  }
  const changeSort = () => {
    setSort((current) => nextSort(current, 'date'))
    setPage(1)
  }
  const column = (key: LedgerColumn, label: string) => ({
    key,
    title: key === 'date'
      ? <SortHeader label={label} order={sort.order} onSort={changeSort} onNudge={delta => columns.nudge(key, delta)} />
      : <LedgerFilter column={key} label={label} filters={queryFilters} projectId={projectId} categoryId={categoryId} testId={testId}
          onNudge={delta => columns.nudge(key, delta)} onApply={values => {
            const selections = { ...filters.selections }
            if (values.length) selections[key] = values
            else delete selections[key]
            setFilters({ selections })
            setPage(1)
          }} />,
    width: columns.width(key),
    onHeaderCell: () => ({ ...headerCell(columns.resize(key), sort.key === key ? sort.order : undefined), 'aria-label': label }),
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
    if (!drawerTrigger.current && document.activeElement instanceof HTMLElement) {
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
      ...(isAdmin ? [{ key: 'recycle', icon: <MenuIcon action="delete" />, danger: true, disabled: Boolean(reason),
        label: t('recycle.move') + '…' + (reason ? ' · ' + reason : ''),
        onClick: () => { openRecord(row); recycleRecord(row) } }] : []),
      ...(me?.memberId ? [
        { key: 'favorite', icon: <MenuIcon action="favorite" />,
          label: t(recordFavorites.favorites.includes(row.id) ? 'ledger.unfavoriteRecord' : 'ledger.favoriteRecord'),
          onClick: () => { recordFavorites.toggle(row.id); if (onlyFavorite) setPage(1) } },
      ] : []),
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
        <div className="ledger-tools">
          {active && total !== 0 && <Action intent="inline" className="link-button" onClick={resetFilters}>{t('ledger.clearFilters')}</Action>}
          <div className="ledger-commands" role="group" aria-label={t('project.registration')}>
            {me?.memberId && <Action intent="icon" className="ledger-star" aria-label={t('ledger.onlyFavorite')} title={t('ledger.onlyFavorite')}
              aria-pressed={onlyFavorite} onClick={() => { setOnlyFavorite(!onlyFavorite); setPage(1) }}><MenuIcon action="favorite" /></Action>}
            <Action intent="utility" onClick={() => setColumnOpen(true)}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
                <rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16M15 4v16" />
              </svg>{t('ledger.columns')}
            </Action>
            <span aria-hidden="true" className="command-rule" />
            <Action intent="utility" onClick={() => setExportOpen(true)}><MenuIcon action="download" />{t('ledger.export')}</Action>
          </div>
          <Action intent="primary" disabled={!canRegister} onClick={openRegistration}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round"><path d="M5 12h14M12 5v14" /></svg>
            {t('ledger.register')}
          </Action>
        </div>
      </div>
      {exportOpen !== undefined && (
        <Suspense fallback={null}>
          <LedgerExport open={exportOpen} projectId={projectId} categoryId={categoryId} testId={testId} memberId={me?.memberId}
            current={queryFilters} ascending={sort.order === 'ascend'} onClose={() => setExportOpen(false)}
            afterClose={() => setExportOpen((open) => open || undefined)} />
        </Suspense>
      )}
      {columnOpen !== undefined && <LedgerColumns open={columnOpen} options={optionalOrder.map(id => ({ id, label: t(columnLabels[id]) }))}
        hidden={columnLayout.layout.hidden} onClose={() => setColumnOpen(false)}
        afterClose={() => setColumnOpen((open) => open || undefined)}
        onApply={(layout, reset) => {
          const selections = { ...filters.selections }
          for (const key of optionalColumns) {
            if (key !== 'date' && layout.hidden.includes(key)) delete selections[key]
          }
          setFilters({ selections })
          setPage(1)
          columnLayout.save(layout)
          if (reset) columnLayout.resetWidths()
          setColumnOpen(false)
        }} />}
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
        {loading && <LoadingSkeleton variant="table" />}
        {total !== undefined && <Table<LedgerRow>
          className="data-table"
          style={{ '--vehicle-width': columns.width('vehicle') + 'px' } as React.CSSProperties}
          tableLayout="fixed"
          components={{ header: { cell: ResizableHeaderCell } }}
          scroll={{ x: columns.total(shownColumns.filter(key => key !== 'actions')) + 56 }}
          rowKey="id"
          rowClassName={(row, index) => [index % 2 ? 'row-alt' : '', row.id === open?.id ? 'row-open' : ''].filter(Boolean).join(' ')}
          onRow={(row) => ({
            tabIndex: 0, 'aria-current': row.id === open?.id ? true : undefined,
            onContextMenu: (event) => contextMenu.show(event, actions(row.source)),
          })}
          dataSource={tableRows}
          pagination={{ current: page, pageSize, total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }}
          locale={{ emptyText: failure || updating ? <></> : (
            <EmptyState
              className="ledger-empty"
              icon={active ? 'search' : 'table'}
              title={t(active ? 'ledger.noMatch' : test ? 'ledger.noRecords' : 'ledger.noEntries')}
              action={active
                ? <Action intent="utility" onClick={resetFilters}>{t('ledger.clearFilters')}</Action>
                : canRegister && <Action intent="primary" onClick={openRegistration}>{t('ledger.addFirst')}</Action>}
            />
          ) }}
          columns={([
            { ...column('vehicle', t('ledger.col.vehicle')), dataIndex: 'vin', rowScope: 'row', fixed: 'left' },
            {
              ...column('name', t('ledger.col.name')), dataIndex: 'name',
              render: (name: string, row) => (
                <>
                  <Action intent="inline" className="link-button record-name" onClick={() => openRecord(row.source)}>
                    {recordFavorites.favorites.includes(row.id) && <span className="ledger-favorite-star" aria-hidden="true">★ </span>}{name}
                  </Action>
                  {row.syncState !== 'synced' && <div className="upload-meta">{syncText(row)}</div>}
                </>
              ),
            },
            {
              ...column('date', t('ledger.col.date')),
              dataIndex: 'testDate',
              render: (date: string, row) => (
                <Action intent="inline" className="link-button record-date" onClick={() => openRecord(row.source)}>
                  {date || '-'}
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
                <Action intent="icon" size="small" className="ledger-attachment" aria-label={`${t('ledger.col.files')}: ${count ?? 0}`} onClick={() => openRecord(row.source, 'files')}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="m8 13 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l9-9 M6 15l8-8" /></svg>{count ?? 0}
                </Action>
              ),
            },
            {
              ...column('comment', t('ledger.field.comment')), dataIndex: 'comment',
              render: (comment: string | null) => comment && (comment.length > 14 ? <span className="ledger-comment" tabIndex={0} data-full={comment} aria-label={comment}>{comment.length > 80 ? `${comment.slice(0, 80)}…` : comment}</span> : comment),
            },
            {
              key: 'actions', width: 56, fixed: 'right',
              title: <span className="sr-only">{t('ledger.actions')}</span>,
              render: (_, row) => (
                <ActionMenu items={actions(row.source)}>
                  <Action intent="icon" size="small" aria-label={t('ledger.actions') + ': ' + row.name}>···</Action>
                </ActionMenu>
              ),
            },
          ] satisfies NonNullable<React.ComponentProps<typeof Table<LedgerRow>>['columns']>)
            .filter(item => shownColumns.includes(item.key))
            .map(item => ({ ...item, shouldCellUpdate: (row: LedgerRow, previous: LedgerRow) =>
              row.source !== previous.source || row.cellKey !== previous.cellKey }))
            .sort((a, b) => shownColumns.indexOf(a.key) - shownColumns.indexOf(b.key))}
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
