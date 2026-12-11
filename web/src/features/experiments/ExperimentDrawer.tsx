import { Button, Radio, Tabs } from 'antd'
import { CopyButton } from '../../app/CopyButton.tsx'
import { CopyValueButton } from '../../app/CopyValueButton.tsx'
import { useLeaveGuard } from '../../app/notify.ts'
import { SavedMark } from '../../app/SavedMark.tsx'
import { SubmitButton } from '../../app/SubmitButton.tsx'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { errorMessageKey } from '../../api/errorMessages.ts'
import type { Experiment, ExperimentFields, Validity } from '../../api/experiments.ts'
import type { MemberView } from '../../api/team.ts'
import { LayerDrawer } from '../../app/Layers.tsx'
import { useI18n } from '../../i18n/useI18n.ts'
import { UploadsSection } from '../uploads/UploadsSection.tsx'
import { ExperimentForm } from './ExperimentForm.tsx'
import { ExperimentHistory } from './ExperimentHistory.tsx'
import { syncMessageKey } from './syncMessage.ts'
import { validityText } from './validity.ts'

interface Props {
  experiment: Experiment | undefined
  /** The test the record belongs to, shown above the drawer title. */
  testName: string
  /** The test name that a form cannot change: a record registered in, or already belonging to, a named test. */
  fixedName?: string
  /** Registering a new record or editing the open one replaces the details in the same drawer. */
  form: 'create' | 'edit' | undefined
  initialTab?: 'details' | 'files'
  members: MemberView[]
  batteryOptions?: string[]
  onCancelForm: () => void
  onSubmitForm: (fields: ExperimentFields) => Promise<void>
  readOnly?: boolean
  canEdit: boolean
  canJudge: boolean
  memberId: string | undefined
  isAdmin: boolean
  onRecycle?: () => void
  recycleConfirmation?: ReactNode
  onClose: () => void
  onEdit: () => void
  onJudge: (validity: Validity) => Promise<void>
  onUploaded: () => void
}

const noValue = '-'

