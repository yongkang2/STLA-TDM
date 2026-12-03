import type { ActivityKind } from '../../api/overview.ts'

export const kinds: ActivityKind[] = ['registered', 'uploaded', 'edited', 'validity']

export const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)

export const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)

export const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()

// Six Monday-first weeks that contain the month.
export function monthGrid(month: Date): Date[] {
  const first = startOfMonth(month)
  const start = addDays(first, -((first.getDay() + 6) % 7))
  return Array.from({ length: 42 }, (_, index) => addDays(start, index))
}

export interface DaySummary {
  count: number
  kinds: Set<ActivityKind>
}
