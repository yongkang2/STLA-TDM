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
        {options.map((option, index) => (
          <div key={option.id ?? 'root'}>
            <label>
              <input
                type="radio"
                name="move-destination"
                disabled={option.current || busy || naming?.busy}
                checked={choice !== undefined && choice.id === option.id}
                aria-describedby={option.current ? `move-current-${index}` : undefined}
                onChange={() => setChoice({ id: option.id })}
              />
              <span>{option.label}</span>
            </label>
            {option.current && <span id={`move-current-${index}`} className="upload-meta"> {t('resources.currentLocation')}</span>}
          </div>
        ))}
      </div>
      {view?.createFolder && (naming ? (
        <div className="move-new-folder">
          <Input aria-label={t('catalog.name')} value={naming.name} autoComplete="off" spellCheck={false} autoFocus
            status={naming.error ? 'error' : undefined} aria-invalid={Boolean(naming.error)}
            aria-describedby={naming.error ? 'move-new-folder-error' : undefined} readOnly={naming.busy}
            onChange={(event) => setNaming({ name: event.target.value })}
            onPressEnter={event => { if (!event.nativeEvent.isComposing) void createFolder() }} />
          <Action intent="utility" loading={naming.busy} onClick={() => void createFolder()}>{t('catalog.create')}</Action>
          {naming.error && <p id="move-new-folder-error" className="team-error" role="alert">{t(naming.error)}</p>}
        </div>
      ) : (
        <Action intent="inline" className="move-new-folder-link" disabled={busy} onClick={() => setNaming({ name: '' })}>{t('resources.newFolderLink')}</Action>
      ))}
    </LayerModal>
  )
}
