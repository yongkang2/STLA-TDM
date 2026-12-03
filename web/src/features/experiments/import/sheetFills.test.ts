import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { readRowFills } from './sheetFills.ts'

const xml = (body: string) => `<?xml version="1.0" encoding="UTF-8"?>${body}`
const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'

function workbook(fills: string, sheetRows: string, sheetFile = 'xl/worksheets/sheet1.xml') {
  return zipSync({
    'xl/workbook.xml': strToU8(xml(`<workbook ${ns} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="A" sheetId="1" r:id="rId7"/></sheets></workbook>`)),
    'xl/_rels/workbook.xml.rels': strToU8(xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId7" Type="worksheet" Target="${sheetFile.replace('xl/', '')}"/></Relationships>`)),
    'xl/styles.xml': strToU8(xml(`<styleSheet ${ns}><fills count="4">${fills}</fills><cellXfs count="3"><xf fillId="0"/><xf fillId="2"/><xf fillId="3"/></cellXfs></styleSheet>`)),
    [sheetFile]: strToU8(xml(`<worksheet ${ns}><sheetData>${sheetRows}</sheetData></worksheet>`)),
  })
}

const fills =
  '<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFC6EFCE"/></patternFill></fill>' +
  '<fill><patternFill patternType="solid"><fgColor theme="5" tint="0.4"/></patternFill></fill>'

describe('reading the fill of each sheet row', () => {
  it('reports the raw fill description of rows with a filled cell and nothing for the others', () => {
    const bytes = workbook(
      fills,
      '<row r="1"><c r="A1" s="0"/></row><row r="2"><c r="A2" s="0"/><c r="B2" s="1"/></row><row r="3"><c r="A3" s="0"/></row><row r="4"><c r="A4" s="2"/></row>',
    )

    expect([...readRowFills(bytes)!]).toEqual([
      [2, 'rgb FFC6EFCE'],
      [4, 'theme 5 tint 0.4'],
    ])
  })

  it('gives no answer for a file that is not a workbook it understands', () => {
    expect(readRowFills(strToU8('not a zip'))).toBeUndefined()
    expect(readRowFills(zipSync({ 'a.txt': strToU8('x') }))).toBeUndefined()
  })
})
