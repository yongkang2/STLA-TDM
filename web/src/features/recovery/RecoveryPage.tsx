import { Action } from '../../app/Action.tsx'
import { CopyValueButton } from '../../app/CopyValueButton.tsx'
import { Input, Popconfirm, Table } from 'antd'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useCallback, useEffect, useState } from 'react'
import { errorMessageKey } from '../../api/errorMessages.ts'
import {
  getRecovery,
  migrateCopy,
  restoreBackup,
  startNewDevice,
  chooseDirectory,
  type RecoveryBackup,
  type RecoveryCandidate,
  type RecoveryInfo,
  type RecoveryStepResult,
} from '../../api/recovery.ts'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'

const knownReasons = [
  'profile-mismatch',
  'data-dir-conflict',
  'data-dir-missing',
  'profile-corrupt',
  'database-too-new',
  'database-unreadable',
  'backup-failed',
  'migration-failed',
] as const

const knownProblems = ['other-windows-user', 'other-product', 'database-too-new', 'unreadable'] as const

// Shown instead of the program while its local data cannot be opened: what was found, and the steps that can put it right.
export function RecoveryPage({ code, message }: { code: string; message: string }) {
  const { t, locale } = useI18n()
  const [info, setInfo] = useState<RecoveryInfo>()
  const [failure, setFailure] = useState<string>()
  const [done, setDone] = useState<RecoveryStepResult>()
  const [busy, setBusy] = useState(false)
  const [target, setTarget] = useState('')

  const load = useCallback(() => {
    getRecovery()
      .then(setInfo)
      .catch((error: unknown) => setFailure(t(errorMessageKey(error))))
  }, [t])

  useEffect(load, [load])

  const format = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))

  const run = async (step: () => Promise<RecoveryStepResult>) => {
    setBusy(true)
    setFailure(undefined)
    try {
      setDone(await step())
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  const reason = (knownReasons as readonly string[]).includes(code) ? t(`recovery.reason.${code}` as MessageKey) : t('recovery.reason.other')
  const problemText = (problem: string | null) =>
    problem === null ? t('recovery.usable') : (knownProblems as readonly string[]).includes(problem) ? t(`recovery.problem.${problem}` as MessageKey) : t('recovery.problem.other')

  if (done) {
    return (
      <main className="recovery">
        <h1>{t('recovery.title')}</h1>
        <Alert type="success" showIcon title={t('recovery.done')} description={done.message} role="status" />
        <p className="setup-intro">{t('recovery.restart')}</p>
        <div className="setup-actions">
          <Action intent="utility" onClick={() => window.location.reload()}>{t('recovery.recheck')}</Action>
        </div>
      </main>
    )
  }

  const diagnostic = `${code} — ${message}`

  return (
    <main className="recovery">
      <h1>{t('recovery.title')}</h1>
      <Alert type="error" showIcon title={reason} role="alert" />
      <details className="recovery-details">
        <summary>{t('recovery.details')}</summary>
        <div className="recovery-diagnostic">
          <code>{diagnostic}</code>
          <CopyValueButton value={diagnostic} what="error" />
        </div>
      </details>
      {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ marginTop: 12 }} />}

      {info && (
        <>
          <section aria-label={t('recovery.directories')}>
            <h2>{t('recovery.directories')}</h2>
            <p className="setup-intro">{t('recovery.directoriesHint')}</p>
            <Table<RecoveryCandidate>
              size="small"
              rowKey="path"
              pagination={false}
              dataSource={info.candidates}
              locale={{ emptyText: t('recovery.noDirectories') }}
              columns={[
                {
                  title: t('recovery.directory'),
                  dataIndex: 'path',
                  render: (path: string, row) => (
                    <span>
                      {path}
                      {row.bound && <span className="upload-tag">{t('recovery.bound')}</span>}
                      {row.requested && <span className="upload-tag">{t('recovery.requested')}</span>}
                    </span>
                  ),
                },
                { title: t('recovery.accounts'), dataIndex: 'accounts', render: (accounts: string[]) => (accounts.length ? accounts.join(', ') : '—') },
                { title: t('recovery.lastChange'), dataIndex: 'lastWrite', render: (value: string) => format(value) },
                { title: t('recovery.status'), dataIndex: 'problem', render: (problem: string | null) => problemText(problem) },
                {
                  title: '',
                  key: 'action',
                  render: (_: unknown, row) =>
                    row.usableHere && !row.bound ? (
                      <Popconfirm title={t('recovery.useConfirm', { path: row.path })} okText={t('recovery.use')} cancelText={t('common.cancel')} onConfirm={() => run(() => chooseDirectory(row.path))}>
                        <Action intent="utility" size="small" disabled={busy}>
                          {t('recovery.use')}
                        </Action>
                      </Popconfirm>
                    ) : null,
                },
              ]}
            />
          </section>

          {info.backups.length > 0 && (
            <section aria-label={t('recovery.backups')}>
              <h2>{t('recovery.backups')}</h2>
              <p className="setup-intro">{t('recovery.backupsHint')}</p>
              <Table<RecoveryBackup>
                size="small"
                rowKey="path"
                pagination={false}
                dataSource={info.backups}
                columns={[
                  { title: t('recovery.directory'), dataIndex: 'directory' },
                  { title: t('recovery.lastChange'), dataIndex: 'modified', render: (value: string) => format(value) },
                  { title: t('recovery.status'), dataIndex: 'valid', render: (valid: boolean) => (valid ? t('recovery.backupOk') : t('recovery.backupBad')) },
                  {
                    title: '',
                    key: 'action',
                    render: (_: unknown, row) =>
                      row.valid ? (
                        <Popconfirm title={t('recovery.restoreConfirm')} okText={t('recovery.restore')} cancelText={t('common.cancel')} onConfirm={() => run(() => restoreBackup(row.directory))}>
                          <Action intent="utility" size="small" disabled={busy}>
                            {t('recovery.restore')}
                          </Action>
                        </Popconfirm>
                      ) : null,
                  },
                ]}
              />
            </section>
          )}

          {info.boundDataDir && (
            <section aria-label={t('recovery.copy')}>
              <h2>{t('recovery.copy')}</h2>
              <p className="setup-intro">{t('recovery.copyHint', { path: info.boundDataDir })}</p>
              <div className="setup-actions">
                <label className="recovery-target">{t('recovery.copyTarget')}
                  <Input value={target} onChange={(event) => setTarget(event.target.value)} />
                </label>
                <Action intent="utility" disabled={busy || target.trim() === ''} onClick={() => void run(() => migrateCopy(target.trim()))}>
                  {t('recovery.copyStart')}
                </Action>
              </div>
            </section>
          )}

          <section aria-label={t('recovery.startNew')}>
            <h2>{t('recovery.startNew')}</h2>
            <p className="setup-intro">{t('recovery.startNewHint')}</p>
            <Popconfirm title={t('recovery.startNewConfirm')} okButtonProps={{ danger: true }} okText={t('recovery.startNewDo')} cancelText={t('common.cancel')} onConfirm={() => run(startNewDevice)}>
              <Action intent="danger" disabled={busy}>
                {t('recovery.startNewDo')}
              </Action>
            </Popconfirm>
          </section>
        </>
      )}
    </main>
  )
}
