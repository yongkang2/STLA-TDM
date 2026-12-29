import { Segmented, Switch } from 'antd'
import { SegmentedControl, Switch as GlassSwitch } from 'glisse'
import { startTransition, useOptimistic, useState, type ReactNode } from 'react'
import { useResolvedAppearance } from './preferences.ts'
import { useGlass } from './useGlass.ts'

export function SectionPanels({ scope, label, items, value, onChange }: {
  scope: 'record' | 'team'
  label: string
  items: { key: string; label: string; children: ReactNode }[]
  value: string
  onChange: (key: string) => void
}) {
  const glass = useGlass()
  const theme = useResolvedAppearance()
  // Lazy-mount expensive panels once. A running upload must survive switching sections.
  const active = items.findIndex(item => item.key === value)
  const [panels, setPanels] = useState({ active, visited: [value], backwards: false })
  if (active !== panels.active) {
    setPanels({
      active, backwards: active < panels.active,
      visited: panels.visited.includes(value) ? panels.visited : [...panels.visited, value],
    })
  }
  const options = items.map(item => ({ value: item.key, label: item.label }))
  return <div className={scope + '-tabs'} data-backwards={panels.backwards || undefined}>
    {glass ? (
      <SegmentedControl className={scope + '-segments'} data-theme={theme} aria-label={label}
        value={value} onValueChange={onChange} items={options} />
    ) : (
      <Segmented block className={scope + '-segments'} aria-label={label}
        value={value} onChange={onChange} options={options} />
    )}
    {items.map(item => panels.visited.includes(item.key) && (
      <section className={scope + '-section'} key={item.key} hidden={value !== item.key} aria-label={item.label}>
        {item.children}
      </section>
    ))}
  </div>
}

export function ViewChoice({ label, items, value, onChange, scope = 'project' }: {
  scope?: 'project' | 'search' | 'maintenance'
  label: string
  items: { label: string; value: string }[]
  value: string
  onChange: (value: string) => void
}) {
  const glass = useGlass()
  const theme = useResolvedAppearance()
  // Glisse settles on the next frame, before a busy route can commit. Give it
  // the intended selection now and let the router own the settled value.
  const [selected, select] = useOptimistic(value)
  const choose = (next: string) => startTransition(() => {
    select(next)
    onChange(next)
  })
  return glass ? (
    <SegmentedControl className={scope + '-glass-segments'} data-theme={theme} aria-label={label}
      data-glisse-refraction={scope === 'project' ? 'off' : undefined}
      value={selected} items={items} onValueChange={choose} />
  ) : (
    <Segmented className={scope + '-segments'} data-files={value === 'resources' || undefined}
      aria-label={label} value={value} options={items} onChange={onChange} />
  )
}

export function PreferenceSwitch({ labelledBy, checked, onChange }: {
  labelledBy: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  const glass = useGlass()
  const theme = useResolvedAppearance()
  return glass ? (
    <GlassSwitch className="preference-switch" data-theme={theme} checked={checked}
      aria-labelledby={labelledBy} onCheckedChange={onChange} />
  ) : (
    <Switch className="preference-switch" checked={checked} aria-labelledby={labelledBy} onChange={onChange} />
  )
}
