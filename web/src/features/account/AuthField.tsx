import { useState, type ChangeEvent, type Ref } from 'react'
import { useI18n } from '../../i18n/useI18n.ts'

const icons = {
  user: (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c.8-3.6 3.6-5.5 7.5-5.5s6.7 1.9 7.5 5.5" />
    </svg>
  ),
  lock: (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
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
  autoComplete: string
  error?: string
  password?: boolean
  inputRef?: Ref<HTMLInputElement>
}

// Underline input whose label floats up when the field is focused or filled.
export function AuthField({ id, label, icon, value, onChange, autoComplete, error, password, inputRef }: AuthFieldProps) {
  const { t } = useI18n()
  const [revealed, setRevealed] = useState(false)
  const errorId = `${id}-error`

  return (
    <div className={`login-field${password ? ' login-password' : ''}`}>
      {icons[icon]}
      <input
        ref={inputRef}
        id={id}
        name={id}
        placeholder=" "
        type={password && !revealed ? 'password' : 'text'}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
      />
      <label htmlFor={id}>{label}</label>
      {password && (
        <button type="button" className="link-button" aria-controls={id} onClick={() => setRevealed((shown) => !shown)}>
          {revealed ? t('auth.hidePassword') : t('auth.showPassword')}
        </button>
      )}
      <p className="field-error" id={errorId}>
        {error}
      </p>
    </div>
  )
}
