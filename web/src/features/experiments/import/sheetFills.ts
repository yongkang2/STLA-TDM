import { strFromU8, unzipSync } from 'fflate'

const parse = (bytes: Uint8Array | undefined) => (bytes ? new DOMParser().parseFromString(strFromU8(bytes), 'application/xml') : undefined)

function describeFill(fill: Element): string | undefined {
  const pattern = fill.getElementsByTagName('patternFill')[0]
  const type = pattern?.getAttribute('patternType')
  if (!pattern || !type || type === 'none') return undefined
  const color = pattern.getElementsByTagName('fgColor')[0] ?? pattern.getElementsByTagName('bgColor')[0]
  if (!color) return type
  for (const key of ['rgb', 'theme', 'indexed'] as const) {
    const value = color.getAttribute(key)
    if (value === null) continue
    const tint = color.getAttribute('tint')
    return `${key} ${value}${tint ? ` tint ${tint}` : ''}`
  }
  return color.hasAttribute('auto') ? 'auto' : type
}

// Finds the rows of the first sheet that have a filled cell, with the fill exactly as the file states it. No color is
// given a meaning here. Returns undefined when the file's styles cannot be read, so callers know nothing was learned.
export function readRowFills(bytes: Uint8Array): Map<number, string> | undefined {
  try {
    const files = unzipSync(bytes)
    const styles = parse(files['xl/styles.xml'])
    const workbook = parse(files['xl/workbook.xml'])
    if (!styles || !workbook) return undefined

    const fills = [...styles.getElementsByTagName('fills')[0]?.getElementsByTagName('fill') ?? []].map(describeFill)
    const xfs = [...styles.getElementsByTagName('cellXfs')[0]?.getElementsByTagName('xf') ?? []]
    const styleFill = xfs.map((xf) => fills[Number(xf.getAttribute('fillId') ?? 0)])

    const first = workbook.getElementsByTagName('sheet')[0]
    const relationId = first?.getAttribute('r:id') ?? first?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
    const target = [...parse(files['xl/_rels/workbook.xml.rels'])?.getElementsByTagName('Relationship') ?? []].find((r) => r.getAttribute('Id') === relationId)?.getAttribute('Target')
    const path = target ? (target.startsWith('/') ? target.slice(1) : `xl/${target}`) : 'xl/worksheets/sheet1.xml'
    const sheet = parse(files[path])
    if (!sheet) return undefined

    const result = new Map<number, string>()
    for (const row of sheet.getElementsByTagName('row')) {
      const number = Number(row.getAttribute('r'))
      for (const cell of row.getElementsByTagName('c')) {
        const fill = styleFill[Number(cell.getAttribute('s') ?? 0)]
        if (fill !== undefined && number > 0) {
          result.set(number, fill)
          break
        }
      }
    }
    return result
  } catch {
    return undefined
  }
}
