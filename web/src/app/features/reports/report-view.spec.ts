import { balanceLines, sharePercent } from './report-view'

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
    expect(sharePercent(1, 3, locale)).toBe('33.3%')
    expect(sharePercent(5, 0, locale)).toBe('0%')
  })
})
