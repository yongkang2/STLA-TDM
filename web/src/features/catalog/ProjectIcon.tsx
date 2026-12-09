import type { ReactNode } from 'react'
import { projectIconId, type ProjectIconId } from './projectIcons.ts'

const shapes = {
  folder: <path d="M3.5 6.5h5l2 2h10v10h-17z" />,
  vehicle: <><path d="m5 10 1.6-4h10.8l1.6 4M4 17v2m16-2v2M5 10h14a2 2 0 0 1 2 2v5H3v-5a2 2 0 0 1 2-2Z" /><path d="M6.5 13.5h1m9 0h1" /></>,
  powertrain: <><path d="M10 3h4l.5 2.4 1.2.6 2.3-.8 2 2-.8 2.3.6 1.2 2.2.5v3l-2.2.5-.6 1.2.8 2.3-2 2-2.3-.8-1.2.6-.5 2h-4l-.5-2-1.2-.6-2.3.8-2-2 .8-2.3-.6-1.2L2 14.2v-3l2.2-.5.6-1.2-.8-2.3 2-2 2.3.8 1.2-.6z" /><circle cx="12" cy="12.5" r="3" /></>,
  durability: <><path d="M19.5 10a7.8 7.8 0 0 0-13-4l-2 2M4.5 4v4h4m-4 6a7.8 7.8 0 0 0 13 4l2-2m0 4v-4h-4" /></>,
  calibration: <><path d="M4 6h5m4 0h7M4 12h10m4 0h2M4 18h2m4 0h10" /><circle cx="11" cy="6" r="2" /><circle cx="16" cy="12" r="2" /><circle cx="8" cy="18" r="2" /></>,
  bench: <><path d="M4 17a8.4 8.4 0 1 1 16 0H4Zm8-8v1m-5.3 1.7.8.8m9.8-.8-.8.8M12 15l3.2-3.2" /><circle cx="12" cy="15" r=".65" /></>,
  cold: <path d="M12 3v18M4.2 7.5l15.6 9m0-9-15.6 9M9.5 4.5 12 7l2.5-2.5m-5 15L12 17l2.5 2.5M5.4 10.7l2.7-.95L7 6.8m11.7 6.5-2.8.95L17 17.2m0-10.4-1.1 2.95 2.8.95M7 17.2l1.1-2.95-2.7-.95" />,
  heat: <><path d="M10 15V5a2 2 0 0 1 4 0v10a4 4 0 1 1-4 0Zm2-3v5m4-10h2m-2 4h2" /><circle cx="12" cy="18" r="1" /></>,
  battery: <><rect x="3" y="7" width="16" height="10" rx="2" /><path d="M21 10v4M7 12h3m3-1.5v3m-1.5-1.5h3" /></>,
  energy: <path d="m13.5 3-8 10H11l-.5 8 8-11H13z" />,
  emissions: <><path d="M3.5 12h14a2.4 2.4 0 1 0-2.3-3M3.5 8h7a2 2 0 1 0-1.9-2.5M6 16h8a2 2 0 1 1-1.9 2.5" /></>,
  analysis: <><path d="M4 4v15h16M7 15l4-4 3 2 5-6" /><path d="M16.5 7H19v2.5" /></>,
} satisfies Record<ProjectIconId, ReactNode>

export function ProjectIcon({ icon }: { icon?: string | null }) {
  const id = projectIconId(icon)
  return (
    <svg aria-hidden="true" data-project-icon={id} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      {shapes[id]}
    </svg>
  )
}
