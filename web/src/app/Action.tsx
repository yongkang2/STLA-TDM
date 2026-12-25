import { Button as GlassButton } from 'glisse'
import type { ComponentPropsWithRef } from 'react'
import { useResolvedAppearance } from './preferences.ts'
import { useGlass } from './useGlass.ts'

type Intent = 'primary' | 'secondary' | 'utility' | 'destructive' | 'danger' | 'icon' | 'close' | 'inline' | 'direction'

export type ActionProps = ComponentPropsWithRef<'button'> & {
  intent: Intent
  size?: 'small' | 'medium' | 'large'
  loading?: boolean
}

export function Action({ intent, size = 'medium', loading, disabled, type = 'button', ...props }: ActionProps) {
  const glass = useGlass()
  const theme = useResolvedAppearance()
  const attributes = {
    ...props, type, disabled: disabled || loading,
    'data-action': intent, 'data-density': size,
    'aria-busy': loading || props['aria-busy'],
  }
  const glassSize = size === 'small' ? 'sm' : size === 'large' ? 'lg' : 'md'
  // Primary, secondary and destructive actions use Glisse Liquid Glass with clear hierarchy.
  if (glass && (intent === 'primary' || intent === 'secondary' || intent === 'destructive')) {
    return (
      <GlassButton
        {...attributes}
        data-theme={theme}
        size={glassSize}
        loading={loading}
        variant={intent === 'secondary' ? 'glass' : 'filled'}
        destructive={intent === 'destructive'}
      />
    )
  }
  return <button {...attributes} />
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
