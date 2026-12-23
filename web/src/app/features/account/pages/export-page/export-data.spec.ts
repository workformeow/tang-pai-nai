import { setUpDebts } from '@/core/debt/debt-testing'
import th from '@/core/i18n/th.json'
import type { LocalDatabase } from '@/core/offline'
import {
  categoryChoices,
  dataSpan,
  exportCount,
  exportFileName,
  exportRows,
  exportWorkbook,
  walletChoices,
} from './export-data'
import { daySerial } from './workbook'
import { readSheet, sheetNames } from './workbook-testing'
import type { ExportQuery, WalletLine } from './export-data'

const translate = (key: string): string => {
  let value: unknown = th
  for (const part of key.split('.')) {
    value = (value as Record<string, unknown>)[part]
  }
  return typeof value === 'string' ? value : key
}

describe('export data (docs/features/export.md rules 2–6)', () => {
  let db: LocalDatabase
  let setup: Awaited<ReturnType<typeof setUpDebts>>
  const all: ExportQuery = {
    bookId: 'p1',
    from: null,
    to: null,
    walletIds: null,
    categoryIds: null,
    others: true,
  }

  beforeEach(async () => {
    setup = await setUpDebts()
    db = setup.db
    setup.pulled('categories', {
      id: 'food',
      bookId: 'p1',
      type: 'expense',
      parentId: 'shop',
      name: 'อาหาร',
      icon: 'lucideUtensils',
      color: '#c2410c',
      isHidden: false,
      sortOrder: 0,
    })
    setup.pulled('events', {
      id: 'cm',
      bookId: 'p1',
      name: 'เชียงใหม่',
      icon: 'lucidePlane',
      color: '#7c3aed',
      startOn: '2026-10-01',
      endOn: null,
      isClosed: false,
    })
    setup.transaction('t1', { occurredOn: '2026-10-05', createdAt: 2, note: 'ข้าว, ไข่' })
    setup.transaction('t2', {
      occurredOn: '2026-10-01',
      categoryId: 'food',
      walletId: 'cash',
      amount: 6500,
      eventId: 'cm',
      excludeFromReport: true,
    })
    setup.transaction('t3', {
      occurredOn: '2026-10-05',
      createdAt: 1,
      categoryId: 'gift',
      note: '=1+1',
    })
    setup.transaction('gone', { deletedAt: 5 })
    setup.pulled('transfers', {
      id: 'r1',
      bookId: 'p1',
      fromWalletId: 'bank',
      toWalletId: 'cash',
      amount: 100000,
      occurredOn: '2026-10-03',
      note: '',
      recurringId: null,
    })
    setup.debt('d1', { person: 'เอ' })
    setup.entry('d1', 'principal', 200000, { occurredOn: '2026-10-02' })
  })

  afterEach(() => db.close())

  it('counts transactions, both transfer sides and wallet debt entries (rule 4)', () => {
    expect(exportCount(db, all)).toBe(3 + 2 + 1)
    expect(exportCount(db, { ...all, others: false })).toBe(3)
    expect(exportCount(db, { ...all, walletIds: ['cash'] })).toBe(1 + 1 + 1)
    expect(exportCount(db, { ...all, from: '2026-10-03', to: '2026-10-05' })).toBe(2 + 2)
    expect(exportCount(db, { ...all, walletIds: [] })).toBe(0)
  })

  it('leaves transfers and debts out once some categories are chosen (rule 2)', () => {
    expect(exportCount(db, { ...all, categoryIds: ['food', 'gift'] })).toBe(2)
    expect(exportRows(db, { ...all, categoryIds: ['food'] }).map((row) => row.id)).toEqual(['t2'])
  })

  it('orders the rows oldest day first, then as recorded, the outgoing side first (rule 4)', () => {
    const rows = exportRows(db, all)
    expect(rows.map((row) => `${row.id}:${row.kind}`)).toEqual([
      't2:expense',
      'd1-e1:debt',
      'r1:out',
      'r1:in',
      't3:income',
      't1:expense',
    ])
    expect(rows.find((row) => row.kind === 'out')?.amount).toBe(-100000)
    expect(rows.find((row) => row.kind === 'debt')?.amount).toBe(200000)
  })

  const workbook = (rows = exportRows(db, all), wallets: WalletLine[] = []) =>
    exportWorkbook({
      rows,
      categories: {
        expense: categoryChoices(db, 'p1', 'expense'),
        income: categoryChoices(db, 'p1', 'income'),
      },
      wallets,
      t: translate,
      minorUnit: () => 2,
    })

  it('writes the rows in the UI language: days, signed amounts, text kept as text (rules 5–6)', () => {
    const file = workbook()
    expect(sheetNames(file)).toEqual(['รายการ', 'หมวดหมู่', 'กระเป๋า'])
    const rows = readSheet(file, 1)
    expect(rows[0]).toEqual([
      'วันที่',
      'ประเภท',
      'หมวดหลัก',
      'หมวด',
      'กระเป๋า',
      'จำนวนเงิน',
      'สกุลเงิน',
      'หมายเหตุ',
      'อีเวนต์',
      'แท็ก',
      'ไม่รวมในรายงาน',
    ])
    const day = (text: string) => daySerial(text)
    expect(rows[1]).toEqual([
      day('2026-10-01'),
      'รายจ่าย',
      'shop',
      'อาหาร',
      'cash',
      -65,
      'THB',
      null,
      'เชียงใหม่',
      null,
      'ใช่',
    ])
    expect(rows[2]).toEqual([day('2026-10-02'), 'ยืม · เอ', null, null, 'cash', 2000, 'THB'])
    expect(rows[3]).toEqual([day('2026-10-03'), 'โอนออก', null, null, 'bank', -1000, 'THB'])
    // A formula-like note stays text, without a leading quote.
    expect(rows[5]).toEqual([day('2026-10-05'), 'รายรับ', null, 'gift', 'bank', 3000, 'THB', '=1+1'])
    expect(rows[6]).toEqual([
      day('2026-10-05'),
      'รายจ่าย',
      null,
      'shop',
      'bank',
      -3000,
      'THB',
      'ข้าว, ไข่',
    ])
    expect(rows).toHaveLength(7)
  })

  it('writes the live tags of a row by name, in the order chosen (rule 6, tag.md)', () => {
    const tag = (id: string, name: string, deletedAt: number | null = null) =>
      setup.pulled('tags', { id, bookId: 'p1', name, color: '#2563eb', deletedAt })
    tag('work', 'งาน')
    tag('claim', 'เบิกได้')
    tag('old', 'เก่า', 5)
    setup.transaction('t4', { occurredOn: '2026-10-06', tagIds: ['claim', 'old', 'work'] })
    expect(readSheet(workbook(), 1).at(-1)?.[9]).toBe('เบิกได้, งาน')
  })

  it('lists every category, parents before their children, hidden ones marked (rule 6)', () => {
    setup.pulled('categories', {
      id: 'old',
      bookId: 'p1',
      type: 'expense',
      parentId: null,
      name: 'เก่า',
      icon: 'lucideShapes',
      color: '#475569',
      isHidden: true,
      sortOrder: 0,
    })
    // Only one row is exported; the sheet still lists every category.
    const rows = readSheet(workbook(exportRows(db, { ...all, categoryIds: ['food'] })), 2)
    expect(rows).toEqual([
      ['ประเภท', 'หมวดหลัก', 'หมวด', 'สถานะ'],
      ['รายจ่าย', null, 'interest'],
      ['รายจ่าย', null, 'shop'],
      ['รายจ่าย', 'shop', 'อาหาร'],
      ['รายจ่าย', null, 'เก่า', 'ซ่อนอยู่'],
      ['รายรับ', null, 'gift'],
    ])
  })

  it('lists the wallets with their balances and flags (rule 6)', () => {
    const rows = readSheet(
      workbook(
        [],
        [
          {
            name: 'True',
            currencyCode: 'THB',
            initialBalance: 10000,
            balance: -2550,
            isCreditCard: false,
            excludeFromTotal: false,
            isArchived: false,
          },
          {
            name: 'K Credit',
            currencyCode: 'THB',
            initialBalance: 0,
            balance: -45000,
            isCreditCard: true,
            excludeFromTotal: true,
            isArchived: true,
          },
        ]
      ),
      3
    )
    expect(rows).toEqual([
      ['กระเป๋า', 'สกุลเงิน', 'ยอดเริ่มต้น', 'ยอดคงเหลือ', 'บัตรเครดิต', 'ไม่รวมในยอดรวม', 'สถานะ'],
      ['True', 'THB', 100, -25.5],
      ['K Credit', 'THB', 0, -450, 'ใช่', 'ใช่', 'เก็บถาวร'],
    ])
  })

  it('names the file after the book in ASCII, or the day alone (rule 5)', () => {
    expect(exportFileName('Home budget', '2026-11-09')).toBe(
      'tangpainai-Home-budget-2026-11-09.xlsx'
    )
    expect(exportFileName('ครอบครัว', '2026-11-09')).toBe('tangpainai-2026-11-09.xlsx')
    expect(exportFileName('บ้าน / Home', '2026-11-09')).toBe('tangpainai-Home-2026-11-09.xlsx')
    // Doc examples (export-data.ts).
    expect(exportFileName('My Book 2026', '2026-11-18')).toBe(
      'tangpainai-My-Book-2026-2026-11-18.xlsx'
    )
    expect(exportFileName('ส่วนตัว', '2026-11-18')).toBe('tangpainai-2026-11-18.xlsx')
  })

  it('offers wallets and a category tree with their counts, and the data span', () => {
    expect(walletChoices(db, 'p1').map((w) => `${w.id}:${w.count}`)).toEqual(['cash:3', 'bank:3'])
    const tree = categoryChoices(db, 'p1', 'expense')
    // Same order and time: by id, as the categories list sorts them.
    expect(tree.map((row) => row.id)).toEqual(['interest', 'shop'])
    expect(tree[1].children.map((child) => `${child.id}:${child.count}`)).toEqual(['food:1'])
    expect(tree[1].count).toBe(1)
    expect(dataSpan(db, 'p1')).toEqual({ from: '2026-10-01', to: '2026-10-05' })
  })

  it('marks hidden categories, listing them last (rule 2, #27)', () => {
    setup.pulled('categories', {
      id: 'old',
      bookId: 'p1',
      type: 'expense',
      parentId: null,
      name: 'เก่า',
      icon: 'lucideShapes',
      color: '#475569',
      isHidden: true,
      sortOrder: 0,
    })
    const tree = categoryChoices(db, 'p1', 'expense')
    expect(tree.map((row) => `${row.id}:${row.mark}`)).toEqual([
      'interest:null',
      'shop:null',
      'old:export.hidden',
    ])
    expect(walletChoices(db, 'p1').every((row) => row.mark === null)).toBe(true)
  })
})
