import type { BookLinkCurrency, BookLinkTransaction } from '@/core/book-link'
import { currencyLines, dayCards, linkTabs } from './book-view'

const TODAY = '2026-12-24'
const thb = (figures: Partial<BookLinkCurrency>): BookLinkCurrency => ({
  code: 'THB',
  minorUnit: 2,
  opening: 0,
  income: 0,
  expense: 0,
  categories: [],
  ...figures,
})

describe('linkTabs', () => {
  const span = { first: '2026-10-05', last: '2026-12-21' }

  it('starts with the first day shown, without an empty period before it', () => {
    expect(linkTabs('month', TODAY, span, null)).toEqual([-2, -1, 0])
    expect(linkTabs('month', TODAY, { first: '2026-12-02', last: '2026-12-21' }, null)).toEqual([0])
    expect(linkTabs('year', TODAY, span, null)).toEqual([0])
  })

  it('ends with the last day shown', () => {
    expect(
      linkTabs('month', TODAY, { first: '2026-10-05', last: '2026-11-20' }, '2026-11-25')
    ).toEqual([-2, -1])
    expect(
      linkTabs('day', TODAY, { first: '2026-12-20', last: '2026-12-21' }, '2026-12-22')
    ).toEqual([-4, -3, -2])
  })

  it('has the future only when something lies ahead', () => {
    expect(linkTabs('month', TODAY, { first: '2026-12-01', last: '2027-01-02' }, null)).toEqual([
      0,
      'future',
    ])
  })

  it('always has one', () => {
    expect(linkTabs('month', TODAY, null, null)).toEqual([0])
    expect(linkTabs('month', TODAY, null, '2026-11-25')).toEqual([0])
    expect(linkTabs('all', TODAY, span, '2026-11-25')).toEqual([0])
  })
})

describe('currencyLines', () => {
  it('counts what was spent against the opening and the income', () => {
    const [line] = currencyLines(
      [thb({ opening: 10_000, income: 30_000, expense: 10_000 })],
      'th-TH'
    )
    expect(line).toMatchObject({ left: '300.00', spent: '100.00', total: '400.00', percent: '25%' })
    expect(line).toMatchObject({ size: 25, isOver: false })
  })

  it('keeps the bar full when overspent, and has none with nothing to spend', () => {
    const [over, none] = currencyLines(
      [thb({ income: 10_000, expense: 15_000 }), thb({ opening: -100, expense: 50 })],
      'th-TH'
    )
    expect(over).toMatchObject({ left: '-50.00', percent: '150%', size: 100, isOver: true })
    expect(none.total).toBeNull()
  })
})

describe('dayCards', () => {
  const row = (extra: Partial<BookLinkTransaction>): BookLinkTransaction => ({
    name: 'อาหาร',
    icon: 'i',
    color: 'c',
    type: 'expense',
    currencyCode: 'THB',
    occurredOn: '2026-12-21',
    amount: 10_000,
    note: '',
    ...extra,
  })

  it('nets each day per currency, naming them when there are several', () => {
    const rows = [
      row({}),
      row({ type: 'income', amount: 25_000 }),
      row({ currencyCode: 'JPY', amount: 800 }),
      row({ occurredOn: '2026-12-14' }),
    ]
    const both = [thb({}), { ...thb({}), code: 'JPY', minorUnit: 0 }]
    const cards = dayCards(rows, both, 'th-TH', (day) => (day === '2026-12-21' ? 'วันนี้' : null))
    expect(cards.map(({ title, totals }) => [title, totals])).toEqual([
      ['วันนี้', ['+150.00 THB', '-800 JPY']],
      ['วันจันทร์', ['-100.00 THB']],
    ])
    expect(dayCards([row({})], [thb({})], 'th-TH', () => null)[0].totals).toEqual(['-100.00'])
  })
})
