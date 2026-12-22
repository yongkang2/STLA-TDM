import { Action } from '../../app/Action.tsx'
import { StatusAlert as Alert } from '../../app/StatusAlert.tsx'
import { useLayoutEffect, useRef, useState } from 'react'
import { Input } from 'antd'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { LayerModal } from '../../app/Layers.tsx'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'

export interface MoveOption {
  // The project root is null; a folder is its ID.
  id: string | null
  label: string
  current: boolean
}

export interface MoveSpec {
  title: string
  confirmLabel?: string
  note?: string
  options: MoveOption[]
  submit: (destination: string | null) => Promise<void>
  /** Creates a folder under the given parent (null for the top level) and returns its ID. */
  createFolder?: (name: string, parentId: string | null) => Promise<string>
}

// Destination picker for moving a folder or a material: one radio per allowed folder, shown by its full path.
export function MoveDialog({ spec, onClose }: { spec: MoveSpec | null; onClose: () => void }) {
  const { t } = useI18n()
  const [choice, setChoice] = useState<{ id: string | null } | undefined>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [added, setAdded] = useState<MoveOption[]>([])
  const [naming, setNaming] = useState<{ name: string; error?: MessageKey; busy?: boolean }>()
  // The last request stays on screen while the dialog animates out; a new one starts without a choice.
  const [view, setView] = useState(spec)
  if (spec && spec !== view) {
    setView(spec)
    setChoice(undefined)
    setFailure(undefined)
    setAdded([])
    setNaming(undefined)
  }
  const destinations = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!added.length) return
    const selected = destinations.current?.querySelector<HTMLInputElement>('input:checked')
    selected?.focus({ preventScroll: true })
    selected?.scrollIntoView?.({ block: 'nearest' })
  }, [added])
  const options = [...(view?.options ?? []), ...added]
  const createFolder = async () => {
    if (!spec?.createFolder || !naming || naming.busy) return
    const name = naming.name.trim()
    if (!name) return setNaming({ name: naming.name, error: 'catalog.nameRequired' })
    setNaming({ name: naming.name, busy: true })
    const parent = choice ? options.find((option) => option.id === choice.id) : undefined
    try {
      const id = await spec.createFolder(name, parent?.id ?? null)
      setAdded((previous) => [...previous, { id, label: parent ? parent.label + ' / ' + name : name, current: false }])
      setChoice({ id })
      setNaming(undefined)
    } catch (error) {
      setNaming({ name: naming.name, error: errorMessageKey(error) })
    }
  }

  const submit = async () => {
    if (!spec || !choice || busy || naming?.busy) return
    setBusy(true)
    setFailure(undefined)
    try {
      await spec.submit(choice.id)
      onClose()
    } catch (error) {
      setFailure(t(errorMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <LayerModal
      open={spec !== null}
      title={view?.title ?? ''}
      okText={view?.confirmLabel ?? t('resources.move')}
      okButtonProps={{ disabled: !choice || naming?.busy }}
      cancelText={t('common.cancel')}
      confirmLoading={busy}
      onOk={() => void submit()}
      onCancel={() => { if (!busy && !naming?.busy) onClose() }}
      destroyOnHidden
    >
      {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ marginBottom: 12 }} />}
      {view?.note && <p className="setup-intro">{view.note}</p>}
      <div ref={destinations} role="radiogroup" aria-label={t('resources.destination')} className="move-options">
        {options.map((option, index) => {
          const selected = choice !== undefined && choice.id === option.id
          return (
            <div key={option.id ?? 'root'} className="move-option-row" data-selected={selected || undefined} data-current={option.current || undefined}>
              <label>
                <input
                  type="radio"
                  name="move-destination"
                  disabled={option.current || busy || naming?.busy}
                  checked={selected}
                  aria-describedby={option.current ? `move-current-${index}` : undefined}
                  onChange={() => setChoice({ id: option.id })}
                />
                <svg className="move-folder-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.38a1.5 1.5 0 0 1 1.12.5l1.25 1.5a1.5 1.5 0 0 0 1.12.5H19.5A1.5 1.5 0 0 1 21 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5Z" />
                </svg>
                <span className="move-option-label">{option.label}</span>
                {option.current && <span id={`move-current-${index}`} className="move-current-badge">{t('resources.currentLocation')}</span>}
                {selected && (
                  <svg className="move-check-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5 9.5 17 19 7.5" />
                  </svg>
                )}
              </label>
            </div>
          )
        })}
      </div>
      {view?.createFolder && (naming ? (
        <div className="move-new-folder">
          <Input aria-label={t('catalog.name')} value={naming.name} autoComplete="off" spellCheck={false} autoFocus
            status={naming.error ? 'error' : undefined} aria-invalid={Boolean(naming.error)}
            aria-describedby={naming.error ? 'move-new-folder-error' : undefined} readOnly={naming.busy}
            onChange={(event) => setNaming({ name: event.target.value })}
            onPressEnter={event => { if (!event.nativeEvent.isComposing) void createFolder() }} />
          <Action intent="utility" loading={naming.busy} onClick={() => void createFolder()}>{t('catalog.create')}</Action>
          <Action intent="secondary" disabled={naming.busy} onClick={() => setNaming(undefined)}>{t('common.cancel')}</Action>
          {naming.error && <p id="move-new-folder-error" className="team-error" role="alert">{t(naming.error)}</p>}
        </div>
      ) : (
        <Action intent="utility" className="move-new-folder-link" disabled={busy} onClick={() => setNaming({ name: '' })}>
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
          {t('resources.newFolderLink').replace(/^\+\s*/, '')}
        </Action>
      ))}
    </LayerModal>
  )
}
