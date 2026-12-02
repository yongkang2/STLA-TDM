import { Alert, Button, Checkbox, Input, Select, Steps, Table } from 'antd'
import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import type { TestDefinition } from '../../../api/catalog.ts'
import { newOperationId } from '../../../api/client.ts'
import { errorMessageKey } from '../../../api/errorMessages.ts'
import { importExperiments, type ImportResult, type Validity } from '../../../api/experiments.ts'
import { getMembers, type MemberView } from '../../../api/team.ts'
import type { MessageKey } from '../../../i18n/messages.ts'
import { useI18n } from '../../../i18n/useI18n.ts'
import { validityText } from '../validity.ts'
import { EvidenceText } from './EvidenceText.tsx'
import {
  buildRows,
  guessMapping,
  importFields,
  maxImportRows,
  payloadRows,
  requiredFields,
  rowProblems,
  type DraftRow,
  type ImportField,
  type Mapping,
  type ParsedSheet,
} from './importRows.ts'
import { readWorkbook } from './readWorkbook.ts'

type Step = 'file' | 'map' | 'review' | 'result'

const fieldLabel: Record<ImportField, MessageKey> = {
  name: 'ledger.col.name',
  testDate: 'ledger.col.date',
  vin: 'ledger.col.vin',
  vehicleModel: 'ledger.col.model',
  executorId: 'ledger.col.executor',
  validity: 'ledger.col.validity',
  batteryConfig: 'ledger.field.battery',
  comment: 'ledger.field.comment',
  dataset: 'ledger.field.dataset',
  legacyUrl: 'ledger.field.legacy',
}

interface Props {
  projectId: string
  projectName: string
  /** Set with `test` for the older flow that imports into one named test; without them rows go straight into the project. */
  categoryId?: string
  test?: TestDefinition
  /** Leaves the import page and returns to the ledger it was opened from. */
  onDone: () => void
}

interface Skipped {
  row: number
  reason: string
}

const projectRequired: readonly ImportField[] = ['name', 'vin']

