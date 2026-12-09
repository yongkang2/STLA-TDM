export const projectIconIds = [
  'folder', 'vehicle', 'powertrain', 'durability',
  'calibration', 'bench', 'cold', 'heat',
  'battery', 'energy', 'emissions', 'analysis',
] as const

export type ProjectIconId = typeof projectIconIds[number]

export function projectIconId(icon: string | null | undefined): ProjectIconId {
  return projectIconIds.find((id) => id === icon) ?? 'folder'
}
