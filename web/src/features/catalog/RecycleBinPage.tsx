import { Action } from '../../app/Action.tsx'
import { useToast } from '../../app/useToast.ts'
import { LoadingSkeleton } from '../../app/LoadingSkeleton.tsx'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useEffect, useRef, useState } from 'react'
import { newOperationId } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { changeRecycled, getRecycleBin, type RecycleBin, type RecycleTarget } from '../../api/recycle.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useCatalog } from './useCatalog.ts'
import './recycle.css'

export function RecycleBinPage() {
  const toast = useToast()
  const { t, locale } = useI18n()
  const { refresh: refreshCatalog } = useCatalog()
  const [bin, setBin] = useState<RecycleBin>()
  const [failure, setFailure] = useState<MessageKey>()
  const [notice, setNotice] = useState('')
  const [restoring, setRestoring] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const operations = useRef(new Map<string, string>())
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    void getRecycleBin(controller.signal).then((loaded) => {
      if (!controller.signal.aborted) setBin(loaded)
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setFailure(errorMessageKey(error))
    })
    return () => controller.abort()
  }, [attempt])

  const restore = async (target: RecycleTarget) => {
    if (restoring) return
    const key = `${target.projectId}/${target.recordId ?? ''}/${target.version}`
    const operationId = operations.current.get(key) ?? newOperationId()
    operations.current.set(key, operationId)
    setRestoring(target.recordId ?? target.projectId)
    setFailure(undefined)
    setNotice('')
    try {
      await changeRecycled(target, false, operationId)
      if (target.recordId) toast.dismiss(target.projectId + '/' + target.recordId)
      operations.current.delete(key)
      setBin((current) => {
        if (!current) return current
        if (target.recordId) return {
          ...current, records: current.records.filter((record) => record.id !== target.recordId || record.projectId !== target.projectId),
        }
        return {
          projects: current.projects.filter((project) => project.id !== target.projectId),
          records: current.records.map((record) => record.projectId === target.projectId ? { ...record, projectRecycled: false } : record),
        }
      })
      void refreshCatalog().catch(() => undefined)
      setNotice(target.name)
      toast.show(t('recycle.restored', { name: target.name }), {
        key: `restore:${target.projectId}/${target.recordId ?? ''}`,
        undo: {
          label: t('common.undo'),
          run: () => {
            void changeRecycled({ ...target, version: target.version + 1 }, true, newOperationId())
              .then(() => {
                setNotice('')
                void refreshCatalog().catch(() => undefined)
                setAttempt((value) => value + 1)
              })
              .catch((error: unknown) => setFailure(errorMessageKey(error)))
          },
        },
      })
      heading.current?.focus()
    } catch (error) {
      setFailure(errorMessageKey(error))
    } finally {
      setAttempt((value) => value + 1)
      setRestoring(undefined)
    }
  }

  const group = (items: RecycleBin['projects'], records: boolean) => (
    <section className="recycle-group" aria-label={t(records ? 'recycle.records' : 'recycle.projects')}>
      <h2>{t(records ? 'recycle.records' : 'recycle.projects')} <span className="search-count">{items.length}</span></h2>
      {items.length === 0 ? <p>{t(records ? 'recycle.noRecords' : 'recycle.noProjects')}</p> : (
        <ul>
          {items.map((entry) => (
            <li key={`${entry.projectId}/${entry.id}`}>
              <div>
                <strong>{entry.name}{entry.vin && ` · ${entry.vin}`}</strong>
                <p>{records ? `${entry.projectName} · ` : ''}
                  <time dateTime={entry.recycled.at}>{new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.recycled.at))}</time>
                </p>
                {records && entry.projectRecycled && <p>{t('recycle.parentFirst')}</p>}
              </div>
              <Action intent="utility" aria-label={t('recycle.restoreItem', { name: entry.name })} disabled={Boolean(restoring) || (records && entry.projectRecycled)}
                loading={restoring === entry.id} onClick={() => void restore({
                  name: entry.name, projectId: entry.projectId, recordId: records ? entry.id : undefined, version: entry.version,
                })}>{t('recycle.restore')}</Action>
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <div className="project-page recycle-bin">
      <h1 ref={heading} tabIndex={-1}>{t('nav.recycleBin')}</h1>
      {notice && <Alert role="status" showIcon type="success" title={t('recycle.restored', { name: notice })} />}
      {failure && <Alert role="alert" showIcon type="error" title={t(failure)}
        action={<Action intent="utility" onClick={() => { setFailure(undefined); setAttempt((value) => value + 1) }}>{t('common.retry')}</Action>} />}
      {bin ? <>{group(bin.projects, false)}{group(bin.records, true)}</> : !failure && <LoadingSkeleton />}
    </div>
  )
}
