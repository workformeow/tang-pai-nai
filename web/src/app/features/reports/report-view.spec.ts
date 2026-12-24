import { balanceLines, periodName, sharePercent } from './report-view'

describe('periodName', () => {
  it('names a period by its dates, ค.ศ. in both languages', () => {
    const october = { from: '2026-10-01', to: '2026-10-31' }
    expect(periodName('month', october, 'th-TH-u-ca-gregory')).toBe('ต.ค. 2026')
    expect(periodName('month', october, 'en-GB')).toBe('Oct 2026')
    expect(periodName('quarter', october, 'en-GB')).toBe('Q4 2026')
    expect(periodName('year', { from: '2026-01-01', to: '2026-12-31' }, 'th')).toBe('2026')
    expect(periodName('custom', { from: '2026-09-15', to: '2026-10-14' }, 'th')).toBe(
      '15/09/2026 – 14/10/2026'
    )
  })
})

describe('sharePercent', () => {
  it('rounds to one decimal and is 0% of nothing', () => {
    expect(sharePercent(1300, 1450, 'en-GB')).toBe('89.7%')
    expect(sharePercent(1, 3, 'en-GB')).toBe('33.3%')
    expect(sharePercent(5, 0, 'en-GB')).toBe('0%')
  })
})

describe('balanceLines', () => {
  const line = (start: number, end: number, cardStart = 0, cardEnd = 0) => ({
    start,
    end,
    cardStart,
    cardEnd,
  })

  it('names ยอดรวม and หลังหักหนี้บัตร on every wallet, the second only with card debt', () => {
    const after = { label: 'reports.afterCards', start: 379, end: 350, owes: false }
    // The doc's example.
    expect(balanceLines(line(379, 350, -63, -120), null)).toEqual([
      { label: 'wallets.total', start: 442, end: 470, owes: false },
      after,
    ])
    // Paid off by the end: the line stays, for the start.
    expect(balanceLines(line(379, 350, -63, 0), null)).toContainEqual(after)
    expect(balanceLines(line(379, 350), null)).toEqual([
      { label: 'wallets.total', start: 379, end: 350, owes: false },
    ])
  })

  it('names one wallet ยอดเงิน, and one card ค้างจ่าย unless it was overpaid', () => {
    expect(balanceLines(line(82, 69), { isCreditCard: false })).toEqual([
      { label: 'transactions.balance', start: 82, end: 69, owes: false },
    ])
    expect(balanceLines(line(-63, -120, -63, -120), { isCreditCard: true })).toEqual([
      { label: 'wallets.owed', start: 63, end: 120, owes: true },
    ])
    expect(balanceLines(line(-63, 0, -63, 0), { isCreditCard: true })).toEqual([
      { label: 'wallets.owed', start: 63, end: 0, owes: false },
    ])
    expect(balanceLines(line(-63, 5, -63, 5), { isCreditCard: true })).toEqual([
      { label: 'transactions.balance', start: -63, end: 5, owes: false },
    ])
  })
})

const locale = 'th-TH-u-ca-gregory'

describe('doc examples (report-view.ts)', () => {
  it('match the e.g. lines', () => {
    expect(periodName('month', { from: '2026-10-01', to: '2026-10-31' }, locale)).toBe('ต.ค. 2026')
    expect(periodName('quarter', { from: '2026-07-01', to: '2026-09-30' }, locale)).toBe('Q3 2026')
    expect(periodName('custom', { from: '2026-10-01', to: '2026-10-15' }, locale)).toBe(
      '01/10/2026 – 15/10/2026'
    )
    expect(sharePercent(1, 3, locale)).toBe('33.3%')
    expect(sharePercent(5, 0, locale)).toBe('0%')
  })
})
