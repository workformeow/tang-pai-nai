import { daysOf, isBackwards, rangeOf, viewKey } from './book-link-view'
import type { RangeChoice } from './book-link-view'

const TODAY = '2026-12-24'
const pick = (choice: RangeChoice, from = '', to = '') => ({ choice, from, to })

describe('daysOf', () => {
  it.each([
    ['all', null],
    ['month', '2026-12-01'],
    ['three', '2026-10-01'],
    ['year', '2026-01-01'],
  ] as const)('%s starts on %s and has no end', (choice, from) => {
    expect(daysOf(pick(choice, '2026-05-05', '2026-06-06'), TODAY)).toEqual({ from, to: null })
  })

  it('counts three months over a new year', () => {
    expect(daysOf(pick('three'), '2027-01-31').from).toBe('2026-11-01')
  })

  it('takes the dates of a custom range, the last one if there is one', () => {
    expect(daysOf(pick('custom', '2026-12-14', '2026-12-21'), TODAY)).toEqual({
      from: '2026-12-14',
      to: '2026-12-21',
    })
    expect(daysOf(pick('custom', '2026-12-14'), TODAY).to).toBeNull()
  })
})

describe('rangeOf', () => {
  const of = (showFrom: string | null, showTo: string | null = null, today = TODAY) =>
    rangeOf({ showFrom, showTo }, today)

  it('knows a ready-made range again while it means the same days', () => {
    expect(of(null).choice).toBe('all')
    expect(of('2026-10-01').choice).toBe('three')
    // A month later the link still starts in October, so it is its own dates now.
    expect(of('2026-10-01', null, '2027-01-05')).toEqual(pick('custom', '2026-10-01'))
  })

  it('is custom with a last day, whatever the first', () => {
    expect(of('2026-12-01', '2026-12-21')).toEqual(pick('custom', '2026-12-01', '2026-12-21'))
  })

  it('starts a new link on everything, with this month ready for custom dates', () => {
    expect(rangeOf(null, TODAY)).toEqual(pick('all', '2026-12-01'))
  })
})

it('isBackwards minds only custom dates', () => {
  expect(isBackwards(pick('custom', '2026-12-21', '2026-12-14'))).toBe(true)
  expect(isBackwards(pick('custom', '2026-12-14', '2026-12-14'))).toBe(false)
  expect(isBackwards(pick('custom', '2026-12-14'))).toBe(false)
  expect(isBackwards(pick('all', '2026-12-21', '2026-12-14'))).toBe(false)
})

it('viewKey says what a link shows; notes go with the transactions', () => {
  expect(viewKey({ showTransactions: true, showNotes: true })).toBe('bookLinks.withNotes')
  expect(viewKey({ showTransactions: true, showNotes: false })).toBe('bookLinks.withoutNotes')
  expect(viewKey({ showTransactions: false, showNotes: true })).toBe('bookLinks.totalsOnly')
})
