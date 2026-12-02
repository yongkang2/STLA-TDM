import { describe, expect, it } from 'vitest'
import { buildRows, guessMapping, payloadRows, problemFields, rowProblems, tableFromCells, withEvidence, type Mapping } from './importRows.ts'

const required = ['name', 'vin'] as const
const sheet = () =>
  withEvidence(
    tableFromCells([
      ['Test name', 'VIN', 'Status'],
      ['Colored', 'A1', ''],
      ['Plain', 'A2', ''],
      ['Said no', 'A3', 'no'],
      ['Both', 'A4', 'invalid'],
    ]),
    new Map([
      [2, 'rgb FFC6EFCE'],
      [5, 'theme 5'],
    ]),
  )
const build = () => {
  const parsed = sheet()
  return buildRows(parsed, guessMapping(parsed.headers), [])
}

describe('validity evidence from the source rows', () => {
  it('keeps the fill of each row as evidence and does not invent a meaning for uncolored rows', () => {
    expect(sheet().rows.map((r) => r.evidence)).toEqual(['colored:rgb FFC6EFCE', 'uncolored', 'uncolored', 'colored:theme 5'])
  })

  it('without any style information leaves the evidence out', () => {
    expect(withEvidence(tableFromCells([['Test name'], ['One']]), undefined).rows[0]!.evidence).toBeUndefined()
  })

  it('treats a colored row as valid, but leaves an uncolored row without text unresolved and pending', () => {
    const [colored, plain, said] = build()

    expect(colored!.values.validity).toBe('valid')
    expect(rowProblems(colored!, required)).toEqual([])
    expect(plain!.values.validity).toBe('pending')
    expect(rowProblems(plain!, required)).toEqual(['validity'])
    expect(said!.values.validity).toBe('invalid')
    expect(rowProblems(said!, required)).toEqual([])
  })

  it('flags a colored row whose text says invalid, keeping what the sheet wrote', () => {
    const both = build()[3]!

    expect(both.values.validity).toBe('invalid')
    expect(rowProblems(both, required)).toEqual(['validity'])
  })

  it('sends a row only once its validity is settled, with the evidence it came with', () => {
    const rows = build()
    expect(payloadRows(rows, required).map((r) => r.row)).toEqual([2, 4])
    expect(payloadRows(rows, required)[0]!.evidence).toBe('colored:rgb FFC6EFCE')

    const confirmed = rows.map((r) => (r.number === 3 ? { ...r, validityConfirmed: true } : r))
    expect(payloadRows(confirmed, required).map((r) => [r.row, r.validity, r.evidence])).toEqual([
      [2, 'valid', 'colored:rgb FFC6EFCE'],
      [3, 'pending', 'uncolored'],
      [4, 'invalid', 'uncolored'],
    ])
  })
})

it('suggests the vehicle identifier column from a Vehicle ID or Chinese title', () => {
  expect(guessMapping(['Test name', 'Vehicle ID']).vin).toBe(1)
  expect(guessMapping(['试验名称', '车辆标识']).vin).toBe(1)
})

describe('project entries', () => {
  const mapping: Mapping = { name: 0, vin: 1 }
  const parsed = tableFromCells([
    ['Test name', 'VIN'],
    ['Cold start', 'A1'],
    ['Cold start', 'A1'],
    ['', 'A2'],
  ])
  const rows = buildRows(parsed, mapping, []).map((r) => ({ ...r, validityConfirmed: true }))
  const required = ['name', 'vin'] as const

  it('needs only the test name and vehicle identifier, so repeated rows stay and optional values stay empty', () => {
    expect(problemFields(rows[0]!.values, required)).toEqual([])
    expect(problemFields(rows[2]!.values, required)).toEqual(['name'])
    const sent = payloadRows(rows, required)
    expect(sent.map((r) => r.row)).toEqual([2, 3])
    expect(sent[0]!.fields).toEqual({ name: 'Cold start', testDate: '', vin: 'A1', vehicleModel: '', executorId: '', batteryConfig: null, comment: null, dataset: null, legacyUrl: null })
  })

  it('still refuses a written date that is not on the calendar', () => {
    expect(problemFields({ ...rows[0]!.values, testDate: '2026-02-31' }, required)).toEqual(['testDate'])
  })
})
