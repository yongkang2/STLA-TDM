import { Action, type ActionProps } from './Action.tsx'

export type SubmitPhase = 'idle' | 'busy' | 'done'

/*
 * Submit button (VD-025): its width never changes because the three labels share one grid cell and the widest
 * decides it. While busy it dims and ignores presses (it stays focusable); the label then switches straight
 * to a check mark. No spinner and no pulse.
 */
export function SubmitButton({ phase, label, busyLabel, doneLabel, onClick, ...rest }: Omit<ActionProps, 'intent' | 'children' | 'loading'> & {
  phase: SubmitPhase
  label: string
  busyLabel: string
  doneLabel: string
}) {
  return (
    <Action intent="primary" {...rest} className={['submit-button', rest.className].filter(Boolean).join(' ')} data-phase={phase}
      aria-disabled={phase === 'busy' || undefined}
      onClick={(event) => { if (phase !== 'busy') onClick?.(event); else event.preventDefault() }}>
      <span>
        <span className="submit-label" data-for="idle" aria-hidden={phase !== 'idle'}>{label}</span>
        <span className="submit-label" data-for="busy" aria-hidden={phase !== 'busy'}>{busyLabel}</span>
        <span className="submit-label" data-for="done" aria-hidden={phase !== 'done'}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
          {doneLabel}
        </span>
      </span>
    </Action>
  )
}
