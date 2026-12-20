import { Action } from '../../app/Action.tsx'
import { useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ApiError } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { FormSummary } from '../../app/FormSummary.tsx'
import type { MessageKey } from '../../i18n/messages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { StatusScreen } from '../account/StatusScreen.tsx'
import { useTeam } from '../team/useTeam.ts'
import { EntryPanel } from './EntryPanel.tsx'
import { useWorkspace } from './useWorkspace.ts'

export function SetupPage() {
  const { t } = useI18n()
  const { state, connect, retry } = useWorkspace()
  const { refresh: refreshTeam } = useTeam()
  const navigate = useNavigate()
  const { state: destination } = useLocation()
  const current = state.status === 'ready' ? state.workspace.sharedPath : null
  const [draft, setDraft] = useState<string>()
  const path = draft ?? current ?? ''
  const [busy, setBusy] = useState(false)
  const [fieldError, setFieldError] = useState<MessageKey>()
  const [formError, setFormError] = useState<MessageKey>()
  const [summary, setSummary] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  if (state.status !== 'ready') return <StatusScreen state={state} retry={retry} />

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (!path.trim()) {
      setFieldError('shared.pathRequired')
      setSummary(true)
      input.current?.focus()
      return
    }
    setBusy(true)
    setSummary(false)
    setFieldError(undefined)
    setFormError(undefined)
    try {
      await connect(path.trim())
      await refreshTeam()
      void navigate('/join', { replace: true, state: destination })
    } catch (error) {
      const message = errorMessageKey(error)
      if (error instanceof ApiError && error.field === 'sharedPath') {
        setFieldError(message)
        input.current?.focus()
      }
      else setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <EntryPanel title={t(current ? 'shared.changeTitle' : 'shared.setupTitle')}>
      <p className="setup-intro">{t('shared.setupIntro')}</p>
      <form className="team-path-form" noValidate aria-labelledby="team-entry-title" aria-busy={busy} onSubmit={(event) => void submit(event)}>
        {summary && fieldError === 'shared.pathRequired' && <FormSummary labels={[t('shared.pathLabel')]} />}
        <label htmlFor="shared-path">{t('shared.pathLabel')}</label>
        <input
          ref={input}
          id="shared-path"
          value={path}
          placeholder={t('shared.pathPlaceholder')}
          autoComplete="off"
          spellCheck={false}
          required
          readOnly={busy}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={fieldError ? 'shared-path-error' : 'shared-path-help'}
          onChange={(event) => {
            setDraft(event.target.value)
            setFieldError(undefined)
          }}
          onBlur={() => { if (!path.trim()) setFieldError('shared.pathRequired') }}
        />
        <p id="shared-path-help" className="team-help" hidden={Boolean(fieldError)}>{t('shared.pathHelp')}</p>
        <p id="shared-path-error" className="team-error" aria-live="polite">{fieldError && t(fieldError)}</p>
        {formError && <p className="team-error" role="alert">{t(formError)}</p>}
        <div className="setup-actions">
          <Action intent="primary" type="submit" disabled={busy}>
            {t(busy ? 'shared.state.checking' : 'shared.connect')}
          </Action>
        </div>
      </form>
    </EntryPanel>
  )
}
