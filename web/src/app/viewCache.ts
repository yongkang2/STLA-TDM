// Last data of pages already viewed in this tab, so a return shows it at once while the new data loads (VD-071).
// It lives in memory only and is emptied when the person signs out.
const entries = new Map<string, unknown>()

export const readViewCache = <T,>(key: string): T | undefined => entries.get(key) as T | undefined
export const writeViewCache = (key: string, value: unknown) => { entries.set(key, value) }
export const clearViewCache = () => entries.clear()
