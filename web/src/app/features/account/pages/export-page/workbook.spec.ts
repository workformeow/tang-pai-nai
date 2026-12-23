import { buildXlsx, columnName, daySerial, xmlText } from './workbook'
import { readParts, readSheet, sheetNames } from './workbook-testing'

describe('workbook (docs/features/export.md rule 5)', () => {
  it('escapes XML and drops characters XML cannot hold', () => {
    expect(xmlText('a & <b> "c"')).toBe('a &amp; &lt;b&gt; &quot;c&quot;')
    expect(xmlText('x\u0001y')).toBe('xy')
    expect(xmlText('ข้าว\tไข่\n')).toBe('ข้าว\tไข่\n')
  })

  it('names columns as a spreadsheet does', () => {
    expect(columnName(0)).toBe('A')
    expect(columnName(25)).toBe('Z')
    expect(columnName(26)).toBe('AA')
    expect(columnName(27)).toBe('AB')
  })

  it('counts days from 1899-12-30', () => {
    expect(daySerial('1900-03-01')).toBe(61)
    expect(daySerial('2026-01-01')).toBe(46023)
    expect(daySerial('2026-12-23')).toBe(46379)
  })

  it('keeps text as text, days and amounts as numbers, one sheet per entry', () => {
    const file = buildXlsx([
      {
        name: 'รายการ',
        head: ['วันที่', 'กระเป๋า', 'จำนวนเงิน', 'หมายเหตุ'],
        widths: [12, 16, 14, 30],
        rows: [
          [{ day: '2026-11-22' }, 'True', { amount: '-75.00', digits: 2 }, '=1+1'],
          [{ day: '2026-11-23' }, 'FALSE', { amount: '1500', digits: 0 }, null],
          [null, '00123', { amount: '1.250', digits: 3 }, '1/2 & <x>'],
        ],
      },
      { name: "Bob's", head: ['A'], widths: [10], rows: [] },
    ])
    expect(sheetNames(file)).toEqual(['รายการ', "Bob's"])
    expect(readSheet(file, 1)).toEqual([
      ['วันที่', 'กระเป๋า', 'จำนวนเงิน', 'หมายเหตุ'],
      [46348, 'True', -75, '=1+1'],
      [46349, 'FALSE', 1500],
      [null, '00123', 1.25, '1/2 & <x>'],
    ])
    expect(readSheet(file, 2)).toEqual([['A']])

    const parts = readParts(file)
    const sheet = parts['xl/worksheets/sheet1.xml']
    // Header bold (1), a day (2), amounts by digits (3: none, 4: two, 5: three); no formula.
    expect(sheet).toContain('<c r="A1" t="s" s="1">')
    expect(sheet).toContain('<c r="A2" s="2"><v>46348</v>')
    expect(sheet).toContain('<c r="C2" s="4"><v>-75.00</v>')
    expect(sheet).toContain('<c r="C3" s="3"><v>1500</v>')
    expect(sheet).toContain('<c r="C4" s="5"><v>1.250</v>')
    expect(sheet).not.toContain('<f>')
    expect(sheet).toContain('state="frozen"')
    expect(sheet).toContain('<autoFilter ref="A1:D4"/>')
    expect(parts['xl/workbook.xml']).toContain("'Bob''s'!$A$1:$A$1")
    // Each text is stored once.
    expect(parts['xl/sharedStrings.xml']).toContain('count="10" uniqueCount="10"')
  })
})