export function ExperimentDrawer({ experiment: liveExperiment, testName, fixedName, form: liveForm, initialTab = 'details', members, batteryOptions, onCancelForm, onSubmitForm, readOnly = false, canEdit, canJudge, memberId, isAdmin, onRecycle, recycleConfirmation, onClose, onEdit, onJudge, onUploaded }: Props) {
  const { t, locale } = useI18n()
  const [choice, setChoice] = useState<Validity>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [savedToken, setSavedToken] = useState(0)
  const [uploadsVersion, setUploadsVersion] = useState(0)
  const [dirty, setDirty] = useState(false)
  useLeaveGuard(dirty)
  const [saving, setSaving] = useState(false)
  const [confirmClose, setConfirmClose] = useState<'form' | 'drawer'>()
  const [tab, setTab] = useState<string>(initialTab)
  useLayoutEffect(() => {
    setTab(initialTab)
  }, [initialTab, liveExperiment?.id])
  const continueButton = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const recycleButton = useRef<HTMLButtonElement>(null)
  const recycleOpen = Boolean(recycleConfirmation)
  const wasRecycling = useRef(false)
  useLayoutEffect(() => {
    if (wasRecycling.current && !recycleOpen && liveExperiment) recycleButton.current?.focus()
    wasRecycling.current = recycleOpen
  }, [recycleOpen, liveExperiment])
  useLayoutEffect(() => {
    if (confirmClose) continueButton.current?.focus()
    else if (previousFocus.current) {
      previousFocus.current.focus()
      previousFocus.current = null
    }
  }, [confirmClose])
  // The drawer keeps showing the last record or form while it animates out after the ledger has cleared them.
  const open = liveExperiment !== undefined || liveForm !== undefined
  const [shown, setShown] = useState({ experiment: liveExperiment, form: liveForm })
  if (open && (shown.experiment !== liveExperiment || shown.form !== liveForm)) setShown({ experiment: liveExperiment, form: liveForm })
  const { experiment, form } = open ? { experiment: liveExperiment, form: liveForm } : shown

  const linkText = (test: Experiment) => {
    const url = new URL(`/experiments/${test.projectId}`, window.location.origin)
    url.searchParams.set('test', test.id)
    return url.href
  }

  const format = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  const published = experiment !== undefined && experiment.version > 0
  const selected = choice ?? experiment?.validity
  const close = (target: 'form' | 'drawer') => {
    setConfirmClose(undefined)
    setDirty(false)
    previousFocus.current = null
    if (target === 'form') onCancelForm()
    else {
      setChoice(undefined)
      setFailure(undefined)
      onClose()
    }
  }
  const requestClose = (target: 'form' | 'drawer') => {
    if (saving) return
    if (confirmClose) setConfirmClose(undefined)
    else if (liveForm && dirty) {
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setConfirmClose(target)
    } else close(target)
  }

  const save = async () => {
    if (!choice) return
    setBusy(true)
    setFailure(undefined)
    try {
      await onJudge(choice)
      setChoice(undefined)
      setSavedToken((n) => n + 1)
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <LayerDrawer
      open={open}
      rootClassName="record-drawer"
      context={form ? testName : t('project.registration')}
      onClose={() => { if (!recycleOpen) requestClose('drawer') }}
      keyboard={!recycleOpen}
      closable={!recycleOpen}
      size={form ? 560 : 480}
      title={form ? t(form === 'create' ? 'ledger.form.registerTitle' : 'ledger.form.editTitle') : experiment?.name}
      extra={!recycleOpen && !form && experiment && published && (
        <CopyButton size="small" label={t('ledger.copyLink')} getText={() => linkText(experiment)} onFailure={() => setFailure(t('ledger.copyLinkFailed'))} />
      )}
    >
      {recycleConfirmation ?? (form ? (
        <>
          {confirmClose && (
            <section aria-labelledby="discard-record-title">
              <h2 id="discard-record-title">{t('ledger.form.discardTitle')}</h2>
              <p>{t('ledger.form.discardHint')}</p>
              <div className="layer-actions">
                <Button ref={continueButton} type="primary" onClick={() => setConfirmClose(undefined)}>{t('ledger.form.keepEditing')}</Button>
                <Button danger onClick={() => close(confirmClose)}>{t('ledger.form.discard')}</Button>
              </div>
            </section>
          )}
          <div hidden={Boolean(confirmClose)}>
            <ExperimentForm
              key={form === 'edit' ? experiment?.id : 'create'}
              mode={form}
              initial={form === 'edit' ? experiment : undefined}
              fixedName={fixedName}
              members={members}
              memberId={memberId}
              batteryOptions={batteryOptions}
              onClose={() => requestClose('form')}
              onDirtyChange={setDirty}
              onSavingChange={setSaving}
              onSubmit={async (fields) => {
                await onSubmitForm(fields)
                setDirty(false)
              }}
            />
          </div>
        </>
      ) : experiment && (
        <div>
          {experiment.syncState !== 'synced' && (
            <Alert type="warning" showIcon title={t(syncMessageKey(experiment.syncState, experiment.syncError))} style={{ marginBottom: 16 }} />
          )}
          {(canEdit || onRecycle) && (
            <div className="record-actions">
              {canEdit && <Button onClick={onEdit}>{t('ledger.edit')}</Button>}
              {published && onRecycle && <Button ref={recycleButton} danger onClick={onRecycle}>{t('recycle.move')}</Button>}
            </div>
          )}
          <Tabs key={experiment.id} className="record-tabs" activeKey={tab} onChange={setTab}
            style={{ '--record-tab': tab === 'files' ? 1 : tab === 'history' ? 2 : 0 } as CSSProperties}
            items={[{ key: 'details', label: t('record.details'), children: <>
          <dl className="status-details">
            <dt>{t('ledger.col.date')}</dt>
            <dd>{experiment.testDate || noValue}</dd>
            <dt>{t('ledger.col.vin')}</dt>
            <dd>{experiment.vin} <CopyValueButton value={experiment.vin} what="record" /></dd>
            <dt>{t('ledger.col.executor')}</dt>
            <dd>{experiment.executorName || noValue}</dd>
            <dt>{t('ledger.col.validity')}</dt>
            <dd>
              <span className={`status-dot validity-${experiment.validity}`} aria-hidden="true" />{t(validityText[experiment.validity])}
            </dd>
            {experiment.batteryConfig && (
              <>
                <dt>{t('ledger.field.battery')}</dt>
                <dd>{experiment.batteryConfig}</dd>
              </>
            )}
            {experiment.comment && (
              <>
                <dt>{t('ledger.field.comment')}</dt>
                <dd>{experiment.comment}</dd>
              </>
            )}
            <dt>{t('ledger.registeredBy')}</dt>
            <dd>
              {experiment.registeredByName} · {format(experiment.createdAt)}
            </dd>
            <dt>{t('ledger.updatedAt')}</dt>
            <dd>{format(experiment.updatedAt)}</dd>
          </dl>

          {!published && <p className="setup-intro">{t('ledger.waitingNote')}</p>}
          {published && canJudge && (
            <div className="judge">
              <h2>{t('ledger.col.validity')}</h2>
              <Radio.Group
                value={selected}
                onChange={(event) => setChoice(event.target.value as Validity)}
                options={(Object.keys(validityText) as Validity[]).map((v) => ({ value: v, label: t(validityText[v]) }))}
              />
              <div className="setup-actions">
                <SubmitButton type="primary" phase={busy ? 'busy' : 'idle'} label={t('ledger.judge.save')} busyLabel={t('common.saving')} doneLabel={t('common.saved')} disabled={!choice || choice === experiment.validity} onClick={() => void save()} />
                <SavedMark token={savedToken} />
              </div>
              {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ marginTop: 12 }} />}
            </div>
          )}
          {published && !canJudge && (
            <p className="setup-intro">{t('ledger.judge.submitterOnly', { name: experiment.registeredByName })}</p>
          )}
        </> }, {
          key: 'files',
          label: `${t('ledger.col.files')} · ${experiment.attachmentCount ?? 0}`,
          children: published ? <UploadsSection projectId={experiment.projectId} scope={{ kind: 'experiment', id: experiment.id }} canUpload={!readOnly} memberId={memberId} isAdmin={isAdmin} onChanged={() => { setUploadsVersion((n) => n + 1); onUploaded() }} /> : <p>{t('ledger.waitingNote')}</p>,
        }, { key: 'history', label: t('ledger.history.title'), children: <ExperimentHistory projectId={experiment.projectId} experimentId={experiment.id} version={`${experiment.version}/${experiment.attachmentCount ?? 0}/${uploadsVersion}`} /> }]} />
        </div>
      ))}
    </LayerDrawer>
  )
}
