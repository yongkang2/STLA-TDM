import { tableFromCells, withEvidence, type CellValue, type ParsedSheet } from './importRows.ts'
import { readRowFills } from './sheetFills.ts'

// The reader is loaded only when someone imports, so it stays out of the main bundle.
export async function readWorkbook(file: File): Promise<ParsedSheet> {
  const { readSheet } = await import('read-excel-file/browser')
  const table = tableFromCells((await readSheet(file)) as CellValue[][])
  return withEvidence(table, readRowFills(new Uint8Array(await file.arrayBuffer())))
}
