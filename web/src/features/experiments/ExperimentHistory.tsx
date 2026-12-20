import { useEffect, useState } from 'react'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { getExperimentHistory, type HistoryChange, type HistoryEntry, type Validity } from '../../api/experiments.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { validityText } from './validity.ts'
import { EvidenceText } from './import/EvidenceText.tsx'

interface Props {
  projectId: string
  experimentId: string
  /** Changes whenever the record is edited, judged, or its uploads change, so the list reloads. */
  version: number | string
}

const fieldLabels: Record<string, MessageKey> = {
  name: 'ledger.col.name',
  fileName: 'uploads.fileName',
  testDate: 'ledger.col.date',
  vin: 'ledger.col.vehicle',
  vehicleModel: 'ledger.col.model',
  executorId: 'ledger.col.executor',
  batteryConfig: 'ledger.field.battery',
  comment: 'ledger.field.comment',
  dataset: 'ledger.field.dataset',
  legacyUrl: 'ledger.field.legacy',
  validity: 'ledger.col.validity',
  validityEvidence: 'import.evidence',
}

const kindText: Record<HistoryEntry['kind'], MessageKey> = {
  registered: 'ledger.history.registered',
  edited: 'ledger.history.edited',
  validity: 'ledger.history.validity',
  uploaded: 'ledger.history.uploaded',
  withdrawn: 'ledger.history.withdrawn',
}

// Who changed the record, when, and what each field was before and after. Validity is written out and colored.
export function ExperimentHistory({ projectId, experimentId, version }: Props) {
  const { t, locale } = useI18n()
  const [entries, setEntries] = useState<HistoryEntry[]>()
  const [failure, setFailure] = useState<string>()

  useEffect(() => {
    const controller = new AbortController()
    getExperimentHistory(projectId, experimentId, controller.signal)
      .then((list) => {
        setEntries(list)
        setFailure(undefined)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setFailure(t(errorMessageKey(error)))
      })
    return () => controller.abort()
  }, [projectId, experimentId, version, t])

  const time = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  const value = (change: HistoryChange, text: string | null) => {
    if (text === null) return <span className="history-empty">{t('ledger.history.empty')}</span>
    if (change.field === 'validityEvidence') return <EvidenceText value={text} />
    if (change.field === 'validity' && text in validityText) {
      return (
        <span className="nowrap">
          <span className={`status-dot validity-${text}`} aria-hidden="true" />{t(validityText[text as Validity])}
        </span>
      )
    }
    return <span className="history-value">{text}</span>
  }

  return (
    <section className="history">
      <h2>{t('ledger.history.title')}</h2>
      {failure && <p role="alert">{failure}</p>}
      {entries?.length === 0 && <p className="setup-intro">{t('ledger.history.none')}</p>}
      {entries && entries.length > 0 && (
        <ol aria-label={t('ledger.history.title')} className="history-list">
          {entries.map((entry) => (
            <li key={entry.seq}>
              <div className="history-heading">
                <strong>{t(kindText[entry.kind])}</strong> · {entry.actorName} <time dateTime={entry.at}>{time(entry.at)}</time>
              </div>
              {entry.changes.length > 0 && (
                <div className="history-changes">
                  {entry.changes.map((change) => (
                    <div key={change.field}>
                      {fieldLabels[change.field] ? t(fieldLabels[change.field]!) : change.field}: <span className="history-before">{value(change, change.before)}</span> → <strong>{value(change, change.after)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
