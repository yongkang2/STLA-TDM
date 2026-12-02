import { describe, expect, it } from 'vitest'
import {
  buildRows,
  guessMapping,
  normalizeDate,
  normalizeValidity,
  payloadRows,
  problemFields,
  tableFromCells,
} from './importRows.ts'

describe('reading a sheet', () => {
  it('takes the first non-empty row as titles, keeps sheet row numbers, and turns dates into days', () => {
    const sheet = tableFromCells([
      [],
      [null, ''],
      ['Test name', 'Date', null, 'VIN'],
      ['Cold start', new Date(Date.UTC(2026, 2, 11)), 7, 'LVS1'],
      [],
      ['Hot soak', '2026/3/12', '', 'LVS2'],
    ])

    expect(sheet.headers).toEqual(['Test name', 'Date', '(C)', 'VIN'])
    expect(sheet.rows.map((r) => r.number)).toEqual([4, 6])
    expect(sheet.rows[0]!.cells).toEqual(['Cold start', '2026-03-11', '7', 'LVS1'])
  })

  it('has no rows for an empty sheet', () => {
    expect(tableFromCells([[], ['', null]])).toEqual({ headers: [], rows: [] })
  })
})

describe('guessing the column of each field', () => {
  it('matches English and Chinese titles and uses a column once', () => {
    const mapping = guessMapping(['试验名称', '试验日期', '车架号', '车型', '执行人', '有效性', '备注', '历史链接', '无关列'])

    expect(mapping).toEqual({ name: 0, testDate: 1, vin: 2, vehicleModel: 3, executorId: 4, validity: 5, comment: 6, legacyUrl: 7 })
  })

  it('prefers an exact title over one that merely contains a word', () => {
    const mapping = guessMapping(['Vehicle model note', 'Model', 'Test Name', 'Test date'])

    expect(mapping.vehicleModel).toBe(1)
    expect(mapping.name).toBe(2)
    expect(mapping.testDate).toBe(3)
  })
})

describe('cleaning values', () => {
  it.each([
    ['2026-03-11', '2026-03-11'],
    ['2026/3/1', '2026-03-01'],
    ['2026.03.01', '2026-03-01'],
    ['2026年3月1日', '2026-03-01'],
    ['20260301', '2026-03-01'],
    ['2026-02-31', '2026-02-31'],
    ['3/11/2026', '3/11/2026'],
  ])('reads the day %s as %s', (text, expected) => {
    expect(normalizeDate(text)).toBe(expected)
  })

  it.each([
    ['有效', 'valid'],
    ['Yes', 'valid'],
    ['无效', 'invalid'],
    ['no', 'invalid'],
    ['', 'pending'],
    ['待定', 'pending'],
    ['maybe', 'pending'],
  ])('reads the state %s as %s', (text, expected) => {
    expect(normalizeValidity(text)).toBe(expected)
  })
})

describe('rows ready to send', () => {
  const sheet = tableFromCells([
    ['Name', 'Date', 'VIN', 'Model', 'Engineer', 'Status'],
    ['Cold start', '2026/3/11', 'lvshcamb1ce054249', 'BYD Han', 'ada', '有效'],
    ['Hot soak', '', 'LVS-2', '', 'Nobody', ''],
    ['Bad date', '2026-02-31', 'LVS3', 'BYD Han', 'Ada', 'no'],
  ])
  const members = [{ memberId: 'm1', displayName: 'Ada' }]
  const rows = buildRows(sheet, guessMapping(sheet.headers), members)

  it('normalizes values and finds the executing engineer by name', () => {
    expect(rows[0]!.values).toMatchObject({ testDate: '2026-03-11', vin: 'LVSHCAMB1CE054249', executorId: 'm1', validity: 'valid' })
    expect(rows[1]!.values.executorId).toBe('')
    expect(rows[1]!.unmatchedExecutor).toBe('Nobody')
    expect(rows[1]!.values.validity).toBe('pending')
  })

  it('lists what is missing or not valid, and sends only complete rows that are not skipped', () => {
    expect(problemFields(rows[0]!.values)).toEqual([])
    expect(problemFields(rows[1]!.values)).toEqual(['testDate', 'vehicleModel', 'executorId'])
    expect(problemFields(rows[2]!.values)).toEqual(['testDate'])

    const fixed = { ...rows[1]!, validityConfirmed: true, values: { ...rows[1]!.values, testDate: '2026-03-12', vehicleModel: 'BYD Han', executorId: 'm1' } }
    const sent = payloadRows([rows[0]!, fixed, { ...rows[0]!, number: 9, skip: true }, rows[2]!])

    expect(sent.map((r) => r.row)).toEqual([2, 3])
    expect(sent[0]).toEqual({
      row: 2,
      validity: 'valid',
      fields: { name: 'Cold start', testDate: '2026-03-11', vin: 'LVSHCAMB1CE054249', vehicleModel: 'BYD Han', executorId: 'm1', batteryConfig: null, comment: null, dataset: null, legacyUrl: null },
    })
  })
})
