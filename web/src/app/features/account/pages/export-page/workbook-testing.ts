import { strFromU8, unzipSync } from 'fflate'

/** A read cell: text as a string, a number (a day serial or an amount) as a number. */
export type ReadCell = string | number | null

/** The parts of an .xlsx file by path, as text (specs only). */
export const readParts = (file: Uint8Array): Record<string, string> =>
  Object.fromEntries(Object.entries(unzipSync(file)).map(([path, data]) => [path, strFromU8(data)]))

const parse = (xml: string): Document => new DOMParser().parseFromString(xml, 'application/xml')

/** The names of the workbook's sheets, in order. */
export const sheetNames = (file: Uint8Array): string[] =>
  [...parse(readParts(file)['xl/workbook.xml']).getElementsByTagName('sheet')].map(
    (sheet) => sheet.getAttribute('name') ?? ''
  )

/** Sheet `index` (1-based) as rows of cells, shared strings resolved, gaps as null. */
export const readSheet = (file: Uint8Array, index: number): ReadCell[][] => {
  const parts = readParts(file)
  const strings = [...parse(parts['xl/sharedStrings.xml']).getElementsByTagName('si')].map(
    (item) => item.textContent
  )
  const column = (ref: string) =>
    [...ref.replace(/\d+$/, '')].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1
  return [...parse(parts[`xl/worksheets/sheet${index}.xml`]).getElementsByTagName('row')].map(
    (row) => {
      const cells: ReadCell[] = []
      for (const cell of row.getElementsByTagName('c')) {
        const value = cell.getElementsByTagName('v').item(0)?.textContent ?? ''
        const at = column(cell.getAttribute('r') ?? 'A')
        while (cells.length < at) {
          cells.push(null)
        }
        cells.push(cell.getAttribute('t') === 's' ? strings[Number(value)] : Number(value))
      }
      return cells
    }
  )
}
