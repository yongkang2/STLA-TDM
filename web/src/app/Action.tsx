import { Button as GlassButton } from 'glisse'
import type { ComponentPropsWithRef } from 'react'
import { useGlass } from './useGlass.ts'

type Intent = 'primary' | 'secondary' | 'utility' | 'destructive' | 'danger' | 'icon' | 'close' | 'inline' | 'direction'

export type ActionProps = ComponentPropsWithRef<'button'> & {
  intent: Intent
  size?: 'small' | 'medium' | 'large'
  loading?: boolean
}

export function Action({ intent, size = 'medium', loading, disabled, type = 'button', ...props }: ActionProps) {
  const glass = useGlass()
  const attributes = {
    ...props, type, disabled: disabled || loading,
    'data-action': intent, 'data-density': size,
    'aria-busy': loading || props['aria-busy'],
  }
  // Only the default action in a task gets the filled glass treatment.
  if (!glass || intent !== 'primary') {
    return <button {...attributes} />
  }
  return <GlassButton {...attributes} data-theme="light" variant="filled" />
}

// An interactive part of a composite widget retains its own selection semantics.
export function WidgetButton({ part, ...props }: ComponentPropsWithRef<'button'> & {
  part: 'menu' | 'sort' | 'disclosure' | 'date' | 'option' | 'segment' | 'tab'
}) {
  return <button type="button" {...props} data-part={part} />
}

export function DownloadAction(props: ComponentPropsWithRef<'a'>) {
  return <a {...props} data-action="utility" data-density="medium" />
}
