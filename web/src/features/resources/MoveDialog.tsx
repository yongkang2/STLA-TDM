import { Alert } from 'antd'
import { useState } from 'react'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { LayerModal } from '../../app/Layers.tsx'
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
}

// Destination picker for moving a folder or a material: one radio per allowed folder, shown by its full path.
export function MoveDialog({ spec, onClose }: { spec: MoveSpec | null; onClose: () => void }) {
  const { t } = useI18n()
  const [choice, setChoice] = useState<{ id: string | null } | undefined>()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  // The last request stays on screen while the dialog animates out; a new one starts without a choice.
  const [view, setView] = useState(spec)
  if (spec && spec !== view) {
    setView(spec)
    setChoice(undefined)
    setFailure(undefined)
  }

  const submit = async () => {
    if (!spec || !choice || busy) return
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
      okButtonProps={{ disabled: !choice }}
      cancelText={t('common.cancel')}
      confirmLoading={busy}
      onOk={() => void submit()}
      onCancel={onClose}
      destroyOnHidden
    >
      {failure && <Alert type="error" showIcon title={failure} role="alert" style={{ marginBottom: 12 }} />}
      {view?.note && <p className="setup-intro">{view.note}</p>}
      <div role="radiogroup" aria-label={t('resources.destination')} className="move-options">
        {view?.options.map((option, index) => (
          <div key={option.id ?? 'root'}>
            <label>
              <input
                type="radio"
                name="move-destination"
                disabled={option.current}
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
    </LayerModal>
  )
}
