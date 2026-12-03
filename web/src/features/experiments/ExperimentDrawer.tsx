import { Alert, Button, Radio } from 'antd'
import { useState } from 'react'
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
  members: MemberView[]
  onCancelForm: () => void
  onSubmitForm: (fields: ExperimentFields) => Promise<void>
  canEdit: boolean
  canJudge: boolean
  memberId: string | undefined
  isAdmin: boolean
  onClose: () => void
  onEdit: () => void
  onJudge: (validity: Validity) => Promise<void>
  onUploaded: () => void
}

const noValue = '-'

function safeLink(url: string): string | undefined {
  return /^https?:\/\//i.test(url) ? url : undefined
}

export function ExperimentDrawer({ experiment: liveExperiment, testName, fixedName, form: liveForm, members, onCancelForm, onSubmitForm, canEdit, canJudge, memberId, isAdmin, onClose, onEdit, onJudge, onUploaded }: Props) {
  const { t, locale } = useI18n()
  const [choice, setChoice] = useState<Validity>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [copied, setCopied] = useState(false)
  const [uploadsVersion, setUploadsVersion] = useState(0)
  // The drawer keeps showing the last record or form while it animates out after the ledger has cleared them.
  const open = liveExperiment !== undefined || liveForm !== undefined
  const [shown, setShown] = useState({ experiment: liveExperiment, form: liveForm })
  if (open && (shown.experiment !== liveExperiment || shown.form !== liveForm)) setShown({ experiment: liveExperiment, form: liveForm })
  const { experiment, form } = open ? { experiment: liveExperiment, form: liveForm } : shown

  const copyLink = async (test: Experiment) => {
    try {
      const scope = test.categoryId ? `/${test.categoryId}${test.testId ? `/${test.testId}` : ''}` : ''
      const url = new URL(`/experiments/${test.projectId}${scope}`, window.location.origin)
      url.searchParams.set('test', test.id)
      await navigator.clipboard.writeText(url.href)
      setCopied(true)
    } catch {
      setFailure(t('ledger.copyLinkFailed'))
    }
  }

  const format = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  const published = experiment !== undefined && experiment.version > 0
  const selected = choice ?? experiment?.validity

  const save = async () => {
    if (!choice) return
    setBusy(true)
    setFailure(undefined)
    try {
      await onJudge(choice)
      setChoice(undefined)
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <LayerDrawer
      open={open}
      context={testName}
      onClose={() => {
        setChoice(undefined)
        setCopied(false)
        setFailure(undefined)
        onClose()
      }}
      size={form ? 560 : 480}
      title={form ? t(form === 'create' ? 'ledger.form.registerTitle' : 'ledger.form.editTitle') : experiment && [experiment.testDate, experiment.vin].filter(Boolean).join(' · ')}
      extra={!form && experiment && published && (
        <Button size="small" onClick={() => void copyLink(experiment)}>
          {t(copied ? 'ledger.linkCopied' : 'ledger.copyLink')}
        </Button>
      )}
    >
      {form ? (
        <ExperimentForm
          key={form === 'edit' ? experiment?.id : 'create'}
          mode={form}
          initial={form === 'edit' ? experiment : undefined}
          fixedName={fixedName}
          members={members}
          onClose={onCancelForm}
          onSubmit={onSubmitForm}
        />
      ) : experiment && (
        <>
          {experiment.syncState !== 'synced' && (
            <Alert type="warning" showIcon title={t(syncMessageKey(experiment.syncState, experiment.syncError))} style={{ marginBottom: 16 }} />
          )}
          <dl className="status-details">
            <dt>{t('ledger.col.date')}</dt>
            <dd>{experiment.testDate || noValue}</dd>
            <dt>{t('ledger.col.vin')}</dt>
            <dd>{experiment.vin}</dd>
            <dt>{t('ledger.col.model')}</dt>
            <dd>{experiment.vehicleModel || noValue}</dd>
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
            {experiment.dataset && (
              <>
                <dt>{t('ledger.field.dataset')}</dt>
                <dd>{experiment.dataset}</dd>
              </>
            )}
            {experiment.legacyUrl && (
              <>
                <dt>{t('ledger.field.legacy')}</dt>
                <dd>
                  {safeLink(experiment.legacyUrl) ? (
                    <a href={safeLink(experiment.legacyUrl)} target="_blank" rel="noreferrer">
                      {experiment.legacyUrl}
                    </a>
                  ) : (
                    experiment.legacyUrl
                  )}
                </dd>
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
                <Button type="primary" disabled={!choice || choice === experiment.validity} loading={busy} onClick={() => void save()}>
                  {t('ledger.judge.save')}
                </Button>
              </div>
              {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ marginTop: 12 }} />}
            </div>
          )}
          {published && !canJudge && (
            <p className="setup-intro">{t('ledger.judge.submitterOnly', { name: experiment.registeredByName })}</p>
          )}
          {canEdit && (
            <div className="setup-actions">
              <Button onClick={onEdit}>{t('ledger.edit')}</Button>
            </div>
          )}
          {published && <ExperimentHistory projectId={experiment.projectId} experimentId={experiment.id} version={`${experiment.version}/${experiment.attachmentCount ?? 0}/${uploadsVersion}`} />}
          {published && <UploadsSection projectId={experiment.projectId} scope={{ kind: 'experiment', id: experiment.id }} canUpload memberId={memberId} isAdmin={isAdmin} onChanged={() => { setUploadsVersion((n) => n + 1); onUploaded() }} />}
        </>
      )}
    </LayerDrawer>
  )
}
