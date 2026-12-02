import type { ExperimentFields, Validity } from '../../../api/experiments.ts'

export const maxImportRows = 2000

export const importFields = ['name', 'testDate', 'vin', 'vehicleModel', 'executorId', 'validity', 'batteryConfig', 'comment', 'dataset', 'legacyUrl'] as const
export type ImportField = (typeof importFields)[number]

export const requiredFields: readonly ImportField[] = ['name', 'testDate', 'vin', 'vehicleModel', 'executorId']

export type Mapping = Partial<Record<ImportField, number>>

export type CellValue = string | number | boolean | Date | null | undefined

export interface SheetRow {
  number: number
  cells: string[]
  /** What the row's fill said about validity: `colored:<description>` or `uncolored`; absent when the file's styles were not read. */
  evidence?: string
}

export interface ParsedSheet {
  headers: string[]
  rows: SheetRow[]
}

export interface MemberOption {
  memberId: string
  displayName: string
}

export interface DraftRow {
  number: number
  skip: boolean
  values: Record<ImportField, string>
  evidence?: string
  // False while the sheet gave no usable validity, or two signals disagree; the person confirms it before the row is sent.
  validityConfirmed: boolean
  // What the sheet said for the executing engineer when no member matched it, so the person can see what to fix.
  unmatchedExecutor: string
}

const pad = (value: number) => String(value).padStart(2, '0')

