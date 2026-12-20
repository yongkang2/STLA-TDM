import { Action } from '../../app/Action.tsx'
import { useState, type ChangeEvent, type Ref } from 'react'
import { useI18n } from '../../i18n/useI18n.ts'

const icons = {
  user: (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c.8-3.6 3.6-5.5 7.5-5.5s6.7 1.9 7.5 5.5" />
    </svg>
  ),
  lock: (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65">
      <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </svg>
  ),
}

interface AuthFieldProps {
  id: string
  label: string
  icon: keyof typeof icons
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  autoComplete: string
  error?: string
  password?: boolean
  inputRef?: Ref<HTMLInputElement>
}

export function AuthField({ id, label, icon, value, onChange, onBlur, autoComplete, error, password, inputRef }: AuthFieldProps) {
  const { t } = useI18n()
  const [revealed, setRevealed] = useState(false)
  const errorId = `${id}-error`

  return (
    <div className={`login-field${password ? ' login-password' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="login-field-control">
        {icons[icon]}
        <input
          ref={inputRef}
          id={id}
          name={id}
          type={password && !revealed ? 'password' : 'text'}
          autoComplete={autoComplete}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={value}
          onBlur={onBlur}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
        />
        {password && (
          <Action intent="icon"
            className="password-toggle"
            aria-label={t('auth.showPassword')}
            aria-pressed={revealed}
            aria-controls={id}
            title={t(revealed ? 'auth.hidePassword' : 'auth.showPassword')}
            onClick={() => setRevealed((shown) => !shown)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
              <circle cx="12" cy="12" r="2.5" />
              {revealed && <path d="m3 3 18 18" />}
            </svg>
          </Action>
        )}
      </div>
      <p className="field-error" id={errorId} aria-live="polite">
        {error}
      </p>
    </div>
  )
}
