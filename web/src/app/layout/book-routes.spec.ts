import { isBookTab, isReportsTab, isTransactionsTab, isWalletTab } from './book-routes'

describe('isBookTab', () => {
  it('is true on the tabs that show a book, their child pages and queries', () => {
    for (const url of ['/transactions', '/transactions/new', '/finance', '/reports?x=1']) {
      expect(isBookTab(url)).toBe(true)
    }
  })

  it('is false elsewhere, including look-alike paths', () => {
    for (const url of ['/account', '/account/books', '/auth/lock', '/financex', '/']) {
      expect(isBookTab(url)).toBe(false)
    }
  })
})

describe('isWalletTab', () => {
  it('is true on the tabs that need a wallet (wallet rule 12)', () => {
    for (const url of ['/transactions', '/transactions/new', '/finance', '/finance?x=1']) {
      expect(isWalletTab(url)).toBe(true)
    }
  })

  it('is false on Reports, Account and look-alike paths', () => {
    for (const url of ['/reports', '/account', '/financex', '/']) {
      expect(isWalletTab(url)).toBe(false)
    }
  })
})

describe('isReportsTab', () => {
  it('is true on the Reports tab itself only, whose header is the Transactions tab’s', () => {
    expect(isReportsTab('/reports')).toBe(true)
    expect(isReportsTab('/reports?x=1')).toBe(true)
    expect(isReportsTab('/reports/category/c1')).toBe(false)
    expect(isReportsTab('/transactions')).toBe(false)
  })
})

describe('doc examples (book-routes.ts)', () => {
  it('match the e.g. lines', () => {
    expect(isBookTab('/finance/debts')).toBe(true)
    expect(isBookTab('/account')).toBe(false)
    expect(isWalletTab('/transactions?fix=1')).toBe(true)
    expect(isWalletTab('/reports')).toBe(false)
    expect(isReportsTab('/reports?unit=year')).toBe(true)
    expect(isReportsTab('/reports/currencies')).toBe(false)
    expect(isTransactionsTab('/transactions#top')).toBe(true)
  })
})
