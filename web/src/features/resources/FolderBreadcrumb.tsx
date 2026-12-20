import { Action } from '../../app/Action.tsx'
import { ActionMenu } from '../../app/ContextMenu.tsx'
import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

// VD-120: collapse only when the complete path exceeds its available width.
export function FolderBreadcrumb({ root, items }: { root: { label: string; to: string }; items: { id: string; label: string; to: string }[] }) {
  const area = useRef<HTMLDivElement>(null)
  const full = useRef<HTMLSpanElement>(null)
  const [collapsed, setCollapsed] = useState(false)
  useLayoutEffect(() => {
    const measure = () => setCollapsed(items.length > 2 && (full.current?.getBoundingClientRect().width ?? 0) > (area.current?.clientWidth ?? 0))
    const observer = new ResizeObserver(measure)
    if (area.current) observer.observe(area.current)
    if (full.current) observer.observe(full.current)
    measure()
    return () => observer.disconnect()
  }, [root.label, items])
  const hidden = items.slice(0, -2)
  return <div ref={area} className="folder-breadcrumb">
    <span ref={full} className="folder-path-measure" aria-hidden="true">{[root.label, ...items.map((item) => item.label)].join(' / ')}</span>
    {items.length ? <Link to={root.to}>{root.label}</Link> : <strong aria-current="location">{root.label}</strong>}
    {collapsed && <><span aria-hidden="true"> / </span><ActionMenu items={hidden.map((item) => ({ key: item.id, label: <Link to={item.to}>{item.label}</Link> }))}><Action intent="icon" className="link-button" aria-label={hidden.map((item) => item.label).join(' / ')}>…</Action></ActionMenu></>}
    {(collapsed ? items.slice(-2) : items).map((item) => <span key={item.id}> / {item.id === items.at(-1)?.id ? <strong aria-current="location">{item.label}</strong> : <Link to={item.to}>{item.label}</Link>}</span>)}
  </div>
}
