import type { DebtItem } from '@/core/debt'
import th from '@/core/i18n/th.json'
import { debtHero } from './debt-view'

const t = (key: string, params: Record<string, unknown> = {}): string => {
  let value: unknown = th
  for (const part of key.split('.')) {
    value = (value as Record<string, unknown> | undefined)?.[part]
  }
  return (typeof value === 'string' ? value : key).replace(
    /\{\{\s*(\w+)\s*\}\}/g,
    (_, name: string) => String(params[name])
  )
}

/** 3,000 of 10,000 paid back to แม่, no due date. */
const item = (extra: Partial<DebtItem> = {}, debt: Partial<DebtItem['debt']> = {}) =>
  ({
    debt: {
      direction: 'borrowed',
      person: 'แม่',
      note: 'ซ่อมรถ',
      currencyCode: 'THB',
      countAs: 'spent',
      categoryId: null,
      dueOn: null,
      ...debt,
    },
    minorUnit: 2,
    total: 1000000,
    paid: 300000,
    left: 700000,
    interest: 0,
    instalments: 0,
    lastOn: '2026-12-20',
    closed: false,
    forgiven: false,
    overdue: false,
    ...extra,
  }) as DebtItem

const hero = (extra?: Partial<DebtItem>, debt?: Partial<DebtItem['debt']>) =>
  debtHero(item(extra, debt), t, 'th-TH-u-ca-gregory', '2026-12-26')

describe('debtHero', () => {
  it('says whose, what is left and what is paid; no due date, no second figure', () => {
    expect(hero()).toEqual({
      name: 'ต้องคืน แม่',
      amount: '฿7,000.00',
      share: 30,
      facts: [{ text: '฿3,000.00', label: 'คืนแล้ว จาก ฿10,000.00' }],
      interest: '',
    })
    expect(hero({}, { direction: 'lent' }).name).toBe('รอรับคืนจาก แม่')
  })

  it('counts the days to the due date, in red once overdue', () => {
    const due = (dueOn: string, overdue = false) => hero({ overdue }, { dueOn }).facts[1]
    expect(due('2027-01-31')).toEqual({ text: 'อีก 36 วัน', label: 'กำหนดคืน 31 ม.ค. 2027' })
    expect(due('2026-12-27').text).toBe('พรุ่งนี้')
    expect(due('2026-12-26').text).toBe('วันนี้')
    expect(due('2026-12-20', true)).toEqual({
      text: 'เลยมา 6 วัน',
      label: 'กำหนดคืน 20 ธ.ค. 2026',
      tone: 'warn',
    })
  })

  it('counts the instalments of a repaid debt', () => {
    const shown = hero({ instalments: 3 }, { countAs: 'repaid' })
    expect(shown.name).toBe('ผ่อน แม่ · เหลือ')
    expect(shown.facts[0].label).toBe('จ่ายแล้ว 3 งวด จาก ฿10,000.00')
  })

  it('shows a closed debt’s total and how it was closed', () => {
    const closed = { closed: true, left: 0, paid: 1000000 }
    expect(hero(closed)).toMatchObject({
      name: 'ยืม แม่ · ปิดแล้ว',
      amount: '฿10,000.00',
      share: 100,
      facts: [{ text: 'คืนครบ', label: 'ปิด 20 ธ.ค. 2026' }],
    })
    expect(hero({ ...closed, forgiven: true }).facts[0].text).toBe('ยกหนี้')
  })

  it('says it was overpaid, and the interest only when there is some', () => {
    expect(hero({ left: -5000 })).toMatchObject({ name: 'แม่ · จ่ายเกิน', amount: '฿50.00' })
    expect(hero({ interest: 40000 }).interest).toBe('ดอกเบี้ยจ่ายแล้ว ฿400.00')
  })
})
