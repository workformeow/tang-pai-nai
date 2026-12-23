import { strToU8, zipSync } from 'fflate'

/**
 * One cell: text (always text, so a spreadsheet never reads it as a formula, a number or
 * TRUE/FALSE), a calendar day (`YYYY-MM-DD`, a real date), an amount (exact decimal text with
 * its digits, a real number), or empty.
 */
export type Cell = string | { day: string } | { amount: string; digits: number } | null

/** One sheet: a bold, frozen, filterable header row, then the rows; widths in characters. */
export interface Sheet {
  name: string
  head: readonly string[]
  widths: readonly number[]
  rows: readonly (readonly Cell[])[]
}

/** Style indexes in `STYLES` (cellXfs order). */
const STYLE = { head: 1, day: 2, amount: [3, 4, 5] } as const

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="#,##0.000"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

/** Characters XML 1.0 can't hold (control characters other than tab and line breaks). */
// eslint-disable-next-line no-control-regex
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g

/**
 * Text safe inside an XML element or attribute.
 * e.g. `xmlText('a & <b> "c"')` → `'a &amp; &lt;b&gt; &quot;c&quot;'`, `xmlText('x\u0001y')` → `'xy'`
 */
export const xmlText = (text: string): string =>
  text
    .replace(NOT_XML, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

/**
 * A column's letters from its 0-based index.
 * e.g. `columnName(0)` → `'A'`, `columnName(25)` → `'Z'`, `columnName(26)` → `'AA'`
 */
export const columnName = (index: number): string => {
  let name = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  }
  return name
}

/**
 * A day's spreadsheet serial: days since 1899-12-30.
 * e.g. `daySerial('1900-03-01')` → `61`, `daySerial('2026-12-23')` → `46379`
 */
export const daySerial = (day: string): number => {
  const [year, month, date] = day.split('-').map(Number)
  return Math.round((Date.UTC(year, month - 1, date) - Date.UTC(1899, 11, 30)) / 86_400_000)
}

/** Every distinct text, numbered in first-seen order (the shared strings part). */
class Strings {
  private index = new Map<string, number>()
  count = 0

  of(text: string): number {
    this.count++
    let at = this.index.get(text)
    if (at === undefined) {
      at = this.index.size
      this.index.set(text, at)
    }
    return at
  }

  xml(): string {
    const items = [...this.index.keys()]
      .map((text) => `<si><t xml:space="preserve">${xmlText(text)}</t></si>`)
      .join('')
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${this.count}" uniqueCount="${this.index.size}">${items}</sst>`
  }
}

const cellXml = (cell: Cell, ref: string, strings: Strings, style?: number): string => {
  if (cell === null || cell === '') {
    return ''
  }
  if (typeof cell === 'string') {
    const s = style === undefined ? '' : ` s="${style}"`
    return `<c r="${ref}" t="s"${s}><v>${strings.of(cell)}</v></c>`
  }
  if ('day' in cell) {
    return `<c r="${ref}" s="${STYLE.day}"><v>${daySerial(cell.day)}</v></c>`
  }
  const digits = Math.min(Math.max(cell.digits, 0), 3)
  const amountStyle =
    digits === 0 ? STYLE.amount[0] : digits <= 2 ? STYLE.amount[1] : STYLE.amount[2]
  return `<c r="${ref}" s="${amountStyle}"><v>${cell.amount}</v></c>`
}

const sheetXml = (sheet: Sheet, strings: Strings): string => {
  const width = sheet.head.length
  const last = columnName(width - 1)
  const rows = [sheet.head as readonly Cell[], ...sheet.rows].map((row, r) => {
    const cells = row
      .slice(0, width)
      .map((cell, c) =>
        cellXml(cell, `${columnName(c)}${r + 1}`, strings, r === 0 ? STYLE.head : undefined)
      )
      .join('')
    return `<row r="${r + 1}">${cells}</row>`
  })
  const cols = sheet.widths
    .map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`)
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${last}${sheet.rows.length + 1}"/>
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols}</cols>
<sheetData>${rows.join('')}</sheetData>
<autoFilter ref="A1:${last}${sheet.rows.length + 1}"/>
</worksheet>`
}

/** The workbook part: sheet names, and each sheet's filter range as Excel names it. */
const workbookXml = (sheets: readonly Sheet[]): string => {
  const list = sheets
    .map(
      (sheet, i) => `<sheet name="${xmlText(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join('')
  const filters = sheets
    .map((sheet, i) => {
      const quoted = `'${sheet.name.replaceAll("'", "''")}'`
      const range = `${quoted}!$A$1:$${columnName(sheet.head.length - 1)}$${sheet.rows.length + 1}`
      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xmlText(range)}</definedName>`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${list}</sheets>
<definedNames>${filters}</definedNames>
</workbook>`
}

/**
 * A whole .xlsx file (Office Open XML, zipped): one sheet per entry, in order. Sheet names must
 * be unique, at most 31 characters, without `[ ] : * ? / \`.
 */
export const buildXlsx = (sheets: readonly Sheet[]): Uint8Array<ArrayBuffer> => {
  const strings = new Strings()
  const parts: Record<string, string> = {}
  sheets.forEach((sheet, i) => {
    parts[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(sheet, strings)
  })
  const sheetTypes = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('')
  const sheetRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('')
  const n = sheets.length
  parts['[Content_Types].xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
${sheetTypes}
</Types>`
  parts['_rels/.rels'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  parts['xl/workbook.xml'] = workbookXml(sheets)
  parts['xl/_rels/workbook.xml.rels'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheetRels}
<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rId${n + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`
  parts['xl/styles.xml'] = STYLES
  parts['xl/sharedStrings.xml'] = strings.xml()
  // fflate builds the zip in a plain ArrayBuffer (never shared), which a Blob needs.
  return zipSync(
    Object.fromEntries(Object.entries(parts).map(([path, xml]) => [path, strToU8(xml)])),
    { level: 6 }
  )
}
