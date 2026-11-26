import { Alert, Button, Form, Input } from 'antd'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../../api/client.ts'
import { errorMessageKey } from '../../api/errorMessages.ts'
import { useI18n } from '../../i18n/useI18n.ts'
import { useTeam } from '../team/useTeam.ts'
import { useWorkspace } from './useWorkspace.ts'

export function SetupPage() {
  const { t } = useI18n()
  const { state, connect } = useWorkspace()
  const { refresh: refreshTeam } = useTeam()
  const navigate = useNavigate()
  const current = state.status === 'ready' ? state.workspace.sharedPath : null
  const [path, setPath] = useState(current ?? '')
  const [busy, setBusy] = useState(false)
  const [fieldError, setFieldError] = useState<string>()
  const [formError, setFormError] = useState<string>()

  const submit = async () => {
    if (busy) return
    if (!path.trim()) {
      setFieldError(t('shared.pathRequired'))
      return
    }
    setBusy(true)
    setFieldError(undefined)
    setFormError(undefined)
    try {
      await connect(path.trim())
      await refreshTeam()
      void navigate('/experiments', { replace: true })
    } catch (error) {
      const message = t(errorMessageKey(error))
      if (error instanceof ApiError && error.field === 'sharedPath') setFieldError(message)
      else setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="setup">
      <h1 tabIndex={-1}>{current ? t('shared.changeTitle') : t('shared.setupTitle')}</h1>
      <p className="setup-intro">{t('shared.setupIntro')}</p>
      {formError && <Alert type="error" showIcon title={formError} role="alert" />}
      <Form layout="vertical" onFinish={() => void submit()} disabled={busy}>
        <Form.Item
          label={t('shared.pathLabel')}
          validateStatus={fieldError ? 'error' : undefined}
          help={fieldError ?? t('shared.pathHelp')}
          htmlFor="shared-path"
        >
          <Input
            id="shared-path"
            value={path}
            placeholder={t('shared.pathPlaceholder')}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setPath(event.target.value)}
          />
        </Form.Item>
        <Button type="primary" htmlType="submit" loading={busy}>
          {t('shared.connect')}
        </Button>
      </Form>
    </section>
  )
}