// Reads a workbook in the browser, lets the person match columns, fix or skip rows in a preview, and sends the rows.
// It is a page of its own: the row-by-row table needs the full width and is not read against the ledger.
export function ImportWizard({ projectId, projectName, categoryId, test, onDone }: Props) {
  const { t } = useI18n()
  const required = test ? requiredFields : projectRequired
  const [members, setMembers] = useState<MemberView[]>([])
  const [step, setStep] = useState<Step>('file')
  const [sheet, setSheet] = useState<ParsedSheet>()
  const [mapping, setMapping] = useState<Mapping>({})
  const [rows, setRows] = useState<DraftRow[]>([])
  const [batchId, setBatchId] = useState(newOperationId)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [result, setResult] = useState<{ sent: ImportResult; skipped: Skipped[] }>()

  const active = useMemo(() => members.filter((m) => m.enabled), [members])
  const shownFields = useMemo(
    () => importFields.filter((f) => (f !== 'name' || !test) && (required.includes(f) || f === 'validity' || mapping[f] !== undefined)),
    [mapping, required, test],
  )
  const hasEvidence = rows.some((r) => r.evidence !== undefined)

  useEffect(() => {
    getMembers()
      .then((roster) => setMembers(roster.members))
      .catch(() => undefined)
  }, [])

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setFailure(undefined)
    setBusy(true)
    try {
      const parsed = await readWorkbook(file)
      if (parsed.headers.length === 0 || parsed.rows.length === 0) setFailure(t('import.empty'))
      else if (parsed.rows.length > maxImportRows) setFailure(t('import.tooMany', { count: parsed.rows.length, max: maxImportRows }))
      else {
        setSheet(parsed)
        setMapping(guessMapping(parsed.headers))
        setStep('map')
      }
    } catch {
      setFailure(t('import.readError'))
    } finally {
      setBusy(false)
    }
  }

  const edit = (number: number, change: (row: DraftRow) => DraftRow) => {
    setRows((current) => current.map((r) => (r.number === number ? change(r) : r)))
    // Changed content needs a new batch: rows sent under the old one would be recognized as already queued.
    setBatchId(newOperationId())
  }
  const setValue = (number: number, field: ImportField, value: string) =>
    edit(number, (row) => ({ ...row, validityConfirmed: row.validityConfirmed || field === 'validity', values: { ...row.values, [field]: value } }))

  const fill = (field: ImportField, value: string) => {
    setRows((current) => current.map((r) => (!r.skip && r.values[field].trim() === '' ? { ...r, values: { ...r.values, [field]: value } } : r)))
    setBatchId(newOperationId())
  }

  const fillValidity = (value: string) => {
    setRows((current) => current.map((r) => (!r.skip && !r.validityConfirmed ? { ...r, validityConfirmed: true, values: { ...r.values, validity: value } } : r)))
    setBatchId(newOperationId())
  }

  const reason = (row: DraftRow): string | undefined => {
    if (row.skip) return t('import.reason.user')
    const bad = rowProblems(row, required)
    return bad.length ? t('import.reason.incomplete', { fields: bad.map((f) => t(fieldLabel[f])).join(', ') }) : undefined
  }

  const send = async () => {
    const toSend = payloadRows(rows, required)
    setBusy(true)
    setFailure(undefined)
    try {
      const sent = await importExperiments(projectId, categoryId, batchId, toSend, test?.id)
      const skipped: Skipped[] = []
      for (const row of rows) {
        const own = reason(row)
        const server = sent.rows.find((r) => r.row === row.number && r.status !== 'created')
        if (own) skipped.push({ row: row.number, reason: own })
        else if (server?.status === 'invalid') skipped.push({ row: row.number, reason: t('import.reason.rejected', { field: server.field && server.field in fieldLabel ? t(fieldLabel[server.field as ImportField]) : '' }) })
        else if (server?.status === 'refused') skipped.push({ row: row.number, reason: t('import.reason.refused') })
      }
      setResult({ sent, skipped })
      setStep('result')
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  const ready = payloadRows(rows, required).length
  const skippedByUser = rows.filter((r) => r.skip).length
  const needFixing = rows.filter((r) => !r.skip && rowProblems(r, required).length > 0).length
  const unresolved = rows.filter((r) => !r.skip && !r.validityConfirmed).length
  const stepIndex = { file: 0, map: 1, review: 2, result: 3 }[step]

  const sample = (field: ImportField) => {
    const column = mapping[field]
    return column === undefined ? '' : (sheet?.rows.map((r) => r.cells[column]).find((c) => c) ?? '')
  }

  const missingCount = (field: ImportField) => rows.filter((r) => !r.skip && r.values[field].trim() === '').length
  const fillable = (['executorId', 'vehicleModel', 'testDate'] as const).filter((f) => required.includes(f) && missingCount(f) > 0)

  return (
    <section className="import-page" aria-label={t('import.title')}>
      <Steps
        size="small"
        current={stepIndex}
        items={[{ title: t('import.step.file') }, { title: t('import.step.map') }, { title: t('import.step.review') }, { title: t('import.step.done') }]}
        style={{ marginBottom: 24, maxWidth: 720 }}
      />
      <p className="setup-intro">{test ? t('import.target', { name: test.name }) : t('import.targetProject', { name: projectName })}</p>
      {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ marginBottom: 12 }} />}

      {step === 'file' && (
        <div>
          <p className="setup-intro">{t(test ? 'import.fileHint' : 'import.fileHintProject')}</p>
          <div className="setup-actions">
            <Button onClick={onDone}>{t('common.cancel')}</Button>
            <Button type="primary" loading={busy} onClick={() => document.getElementById('import-file')?.click()}>
              {t('import.chooseFile')}
            </Button>
          </div>
          <input id="import-file" type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label={t('import.chooseFile')} onChange={(e) => void chooseFile(e)} />
        </div>
      )}

      {step === 'map' && sheet && (
        <div>
          <p className="setup-intro">{t('import.mapIntro', { count: sheet.rows.length })}</p>
          <Table
            size="small"
            pagination={false}
            rowKey="field"
            dataSource={importFields.filter((field) => !test || field !== 'name').map((field) => ({ field }))}
            columns={[
              {
                title: t('import.field'),
                dataIndex: 'field',
                render: (field: ImportField) => (
                  <span>
                    {t(fieldLabel[field])}
                    {requiredFields.includes(field) && <span aria-hidden="true"> *</span>}
                  </span>
                ),
              },
              {
                title: t('import.column'),
                dataIndex: 'field',
                key: 'column',
                render: (field: ImportField) => (
                  <Select
                    allowClear
                    style={{ minWidth: 240 }}
                    aria-label={t(fieldLabel[field])}
                    placeholder={t('import.notMapped')}
                    value={mapping[field]}
                    onChange={(value: number | undefined) => setMapping((current) => ({ ...current, [field]: value }))}
                    options={sheet.headers.map((header, index) => ({ value: index, label: header }))}
                  />
                ),
              },
              { title: t('import.sample'), dataIndex: 'field', key: 'sample', render: (field: ImportField) => sample(field) },
            ]}
          />
          <div className="setup-actions">
            <Button onClick={() => setStep('file')}>{t('import.back')}</Button>
            <Button
              type="primary"
              disabled={test ? Object.entries(mapping).every(([field, column]) => field === 'name' || column === undefined) : required.some((field) => mapping[field as ImportField] === undefined)}
              onClick={() => {
                setRows(buildRows(sheet, mapping, active).map((row) => (test ? { ...row, values: { ...row.values, name: test.name } } : row)))
                setBatchId(newOperationId())
                setStep('review')
              }}
            >
              {t('import.preview')}
            </Button>
          </div>
        </div>
      )}

      {step === 'review' && (
        <div>
          <p role="status">{t('import.summary', { ready, fix: needFixing, skipped: skippedByUser })}</p>
          {hasEvidence && <p className="setup-intro">{t('import.evidenceNote')}</p>}
          {(fillable.length > 0 || unresolved > 0) && (
            <fieldset className="import-fill">
              <legend>{t('import.fillTitle')}</legend>
              {unresolved > 0 && (
                <Select
                  style={{ minWidth: 200 }}
                  aria-label={t('import.fillValidity', { count: unresolved })}
                  placeholder={t('import.fillValidity', { count: unresolved })}
                  options={(Object.keys(validityText) as Validity[]).map((v) => ({ value: v, label: t(validityText[v]) }))}
                  onChange={(value: string) => fillValidity(value)}
                />
              )}
              {fillable.includes('executorId') && (
                <Select
                  style={{ minWidth: 200 }}
                  aria-label={t('import.fillField', { field: t(fieldLabel.executorId), count: missingCount('executorId') })}
                  placeholder={t('import.fillField', { field: t(fieldLabel.executorId), count: missingCount('executorId') })}
                  options={active.map((m) => ({ value: m.memberId, label: m.displayName }))}
                  onChange={(value: string) => fill('executorId', value)}
                />
              )}
              {fillable.includes('vehicleModel') && (
                <Input
                  style={{ maxWidth: 240 }}
                  aria-label={t('import.fillField', { field: t(fieldLabel.vehicleModel), count: missingCount('vehicleModel') })}
                  placeholder={t('import.fillField', { field: t(fieldLabel.vehicleModel), count: missingCount('vehicleModel') })}
                  onPressEnter={(e) => fill('vehicleModel', e.currentTarget.value)}
                  onBlur={(e) => e.target.value && fill('vehicleModel', e.target.value)}
                />
              )}
              {fillable.includes('testDate') && (
                <Input
                  type="date"
                  style={{ maxWidth: 200 }}
                  aria-label={t('import.fillField', { field: t(fieldLabel.testDate), count: missingCount('testDate') })}
                  onChange={(e) => e.target.value && fill('testDate', e.target.value)}
                />
              )}
            </fieldset>
          )}
          <Table<DraftRow>
            size="small"
            rowKey="number"
            dataSource={rows}
            pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
            scroll={{ x: 'max-content' }}
            columns={[
              { title: t('import.row'), dataIndex: 'number', fixed: 'left' },
              {
                title: t('import.skip'),
                dataIndex: 'skip',
                render: (_: boolean, row) => (
                  <Checkbox checked={row.skip} aria-label={t('import.skipRow', { row: row.number })} onChange={(e) => edit(row.number, (r) => ({ ...r, skip: e.target.checked }))} />
                ),
              },
              ...shownFields.map((field) => ({
                title: t(fieldLabel[field]),
                key: field,
                render: (_: unknown, row: DraftRow) => {
                  const bad = !row.skip && rowProblems(row, required).includes(field)
                  const label = `${t(fieldLabel[field])} (${t('import.row')} ${row.number})`
                  if (field === 'executorId') {
                    return (
                      <Select
                        style={{ minWidth: 160 }}
                        status={bad ? 'error' : undefined}
                        disabled={row.skip}
                        aria-label={label}
                        placeholder={row.unmatchedExecutor ? t('import.unknownExecutor', { name: row.unmatchedExecutor }) : undefined}
                        value={row.values.executorId || undefined}
                        options={active.map((m) => ({ value: m.memberId, label: m.displayName }))}
                        onChange={(value: string) => setValue(row.number, field, value)}
                      />
                    )
                  }
                  if (field === 'validity') {
                    return (
                      <Select
                        style={{ minWidth: 110 }}
                        status={bad ? 'error' : undefined}
                        disabled={row.skip}
                        aria-label={label}
                        value={row.values.validity as Validity}
                        options={(Object.keys(validityText) as Validity[]).map((v) => ({ value: v, label: t(validityText[v]) }))}
                        onChange={(value: string) => setValue(row.number, field, value)}
                      />
                    )
                  }
                  return (
                    <Input
                      style={{ minWidth: field === 'testDate' ? 130 : 150 }}
                      status={bad ? 'error' : undefined}
                      disabled={row.skip}
                      aria-label={label}
                      value={row.values[field]}
                      onChange={(e) => setValue(row.number, field, e.target.value)}
                    />
                  )
                },
              })),
              ...(hasEvidence
                ? [{ title: t('import.evidence'), key: 'evidence', render: (_: unknown, row: DraftRow) => <EvidenceText value={row.evidence} /> }]
                : []),
              {
                title: t('import.status'),
                key: 'status',
                fixed: 'right',
                render: (_: unknown, row: DraftRow) => {
                  const bad = rowProblems(row, required)
                  if (row.skip) return t('import.status.skipped')
                  return bad.length ? t('import.status.fix', { fields: bad.map((f) => t(fieldLabel[f])).join(', ') }) : t('import.status.ready')
                },
              },
            ]}
          />
          <div className="setup-actions">
            <Button onClick={() => setStep('map')}>{t('import.back')}</Button>
            <Button type="primary" loading={busy} disabled={ready === 0} onClick={() => void send()}>
              {t('import.start', { count: ready })}
            </Button>
          </div>
        </div>
      )}

      {step === 'result' && result && (
        <div>
          <Alert
            type={result.sent.created > 0 ? 'success' : 'warning'}
            showIcon
            title={t('import.result.summary', { created: result.sent.created, skipped: result.skipped.length })}
            role="status"
          />
          {result.skipped.length > 0 && (
            <Table<Skipped>
              size="small"
              style={{ marginTop: 12 }}
              rowKey="row"
              dataSource={result.skipped}
              pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
              columns={[
                { title: t('import.row'), dataIndex: 'row' },
                { title: t('import.result.reason'), dataIndex: 'reason' },
              ]}
            />
          )}
          <div className="setup-actions">
            <Button type="primary" onClick={onDone}>
              {t(test ? 'import.backToTest' : 'import.backToLedger')}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
