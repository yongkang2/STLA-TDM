import { Alert, Spin } from 'antd'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { listRecordOriginals, type RecordOriginal, type UploadItem } from '../../api/uploads.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { UploadItemRow } from '../uploads/UploadItemRow.tsx'

interface Props {
  projectId: string
  recordId: string | undefined
  memberId: string | undefined
  isAdmin: boolean
  onMove?: (item: UploadItem) => void
  reload?: number
}

// The originals attached to test records, read from the same upload items the record details show.
export function RecordOriginalsView({ projectId, recordId, memberId, isAdmin, onMove, reload }: Props) {
  const { t } = useI18n()
  const [loaded, setLoaded] = useState<{ key: string; hits: RecordOriginal[]; failure?: string }>()
  const [notice, setNotice] = useState<string>()
  const key = `${projectId}/${recordId ?? ''}`

  const load = useCallback((signal?: AbortSignal) => {
    listRecordOriginals(projectId, recordId, signal)
      .then((hits) => setLoaded({ key, hits }))
      .catch((error: unknown) => {
        if (!signal?.aborted) setLoaded({ key, hits: [], failure: t(errorMessageKey(error)) })
      })
  }, [projectId, recordId, key, t])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load, reload])

  const ready = loaded?.key === key
  const failure = notice ?? (ready ? loaded.failure : undefined)
  const hits = ready ? loaded.hits : []

  return (
    <section aria-label={t('resources.recordOriginals')}>
      <h2>{t('resources.recordOriginals')}</h2>
      <p className="upload-hint">{t('resources.recordOriginalsHint')}</p>
      {recordId && <p><Link to={`/resources/${projectId}/records`}>{t('resources.allRecords')}</Link></p>}
      {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ margin: '12px 0' }} />}
      {!ready && <Spin size="small" aria-label={t('common.loading')} />}
      {ready && !loaded.failure && hits.length === 0 && <p role="status" className="setup-intro">{t('resources.noRecordOriginals')}</p>}
      <ul className="upload-list">
        {hits.map((hit) => (
          <UploadItemRow
            key={hit.item.itemId}
            projectId={projectId}
            item={hit.item}
            onMove={onMove}
            canWithdraw={isAdmin || hit.item.uploadedBy === memberId}
            extra={
              <>
                <div className="upload-meta">{t('resources.ofRecord', { record: [hit.vin, hit.testName].filter(Boolean).join(' · '), date: hit.testDate })}</div>
                {!hit.item.recordId && <Link to={`/experiments/${projectId}?test=${hit.recordId}`}>{t('resources.openRecord')}</Link>}
              </>
            }
            onChanged={() => load()}
            onFailure={setNotice}
          />
        ))}
      </ul>
    </section>
  )
}
