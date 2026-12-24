import th from '@/core/i18n/th.json'
import type { SharedReport, SharedTransaction } from '@/core/report-link'
import { reportTexts, wholeDays } from './shared-report'

const t = (key: string, params: Record<string, unknown> = {}): string => {
  let value: unknown = th
  for (const part of key.split('.')) {
    value = (value as Record<string, unknown>)[part]
  }
  return String(value).replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name]))
}

const row = (occurredOn: string, amount = 10000): SharedTransaction => ({
  name: 'กาแฟ',
  icon: 'lucideCoffee',
  color: '#b91c1c',
  occurredOn,
  amount,
  note: '',
})
const report: SharedReport = {
  name: 'อาหาร',
  icon: 'lucideUtensils',
  color: '#EA580C',
  type: 'expense',
  directOnly: false,
  period: { unit: 'month', from: '2026-10-01', to: '2026-10-31' },
  currencyCode: 'THB',
  minorUnit: 2,
  total: 40000,
  shares: null,
  transactions: { count: 4, rows: [row('2026-10-09'), row('2026-10-02'), row('2026-10-02')] },
}
const options = {
  limit: 50,
  asOf: new Date(2026, 11, 24).getTime(),
  locale: 'th-TH-u-ca-gregory',
  t,
}

describe('reportTexts', () => {
  it('says the figures in the reader’s language, signed by the type', () => {
    expect(reportTexts(report, options)).toMatchObject({
      name: 'อาหาร',
      color: '#c2410c',
      period: 'ต.ค. 2026',
      amount: '-400.00',
      tone: 'expense',
      tag: null,
      asOf: 'ข้อมูล ณ 24 ธ.ค. 2026',
    })
    const english = reportTexts({ ...report, type: 'income' }, { ...options, locale: 'en-GB' })
    expect(english).toMatchObject({ period: 'Oct 2026', amount: '+400.00', tone: 'income' })
  })

  it('names "ทั้งหมด" and "อนาคต" by their word, and the parent’s own money by its tag', () => {
    const name = (unit: 'all' | 'future') =>
      reportTexts({ ...report, period: { ...report.period, unit } }, options).period
    expect(name('all')).toBe(th.transactions.period.all)
    expect(name('future')).toBe(th.transactions.period.future)
    expect(reportTexts({ ...report, directOnly: true }, options).tag).toBe(th.reports.directOnly)
  })

  it('counts what is left past the limit, and past the rows it was given', () => {
    // 4 in the report, 3 sent.
    expect(reportTexts(report, options).transactions?.more).toBe('และอีก 1 รายการ')
    const short = reportTexts(report, { ...options, limit: 1 }).transactions
    expect(short?.days.flatMap((day) => day.rows)).toHaveLength(1)
    expect(short?.more).toBe('และอีก 3 รายการ')
    expect(reportTexts({ ...report, transactions: null }, options).transactions).toBeNull()
  })
})

describe('wholeDays', () => {
  const rows = [row('2026-10-03'), row('2026-10-02'), row('2026-10-02')]

  it('drops a day the limit would cut, whose net would be wrong', () => {
    expect(wholeDays(rows, 2)).toEqual([rows[0]])
    expect(wholeDays(rows, 3)).toEqual(rows)
    expect(wholeDays(rows, 9)).toEqual(rows)
  })

  it('cuts a single day longer than the limit', () => {
    expect(wholeDays(rows.slice(1), 1)).toEqual([rows[1]])
    expect(wholeDays([], 5)).toEqual([])
  })
})
