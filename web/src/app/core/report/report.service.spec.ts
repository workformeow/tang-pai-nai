import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { AuthStore } from '@/core/auth'
import type { AuthUser } from '@/core/auth'
import th from '@/core/i18n/th.json'
import { NetworkStatusService } from '@/core/network'
import { findOp, OfflineService, putRow, SyncService } from '@/core/offline'
import type { LocalDatabase } from '@/core/offline'
import { openTestDatabase } from '@/core/offline/testing-db'
import { PeriodService, TAG_NONE, TransactionService } from '@/core/transaction'
import { netKey, netShares, ReportService } from './report.service'

describe('ReportService', () => {
  let db: LocalDatabase
  let service: ReportService
  const period = () => TestBed.inject(PeriodService)
  let transactions: TransactionService
  const changes = signal(0)

  const offline = {
    isOpen: signal(true),
    sharedActive: signal(false),
    leaveShared: () => undefined,
    isTrusted: signal(true),
    meta: signal(null),
    changes,
    db: () => db,
    write: <T>(work: (database: LocalDatabase) => T): T => {
      const result = db.transaction(work)
      changes.update((n) => n + 1)
      return result
    },
  }
  const sync = {
    canSync: signal(false),
    isSyncing: signal(false),
    lastSyncedAt: signal<number | null>(1),
    rejectedOp: (opId: string) => findOp(db, opId),
  }
  const base = { createdAt: 1, updatedAt: 1, deletedAt: null, changeSeq: 1, updatedBy: 'u1' }
  const pulled = (table: string, row: object) => {
    putRow(db, table, { ...base, ...row })
    changes.update((n) => n + 1)
  }
  const wallet = (id: string, extra: object = {}) =>
    pulled('wallets', {
      id,
      bookId: 'p1',
      name: id,
      currencyCode: 'THB',
      initialBalance: 0,
      icon: 'lucideWallet',
      color: '#15803d',
      excludeFromTotal: false,
      isArchived: false,
      sortOrder: 0,
      ...extra,
    })
  const category = (id: string, type: string, extra: object = {}) =>
    pulled('categories', {
      id,
      bookId: 'p1',
      type,
      parentId: null,
      name: id,
      icon: 'lucideShapes',
      color: '#475569',
      isHidden: false,
      sortOrder: 0,
      ...extra,
    })
  let seq = 0
  const transaction = (occurredOn: string, categoryId: string, amount: number, extra = {}) =>
    pulled('transactions', {
      id: `t${++seq}`,
      bookId: 'p1',
      walletId: 'cash',
      categoryId,
      amount,
      occurredOn,
      note: '',
      excludeFromReport: false,
      ...extra,
    })
  const transfer = (occurredOn: string, from: string, to: string, amount: number) =>
    pulled('transfers', {
      id: `r${++seq}`,
      bookId: 'p1',
      fromWalletId: from,
      toWalletId: to,
      amount,
      occurredOn,
      note: '',
    })

  beforeEach(async () => {
    db = await openTestDatabase()
    localStorage.clear()
    for (const id of ['p1', 'p2']) {
      putRow(db, 'books', {
        ...base,
        id,
        name: id,
        icon: 'lucideHouse',
        color: '#15803d',
        sortOrder: id === 'p1' ? 0 : 1,
      })
    }
    for (const [code, sortOrder] of [
      ['THB', 0],
      ['USD', 1],
    ] as const) {
      putRow(db, 'currencies', {
        code,
        minorUnit: 2,
        isActive: true,
        sortOrder,
        createdAt: 1,
        updatedAt: 1,
        changeSeq: 1,
      })
    }
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: OfflineService, useValue: offline },
        { provide: SyncService, useValue: sync },
        {
          provide: NetworkStatusService,
          useValue: { isOnline: signal(true), serverReachable: signal(true) },
        },
      ],
    })
    TestBed.inject(AuthStore).user.set({ id: 'u1' } as AuthUser)
    service = TestBed.inject(ReportService)
    transactions = TestBed.inject(TransactionService)
    transactions.today.set('2026-11-02')
    wallet('cash', { initialBalance: 10000 })
    wallet('card', { sortOrder: 1 })
    wallet('save', { sortOrder: 2, excludeFromTotal: true })
    category('food', 'expense')
    category('coffee', 'expense', { parentId: 'food', color: '#a16207' })
    category('fun', 'expense', { isHidden: true })
    category('salary', 'income')
    // October, the month before today's.
    transaction('2026-09-30', 'food', 400)
    transaction('2026-10-01', 'salary', 50000)
    transaction('2026-10-05', 'food', 1000)
    transaction('2026-10-06', 'coffee', 300, { walletId: 'card' })
    transaction('2026-10-07', 'food', 200, { excludeFromReport: true })
    transaction('2026-10-09', 'fun', 150)
    transfer('2026-10-08', 'card', 'save', 500)
    transfer('2026-10-10', 'cash', 'card', 100)
    TestBed.tick()
    period().select(-1)
  })

  afterEach(() => db.close())

  it('sums a period like the Transactions tab and adds the balances, the left-out rows and the day average (rules 1, 9–11)', () => {
    expect(service.range()).toEqual({ from: '2026-10-01', to: '2026-10-31' })
    expect(service.summaries()).toEqual([
      {
        currencyCode: 'THB',
        minorUnit: 2,
        income: 50000,
        expense: 1450,
        net: 48550,
        // To the savings wallet, left out of "ทุกกระเป๋า"; cash → card cancels out.
        transfer: -500,
        debt: 0,
        excludedCount: 1,
        excluded: -200,
        // 10,000 initial − 400 on 30 Sep.
        start: 9600,
        // start + net − the left-out row − the transfer out of view.
        end: 9600 + 48550 - 200 - 500,
        cardStart: 0,
        cardEnd: 0,
        // 1,450 / 31 days, rounded half up to the minor unit.
        perDay: 47,
      },
    ])
    expect(service.hasData()).toBe(true)
  })

  it("tells the credit cards' part of the balances, at each end of the period (rule 9)", () => {
    const card = { sortOrder: 1, isCreditCard: true, excludeFromTotal: true }
    wallet('card', { ...card, initialBalance: -6300 })
    // In October the card spent 300, sent 500 out and got 100.
    expect(service.summaries()[0]).toMatchObject({
      start: 9600 - 6300,
      end: 57450 - 6300,
      cardStart: -6300,
      cardEnd: -7000,
    })
  })

  it('filters the whole page by tags (any of them, a row once) or by "no tag"; transfers count 0 then (tag rule 9)', () => {
    const tag = (id: string, deletedAt: number | null = null) =>
      pulled('tags', { id, bookId: 'p1', name: id, color: '#2563eb', deletedAt })
    tag('work')
    tag('trip')
    tag('old', 5)
    transaction('2026-10-11', 'food', 700, { tagIds: ['work'] })
    transaction('2026-10-12', 'food', 90, { tagIds: ['old'] })
    transaction('2026-10-13', 'food', 30, { tagIds: ['work', 'trip'] })
    transaction('2026-10-14', 'food', 5, { tagIds: ['trip'] })
    // The normal report counts tagged rows too.
    expect(service.summaries()[0]).toMatchObject({
      expense: 1450 + 700 + 90 + 30 + 5,
      transfer: -500,
    })
    expect(service.tagOptions().map((option) => option.id)).toEqual(['trip', 'work'])

    service.tagFilter.set(['work'])
    expect(service.activeTags()).toEqual(['work'])
    expect(service.summaries()[0]).toMatchObject({ income: 0, expense: 730, transfer: 0, debt: 0 })
    expect(service.breakdown().map((share) => [share.id, share.amount])).toEqual([['food', 730]])

    // Two tags: a row with either counts, the one with both only once.
    service.tagFilter.set(['work', 'trip'])
    expect(service.summaries()[0]).toMatchObject({ expense: 700 + 30 + 5 })

    // "ไม่มีแท็ก" takes the untagged rows and those whose only tag is gone, and goes alone.
    service.tagFilter.set([TAG_NONE])
    expect(service.summaries()[0]).toMatchObject({ income: 50000, expense: 1450 + 90 })
    service.tagFilter.set(['work', TAG_NONE])
    expect(service.activeTags()).toEqual([TAG_NONE])

    // A tag that is gone drops out of the filter; with none left, everything counts.
    service.tagFilter.set(['old', 'work'])
    expect(service.activeTags()).toEqual(['work'])
    service.tagFilter.set(['old'])
    expect(service.activeTags()).toEqual([])
  })

  it('averages the current period over the days up to today (rule 10)', () => {
    transaction('2026-11-01', 'food', 1001)
    period().select(0)
    expect(service.summaries()[0]).toMatchObject({ expense: 1001, perDay: 501 })
  })

  it('folds sub-categories into their top-level category, largest first, hidden ones too (rules 4–6)', () => {
    expect(service.breakdown()).toEqual([
      {
        id: 'food',
        name: 'food',
        icon: 'lucideShapes',
        color: '#475569',
        type: 'expense',
        amount: 1300,
        count: 2,
        isHidden: false,
        childCount: 1,
        direct: false,
      },
      expect.objectContaining({ id: 'fun', amount: 150, isHidden: true }),
    ])
    service.view.set('income')
    expect(service.breakdown().map((share) => [share.id, share.amount])).toEqual([
      ['salary', 50000],
    ])
  })

  it('pairs income and expense categories by name into net rows in the สุทธิ view (net view)', () => {
    expect(service.netBreakdown()).toEqual([])
    category('food-back', 'income', { name: ' FOOD', color: '#16a34a' })
    transaction('2026-10-12', 'food-back', 400)
    service.view.set('net')
    expect(service.breakdown()).toEqual([])
    expect(
      service
        .netBreakdown()
        .map((row) => [row.key, row.income, row.expense, row.net, row.categoryId])
    ).toEqual([
      ['salary', 50000, 0, 50000, 'salary'],
      // 1,300 spent (coffee folded in), 400 back: the expense side leads.
      ['food', 400, 1300, -900, 'food'],
      ['fun', 0, 150, -150, 'fun'],
    ])
    // More back than spent: the income side leads, with its own look.
    transaction('2026-10-13', 'food-back', 1000)
    expect(service.netBreakdown().find((row) => row.key === 'food')).toMatchObject({
      net: 100,
      categoryId: 'food-back',
      name: ' FOOD',
      color: '#16a34a',
    })
    // A pair that cancels out drops off.
    transaction('2026-10-14', 'food', 100)
    expect(service.netBreakdown().map((row) => row.key)).toEqual(['salary', 'fun'])
  })

  it('keeps the chosen view on the device, รายจ่าย at first (net view)', () => {
    expect(service.view()).toBe('expense')
    service.setView('net')
    expect(localStorage.getItem('tpn-report-view')).toBe('net')
    expect(TestBed.runInInjectionContext(() => new ReportService()).view()).toBe('net')
    localStorage.setItem('tpn-report-view', 'nonsense')
    expect(TestBed.runInInjectionContext(() => new ReportService()).view()).toBe('expense')
  })

  it('folds names for pairing and nets shares furthest from 0 first', () => {
    expect(netKey(' อาหาร ')).toBe('อาหาร')
    expect(netKey('Food')).toBe('food')
    const share = (id: string, type: 'income' | 'expense', name: string, amount: number) => ({
      id,
      name,
      icon: '',
      color: '',
      type,
      amount,
      count: 1,
      isHidden: false,
      childCount: 0,
      direct: false,
    })
    expect(
      netShares(
        [share('i-food', 'income', 'Food', 1000), share('pay', 'income', 'Pay', 500)],
        [share('e-food', 'expense', 'food', 3000)]
      ).map((row) => [row.key, row.net, row.categoryId])
    ).toEqual([
      ['food', -2000, 'e-food'],
      ['pay', 500, 'pay'],
    ])
  })

  it('splits a parent into its children and the money on itself as "ไม่ระบุหมวดย่อย" (Q4)', () => {
    const shares = service.byCategory(
      service.range(),
      service.walletIds(),
      'expense',
      'THB',
      'food'
    )
    expect(shares.map((share) => [share.id, share.amount, share.direct])).toEqual([
      ['food', 1000, true],
      ['coffee', 300, false],
    ])
    expect(
      service.categoryTotal(service.range(), service.walletIds(), ['food', 'coffee'], 'THB')
    ).toBe(1300)
    expect(service.previousRange()).toEqual({ from: '2026-09-01', to: '2026-09-30' })
    const september = { from: '2026-09-01', to: '2026-09-30' }
    expect(service.categoryTotal(september, service.walletIds(), ['food', 'coffee'], 'THB')).toBe(
      400
    )
  })

  it('splits the chosen period into its own months, none inside one month (rule 7)', () => {
    expect(service.trend()).toBeNull()
    period().selectUnit('year')
    const year = service.trend()
    expect(year?.step).toBe('month')
    expect(year?.points).toHaveLength(12)
    expect(year?.points.at(0)).toMatchObject({ from: '2026-01-01', to: '2026-01-31' })
    expect(year?.points.at(8)).toMatchObject({ from: '2026-09-01', income: 0, expense: 400 })
    expect(year?.points.at(9)).toEqual({
      from: '2026-10-01',
      to: '2026-10-31',
      income: 50000,
      expense: 1450,
    })
    period().selectUnit('quarter')
    expect(service.trend()?.points.map((point) => point.from)).toEqual([
      '2026-10-01',
      '2026-11-01',
      '2026-12-01',
    ])
    period().selectCustom({ from: '2026-10-01', to: '2026-10-15' })
    expect(service.trend()).toBeNull()
    // The first and last part are cut to the range.
    period().selectCustom({ from: '2026-09-15', to: '2026-10-05' })
    expect(service.trend()).toEqual({
      step: 'month',
      points: [
        { from: '2026-09-15', to: '2026-09-30', income: 0, expense: 400 },
        { from: '2026-10-01', to: '2026-10-05', income: 50000, expense: 1000 },
      ],
    })
    period().selectCustom({ from: '2025-02-10', to: '2026-10-31' })
    expect(service.trend()?.step).toBe('quarter')
    expect(service.trend()?.points.at(0)?.from).toBe('2025-02-10')
    expect(service.trend()?.points).toHaveLength(8)
    period().selectCustom({ from: '2022-06-01', to: '2026-10-31' })
    expect(service.trend()?.step).toBe('year')
    expect(service.trend()?.points.map((point) => point.from)).toEqual([
      '2022-06-01',
      '2023-01-01',
      '2024-01-01',
      '2025-01-01',
      '2026-01-01',
    ])
  })

  it('follows the Transactions tab wallet, an excluded one too (Q3)', () => {
    transactions.selectWallet('save')
    expect(service.summaries()).toEqual([
      expect.objectContaining({ income: 0, expense: 0, transfer: 500, start: 0, end: 500 }),
    ])
    // Only transfers moved the balance: still worth a card, not the empty state.
    expect(service.hasData()).toBe(true)
    period().select(-2)
    expect(service.hasData()).toBe(false)
  })

  it('shows one currency at a time in the breakdown and trend, the first by default (Q6)', () => {
    wallet('usd', { currencyCode: 'USD', sortOrder: 3 })
    transaction('2026-10-11', 'food', 700, { walletId: 'usd' })
    expect(service.currencies()).toEqual(['THB', 'USD'])
    expect(service.currencyCode()).toBe('THB')
    service.chosenCurrency.set('USD')
    expect(service.breakdown().map((share) => share.amount)).toEqual([700])
    period().selectUnit('year')
    expect(service.trend()?.points.at(9)).toMatchObject({ expense: 700, income: 0 })
  })

  it('reads ภาพรวม over every counted wallet, whatever wallet the tabs chose (#24)', () => {
    const all = service.summaries()
    expect(all.map((line) => line.currencyCode)).toEqual(['THB'])
    expect(all[0]).toMatchObject({ income: 50000, expense: 1450, start: 9600, end: 57450 })
    transactions.selectWallet('card')
    expect(service.summaries()[0]).toMatchObject({ income: 0, expense: 300 })
    expect(service.overview()).toEqual(all)
    // An out-of-total wallet stays out, as in the tabs' "ทุกกระเป๋า".
    expect(service.allWalletIds()).toEqual(['cash', 'card'])
  })

  it('counts open wallets per currency and offers ภาพรวม only with more than one (#24)', () => {
    expect(service.manyCurrencies()).toBe(false)
    // An out-of-total wallet in another currency is not enough.
    wallet('usd-save', { currencyCode: 'USD', sortOrder: 3, excludeFromTotal: true })
    expect(service.manyCurrencies()).toBe(false)
    wallet('usd', { currencyCode: 'USD', sortOrder: 4 })
    wallet('usd-old', { currencyCode: 'USD', sortOrder: 5, isArchived: true })
    transaction('2026-10-11', 'food', 700, { walletId: 'usd' })
    expect(service.manyCurrencies()).toBe(true)
    expect([...service.walletCounts()]).toEqual([
      ['THB', 2],
      ['USD', 1],
    ])
    expect(service.overview().map((line) => [line.currencyCode, line.expense])).toEqual([
      ['THB', 1450],
      ['USD', 700],
    ])
  })

  it('compares a custom range with the days just before it, as long as it (E4)', () => {
    period().selectCustom({ from: '2026-10-11', to: '2026-10-20' })
    expect(service.range()).toEqual({ from: '2026-10-11', to: '2026-10-20' })
    expect(service.previousRange()).toEqual({ from: '2026-10-01', to: '2026-10-10' })
  })

  it('has every unit of the Transactions tab, "วัน" and "สัปดาห์" too (Q2)', () => {
    period().selectUnit('week')
    period().select(-5)
    expect(service.range()).toEqual({ from: '2026-09-28', to: '2026-10-04' })
    expect(service.summaries()[0]).toMatchObject({ income: 50000, expense: 400 })
    expect(service.previousRange()).toEqual({ from: '2026-09-21', to: '2026-09-27' })
    expect(service.trend()).toBeNull()
    transaction('2026-11-02', 'food', 250)
    period().selectUnit('day')
    expect(service.range()).toEqual({ from: '2026-11-02', to: '2026-11-02' })
    expect(service.summaries()[0]).toMatchObject({ expense: 250, perDay: null })
  })

  it('runs "ทั้งหมด" from the first row to the last, with no period before it', () => {
    transaction('2026-12-20', 'food', 900)
    period().selectUnit('all')
    expect(service.range()).toEqual({ from: '2026-09-30', to: '2026-12-20' })
    expect(service.summaries()[0]).toMatchObject({ income: 50000, expense: 2750 })
    expect(service.previousRange()).toBeNull()
    expect(service.trend()?.points.map((point) => point.from)).toEqual([
      '2026-09-30',
      '2026-10-01',
      '2026-11-01',
      '2026-12-01',
    ])
  })

  it('reports "อนาคต" like any month: its rows, or nothing, with no day average or period before', () => {
    period().select('future')
    expect(service.range()).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(service.hasData()).toBe(false)
    transaction('2026-12-20', 'food', 900)
    transaction('2027-01-05', 'salary', 2000)
    expect(service.range()).toEqual({ from: '2026-12-01', to: '2027-01-05' })
    expect(service.summaries()[0]).toMatchObject({ income: 2000, expense: 900, perDay: null })
    expect(service.hasData()).toBe(true)
    expect(service.previousRange()).toBeNull()
    expect(service.trend()?.points).toHaveLength(2)
  })

  it('shares the period with the Transactions tab both ways (Q2)', () => {
    expect(transactions.items().map((item) => item.occurredOn)).toContain('2026-10-05')
    period().selectUnit('year')
    expect(transactions.items().map((item) => item.occurredOn)).toContain('2026-09-30')
    expect(service.range()).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })

  it('keeps the chosen period when a write or a pull reads the book again', () => {
    pulled('books', {
      id: 'p1',
      name: 'renamed',
      icon: 'lucideHouse',
      color: '#15803d',
      sortOrder: 0,
    })
    TestBed.tick()
    expect(period().tab()).toBe(-1)
  })
})
