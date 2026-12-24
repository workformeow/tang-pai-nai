import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { BookService } from '@/core/book'
import { setUpEvents } from '@/core/event/event-testing'
import th from '@/core/i18n/th.json'
import { OfflineService } from '@/core/offline'
import { ActivityService, TransferService } from '@/core/transaction'
import type { ActivityScope } from '@/core/transaction'
import { FinancePage } from './finance-page'

/** Today is 9 Nov 2026; wallets cash ฿5,000 and bank ฿60,000. */
describe('FinancePage', () => {
  let setup: Awaited<ReturnType<typeof setUpEvents>>
  let fixture: ComponentFixture<FinancePage>
  const scope = signal<ActivityScope | null>(null)

  const page = () => fixture.nativeElement as HTMLElement
  const plain = (element: Element | null | undefined) =>
    (element?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const section = (name: string) => page().querySelector(`[aria-labelledby="finance-${name}"]`)
  /** A row of "ติดตาม" by where it leads. */
  const row = (link: string) => plain(page().querySelector(`a[href="/finance/${link}"]`))
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const wallet = (id: string, extra: object = {}) =>
    setup.pulled('wallets', {
      id,
      bookId: 'p1',
      name: id,
      currencyCode: 'THB',
      initialBalance: 0,
      icon: 'lucideWallet',
      color: '#16a34a',
      excludeFromTotal: false,
      isArchived: false,
      sortOrder: 5,
      ...extra,
    })
  const rule = (id: string, extra: object = {}) =>
    setup.pulled('recurring_rules', {
      id,
      bookId: 'p1',
      kind: 'transaction',
      walletId: 'bank',
      categoryId: 'shop',
      toWalletId: null,
      amount: 59900,
      note: '',
      excludeFromReport: false,
      startOn: '2026-10-28',
      frequency: 'month',
      interval: 1,
      endOn: null,
      endCount: null,
      confirm: false,
      nextOn: '2026-11-28',
      isPaused: false,
      ...extra,
    })

  beforeEach(async () => {
    localStorage.clear()
    scope.set(null)
    setup = await setUpEvents()
    TestBed.inject(ActivityService).scope = scope
    fixture = TestBed.createComponent(FinancePage)
    await settle()
  })

  afterEach(() => {
    fixture.destroy()
    setup.db.close()
  })

  it('shows the total, archived wallets counted, and no wallet list (wallet rule 7, #27)', async () => {
    wallet('Old', { initialBalance: 100, isArchived: true })
    wallet('Gold', { initialBalance: 4500000, excludeFromTotal: true })
    await settle()
    expect(plain(section('total'))).toBe(`${th.wallets.total} ฿65,001.00`)
    expect(plain(page())).not.toContain('bank')
    expect(section('cards')).toBeNull()
  })

  it('names each total line by flag and code only with several currencies (currency rule 8)', async () => {
    expect(section('total')?.querySelector('app-currency-flag')).toBeNull()
    setup.pulled('currencies', { code: 'JPY', minorUnit: 0, isActive: true, sortOrder: 3 })
    wallet('Trip', { initialBalance: 38500, currencyCode: 'JPY', sortOrder: -1 })
    await settle()
    // Wallet order: the JPY wallet is first, so is its line (currency rule 6).
    expect([...(section('total')?.querySelectorAll('p') ?? [])].map(plain)).toEqual([
      'JPY ¥38,500',
      'THB ฿65,000.00',
    ])
  })

  it('lists cards with what they owe; "ชำระ" opens the pay sheet (credit-card rule 6)', async () => {
    const card = { isCreditCard: true, excludeFromTotal: true }
    wallet('Visa', { ...card, initialBalance: -840000 })
    wallet('Amex', { ...card, sortOrder: 6 })
    await settle()
    expect(plain(section('total'))).toContain('หลังหักหนี้บัตร ฿56,600.00')
    const cards = [...(section('cards')?.querySelectorAll('li') ?? [])]
    expect(cards.map(plain)).toEqual([
      `Visa ${th.wallets.owed} ฿8,400.00 ${th.wallets.pay}`,
      `Amex ${th.wallets.nothingOwed} ฿0.00`,
    ])
    section('cards')?.querySelector('button')?.click()
    expect(TestBed.inject(TransferService).sheet()).toEqual({ mode: 'create', pay: 'Visa' })
  })

  it('keeps a row for debts, recurring and events while the book has none', () => {
    expect(row('debts')).toBe(`${th.title.debts} ${th.finance.debtsNone}`)
    expect(row('recurring')).toBe(`${th.title.recurring} ${th.finance.recurringNone}`)
    expect(row('events')).toBe(`${th.title.events} ${th.finance.eventsNone}`)
    expect(page().querySelector('a[href="/finance/activity"]')).toBeNull()
  })

  it('counts open debts both ways, what is left and how many are overdue', async () => {
    setup.debt('mom')
    setup.entry('mom', 'principal', 1000000)
    setup.entry('mom', 'repayment', 400000)
    setup.debt('joe', { direction: 'lent', dueOn: '2026-10-31' })
    setup.entry('joe', 'principal', 150000)
    await settle()
    expect(row('debts')).toBe(`${th.title.debts} ต้องคืน 1 · รอรับคืน 1 · เลยกำหนด 1฿6,000.00฿1,500.00`)
  })

  it('shows the next rule with its date and amount, but what is due first', async () => {
    rule('late', { nextOn: '2026-12-01' })
    rule('soon')
    rule('off', { nextOn: '2026-11-10', isPaused: true })
    await settle()
    expect(row('recurring')).toBe(`${th.title.recurring} ถัดไป shop · 28 พ.ย. ฿599.00`)
    rule('ask', { startOn: '2026-11-01', nextOn: '2026-11-01', confirm: true })
    await settle()
    expect(row('recurring')).toBe(`${th.title.recurring} ถึงกำหนด 1 รายการ`)
  })

  it('shows the event in use and its spending, else the open one, else none open', async () => {
    setup.event('old', { startOn: '2026-01-01', endOn: '2026-01-05', isClosed: true })
    await settle()
    expect(row('events')).toBe(`${th.title.events} ${th.finance.eventsIdle}`)
    setup.event('japan', { startOn: '2026-12-20', endOn: null })
    await settle()
    expect(row('events')).toBe(`${th.title.events} japan · เริ่ม 20 ธ.ค.`)
    setup.event('trip')
    setup.transaction('t1', { eventId: 'trip', amount: 624000 })
    await settle()
    expect(row('events')).toBe(`${th.title.events} trip · ใช้ไปแล้ว ฿6,240.00`)
  })

  it('has กิจกรรม while the book has any, with the days left at its end (shared-activity rule 7)', async () => {
    const days = (n: number) => Date.now() + n * 86400000
    scope.set({ walletIds: ['cash'], ended: true, expiresAt: days(20) })
    await settle()
    expect(row('activity')).toBe(`${th.title.activity} ${th.finance.activityHint}`)
    scope.set({ walletIds: ['cash'], ended: true, expiresAt: days(4.5) })
    await settle()
    expect(row('activity')).toBe(`${th.title.activity} เหลือ 5 วัน`)
  })

  it('shows only the total and กิจกรรม in a shared book (sharing rule 10)', async () => {
    wallet('Visa', { isCreditCard: true, excludeFromTotal: true, initialBalance: -100 })
    scope.set({ walletIds: null, ended: false, expiresAt: null })
    const books = TestBed.inject(BookService)
    const book = books.current()
    if (!book) throw new Error('no book')
    // The stub's writable signal: the shared book's rows are in.
    TestBed.inject(OfflineService).sharedActive.set(true)
    books.shared.set({
      book,
      role: 'editor',
      owner: { id: 'z', displayName: 'Dad' },
      status: 'ready',
    })
    await settle()
    expect(section('total')).not.toBeNull()
    expect(section('cards')).toBeNull()
    expect([...page().querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/finance/activity',
    ])
  })
})