export function cellText(value: CellValue): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return ''
    // The reader returns dates as UTC midnight, so the UTC parts are the day written in the sheet.
    return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`
  }
  return String(value).trim()
}

function columnLetter(index: number): string {
  let text = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) text = String.fromCharCode(65 + ((n - 1) % 26)) + text
  return text
}

// The first non-empty row holds the column titles; every later non-empty row is a test.
export function tableFromCells(cells: CellValue[][]): ParsedSheet {
  const texts = cells.map((row) => row.map(cellText))
  const headerAt = texts.findIndex((row) => row.some((c) => c !== ''))
  if (headerAt < 0) return { headers: [], rows: [] }
  const width = Math.max(...texts.slice(headerAt).map((r) => r.length))
  const headers = Array.from({ length: width }, (_, i) => texts[headerAt]![i] || `(${columnLetter(i)})`)
  const rows: SheetRow[] = []
  texts.slice(headerAt + 1).forEach((row, offset) => {
    if (row.some((c) => c !== '')) rows.push({ number: headerAt + offset + 2, cells: Array.from({ length: width }, (_, i) => row[i] ?? '') })
  })
  return { headers, rows }
}

// Attaches the fill found for each sheet row. A row without a fill is "uncolored", which is evidence, not a verdict.
export function withEvidence(sheet: ParsedSheet, fills: ReadonlyMap<number, string> | undefined): ParsedSheet {
  if (!fills) return sheet
  return { ...sheet, rows: sheet.rows.map((row) => ({ ...row, evidence: fills.has(row.number) ? `colored:${fills.get(row.number)}` : 'uncolored' })) }
}

const synonyms: Record<ImportField, string[]> = {
  name: ['testname', 'name', '试验名称', '试验名', '名称', '试验'],
  testDate: ['testdate', 'date', '试验日期', '日期'],
  vin: ['vin', 'vehicleid', 'vehicleidentifier', '车架号', '车辆识别码', '车辆标识', '车辆编号'],
  vehicleModel: ['vehiclemodel', 'model', '车型', '车辆型号'],
  executorId: ['executingengineer', 'executor', 'engineer', 'tester', '执行人', '试验人员', '试验工程师', '工程师', '负责人'],
  validity: ['validity', 'status', 'valid', '有效性', '是否有效', '状态'],
  batteryConfig: ['highvoltagebatteryconfiguration', 'battery', 'batteryconfig', '高压电池', '电池配置', '电池'],
  comment: ['comment', 'remark', 'remarks', 'note', 'notes', '备注', '说明'],
  dataset: ['dataset', 'data', '数据集', '数据'],
  legacyUrl: ['historylink', 'link', 'url', 'hyperlink', 'path', '历史链接', '链接', '超链接', '路径'],
}

const squash = (text: string) => text.toLowerCase().replace(/[\s_\-:：()（）/\\.]+/g, '')

// Suggests a column for each field: an exact title match first, then a title that contains a known word.
// A column is used for one field only.
export function guessMapping(headers: string[]): Mapping {
  const titles = headers.map(squash)
  const mapping: Mapping = {}
  const taken = new Set<number>()
  const claim = (field: ImportField, test: (title: string, word: string) => boolean) => {
    if (mapping[field] !== undefined) return
    const found = titles.findIndex((title, index) => !taken.has(index) && title !== '' && synonyms[field].some((word) => test(title, word)))
    if (found >= 0) {
      mapping[field] = found
      taken.add(found)
    }
  }
  for (const field of importFields) claim(field, (title, word) => title === word)
  for (const field of importFields) claim(field, (title, word) => title.includes(word))
  return mapping
}

export function normalizeDate(text: string): string {
  const value = text.trim()
  const parts = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:[ T].*)?$/.exec(value) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(value)
  if (!parts) return value
  const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return real ? `${year}-${pad(month)}-${pad(day)}` : value
}

// True for a "yyyy-MM-dd" text that is a day on the calendar.
export function isRealDate(text: string): boolean {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!parts) return false
  const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

const validWords = ['有效', '是', 'valid', 'yes', 'y', 'ok', 'true', '1', '√', '✓']
const invalidWords = ['无效', '否', 'invalid', 'no', 'n', 'false', '0', '×', '✗']

// Recognized states are kept; anything empty or unrecognized is pending.
export function normalizeValidity(text: string): Validity {
  const word = text.trim().toLowerCase()
  if (validWords.includes(word)) return 'valid'
  if (invalidWords.includes(word)) return 'invalid'
  return 'pending'
}

const emptyValues = (): Record<ImportField, string> => ({
  name: '', testDate: '', vin: '', vehicleModel: '', executorId: '', validity: 'pending', batteryConfig: '', comment: '', dataset: '', legacyUrl: '',
})

export function buildRows(sheet: ParsedSheet, mapping: Mapping, members: MemberOption[]): DraftRow[] {
  const byName = new Map(members.map((m) => [m.displayName.trim().toLowerCase(), m.memberId]))
  return sheet.rows.map((row) => {
    const values = emptyValues()
    let unmatchedExecutor = ''
    let said: Validity | undefined
    for (const field of importFields) {
      const column = mapping[field]
      if (column === undefined) continue
      const text = row.cells[column] ?? ''
      if (field === 'testDate') values.testDate = normalizeDate(text)
      else if (field === 'validity') {
        const state = normalizeValidity(text)
        values.validity = state
        if (state !== 'pending') said = state
      }
      else if (field === 'vin') values.vin = text.toUpperCase()
      else if (field === 'executorId') {
        values.executorId = byName.get(text.trim().toLowerCase()) ?? ''
        if (values.executorId === '' && text !== '') unmatchedExecutor = text
      } else values[field] = text
    }
    const colored = row.evidence?.startsWith('colored:') ?? false
    // Text the sheet wrote wins, a colored row without text is valid, and anything else is left for the person.
    if (said === undefined && colored) values.validity = 'valid'
    const validityConfirmed = said === undefined ? colored : !(colored && said === 'invalid')
    return { number: row.number, skip: false, values, unmatchedExecutor, evidence: row.evidence, validityConfirmed }
  })
}

const maxLength: Partial<Record<ImportField, number>> = { name: 200, vehicleModel: 100, batteryConfig: 200, comment: 2000, dataset: 200, legacyUrl: 2000 }

// The fields whose value is missing or would be refused. The checks mirror the server's, which has the final say.
export function problemFields(values: Record<ImportField, string>, required: readonly ImportField[] = requiredFields): ImportField[] {
  const bad: ImportField[] = []
  for (const field of importFields) {
    const value = values[field].trim()
    if (required.includes(field) && value === '') bad.push(field)
    else if ((maxLength[field] ?? Infinity) < value.length) bad.push(field)
  }
  if (!bad.includes('testDate') && values.testDate.trim() !== '' && !isRealDate(normalizeDate(values.testDate))) bad.push('testDate')
  if (!bad.includes('vin') && !/^[A-Za-z0-9._-]{1,32}$/.test(values.vin.trim())) bad.push('vin')
  return bad
}

// The fields to fix before a row can be sent: what is missing or refused, and a validity nobody has settled yet.
export function rowProblems(row: DraftRow, required: readonly ImportField[] = requiredFields): ImportField[] {
  const bad = problemFields(row.values, required)
  return row.validityConfirmed ? bad : [...bad, 'validity']
}

export interface ImportPayloadRow {
  row: number
  validity: Validity
  fields: ExperimentFields
  evidence?: string
}

const optional = (value: string) => (value.trim() === '' ? null : value.trim())

// The rows that will be sent: not skipped, and nothing missing or invalid.
export function payloadRows(rows: DraftRow[], required: readonly ImportField[] = requiredFields): ImportPayloadRow[] {
  return rows
    .filter((r) => !r.skip && rowProblems(r, required).length === 0)
    .map((r) => ({
      row: r.number,
      validity: r.values.validity as Validity,
      evidence: r.evidence,
      fields: {
        name: r.values.name.trim(),
        testDate: normalizeDate(r.values.testDate),
        vin: r.values.vin.trim().toUpperCase(),
        vehicleModel: r.values.vehicleModel.trim(),
        executorId: r.values.executorId,
        batteryConfig: optional(r.values.batteryConfig),
        comment: optional(r.values.comment),
        dataset: optional(r.values.dataset),
        legacyUrl: optional(r.values.legacyUrl),
      },
    }))
}
