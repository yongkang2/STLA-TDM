import { tableFromCells, type CellValue, type ParsedSheet } from './importRows.ts'

// The reader is loaded only when someone imports, so it stays out of the main bundle.
export async function readWorkbook(file: File): Promise<ParsedSheet> {
  const { readSheet } = await import('read-excel-file/browser')
  return tableFromCells((await readSheet(file)) as CellValue[][])
}
