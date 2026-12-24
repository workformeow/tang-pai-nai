import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { AuthStore } from '@/core/auth'
import type { AuthUser } from '@/core/auth'
import { BookService } from '@/core/book'
import th from '@/core/i18n/th.json'
import { NetworkStatusService } from '@/core/network'
import { findOp, getRow, listOps, OfflineService, putRow, SyncService } from '@/core/offline'
import type { LocalDatabase } from '@/core/offline'
import { openTestDatabase } from '@/core/offline/testing-db'
import { WalletService } from '@/core/wallet'
import { ActivityService } from './activity.service'
import { PeriodService } from './period.service'
import { TransactionService } from './transaction.service'
import type { TransactionValues } from './transaction.type'

describe('TransactionService', () => {
  let db: LocalDatabase
  let service: TransactionService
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
  /** Rows as a pull would write them, outside the outbox. */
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
      color: '#16a34a',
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
  const transaction = (id: string, extra: object = {}) =>
    pulled('transactions', {
      id,
      bookId: 'p1',
      walletId: 'cash',
      categoryId: 'food',
      amount: 1000,
      occurredOn: '2026-11-02',
      note: '',
      excludeFromReport: false,
      ...extra,
    })
  const values: TransactionValues = {
    walletId: 'card',
    categoryId: 'food',
    amount: 6500,
    occurredOn: '2026-11-02',
    note: '  ลาเต้เย็น ',
    excludeFromReport: false,
  }
  const november = { from: '2026-11-01', to: '2026-11-30' }

  beforeEach(async () => {
    db = await openTestDatabase()
    localStorage.clear()
    for (const id of ['p1', 'p2']) {
      putRow(db, 'books', {
        ...base,
        id,
        name: id,
        icon: 'lucideHouse',
        color: '#16a34a',
        sortOrder: id === 'p1' ? 0 : 1,
      })
    }
    for (const [code, minorUnit, sortOrder] of [
      ['THB', 2, 0],
      ['USD', 2, 1],
    ] as const) {
      putRow(db, 'currencies', {
        code,
        minorUnit,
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
    service = TestBed.inject(TransactionService)
    wallet('cash', { sortOrder: 0 })
    wallet('card', { sortOrder: 1 })
    category('food', 'expense')
    category('salary', 'income')
  })

  afterEach(() => db.close())

  it('counts the live transactions of some wallets within some days', () => {
    transaction('t1', { occurredOn: '2026-11-01' })
    transaction('t2', { occurredOn: '2026-11-30', excludeFromReport: true })
    transaction('t3', { occurredOn: '2026-12-01' })
    transaction('t4', { occurredOn: '2026-11-15', walletId: 'card' })
    transaction('t5', { occurredOn: '2026-11-15', deletedAt: 5 })
    expect(service.count('p1', ['cash'], november)).toBe(2)
    expect(service.count('p1', ['cash', 'card'], { from: null, to: null })).toBe(4)
    expect(service.count('p1', ['cash'], { from: '2026-11-30', to: null })).toBe(2)
    expect(service.count('p1', [], november)).toBe(0)
    expect(service.count('p2', ['cash'], november)).toBe(0)
  })

  describe('activity (docs/features/shared-activity.md)', () => {
    // ActivityService reads the same database and TransactionService.today().
    const activity = () => TestBed.inject(ActivityService)
    const now = Date.now()
    const recent = now - 60_000

    it('has no scope while only I wrote in the book (rule 7)', () => {
      transaction('mine', { createdAt: recent, updatedAt: recent })
      expect(activity().scope()).toBeNull()
    })

    it('reaches the shared wallets and those someone else wrote in, and says when sharing ended (rules 1, 7)', () => {
      transaction('theirs', {
        addedBy: 'm1',
        updatedBy: 'm1',
        createdAt: recent,
        updatedAt: recent,
      })
      expect(activity().scope()).toEqual({
        walletIds: ['cash'],
        ended: false,
        expiresAt: recent + 90 * 86_400_000,
      })
      activity().setShares('p1', ['card'], 1)
      expect(activity().scope()?.walletIds).toEqual(['card', 'cash'])
      activity().setShares('p1', [], 0)
      expect(activity().scope()).toMatchObject({ walletIds: ['cash'], ended: true })
    })

    it('forgets a member’s row once it is 90 days old (rule 1)', () => {
      const old = now - 91 * 86_400_000
      transaction('theirs', { addedBy: 'm1', updatedBy: 'm1', createdAt: old, updatedAt: old })
      expect(activity().scope()).toBeNull()
    })

    it('lists the latest action of each row in scope, deleted ones too, newest first (rules 1–4)', () => {
      transaction('added', { addedBy: 'm1', updatedBy: 'm1', createdAt: recent, updatedAt: recent })
      transaction('edited', { updatedBy: 'm1', createdAt: recent - 300_000, updatedAt: recent - 1 })
      transaction('deleted', {
        updatedBy: 'm1',
        createdAt: recent - 600_000,
        updatedAt: recent - 2,
        deletedAt: recent - 2,
      })
      transaction('mine', { createdAt: recent - 3, updatedAt: recent - 3 })
      transaction('elsewhere', { walletId: 'card', updatedBy: 'm1', updatedAt: recent })
      transaction('old', { updatedBy: 'm1', createdAt: 1, updatedAt: now - 91 * 86_400_000 })

      const lines = activity().list({ walletIds: ['cash'], ended: false, expiresAt: null })
      expect(lines.map((line) => [line.id, line.action, line.actor])).toEqual([
        ['added', 'added', 'm1'],
        ['edited', 'edited', 'm1'],
        ['deleted', 'deleted', 'm1'],
        ['mine', 'added', null],
      ])
      expect(lines[0]).toMatchObject({ categoryName: 'food', walletName: 'cash', type: 'expense' })
    })
  })

  it('lists a period newest day first, then the one recorded last (rule 13), with its category and wallet', () => {
    transaction('a', { occurredOn: '2026-11-01', createdAt: 5 })
    transaction('b', { occurredOn: '2026-11-02', createdAt: 1 })
    transaction('c', { occurredOn: '2026-11-02', createdAt: 9, categoryId: 'salary' })
    transaction('october', { occurredOn: '2026-10-31' })
    transaction('gone', { deletedAt: 5 })
    transaction('other', { bookId: 'p2' })
    const items = service.list(november)
    expect(items.map((item) => item.id)).toEqual(['c', 'b', 'a'])
    expect(items[0]).toMatchObject({
      type: 'income',
      categoryName: 'salary',
      walletName: 'cash',
      currencyCode: 'THB',
    })
    expect(service.list({ from: null, to: null }).map((item) => item.id)).toContain('october')
    expect(service.list(november, ['card'])).toEqual([])
    expect(service.list(november, [])).toEqual([])
  })

  it('sums income and expense per currency, leaving out excludeFromReport rows (rule 11)', () => {
    wallet('usd', { currencyCode: 'USD' })
    transaction('a', { amount: 1000 })
    transaction('b', { amount: 250, excludeFromReport: true })
    transaction('c', { amount: 50000, categoryId: 'salary' })
    transaction('d', { amount: 700, walletId: 'usd' })
    expect(service.summary(november)).toEqual([
      {
        currencyCode: 'THB',
        minorUnit: 2,
        income: 50000,
        expense: 1000,
        net: 49000,
        transfer: 0,
        debt: 0,
        cardExpense: 0,
      },
      {
        currencyCode: 'USD',
        minorUnit: 2,
        income: 0,
        expense: 700,
        net: -700,
        transfer: 0,
        debt: 0,
        cardExpense: 0,
      },
    ])
  })

  it('counts the expense paid from credit cards apart, for the summary card', () => {
    wallet('visa', { isCreditCard: true, excludeFromTotal: true })
    transaction('a', { amount: 1000 })
    transaction('b', { amount: 2500, walletId: 'visa' })
    transaction('c', { amount: 300, walletId: 'visa', excludeFromReport: true })
    transaction('d', { amount: 40000, walletId: 'visa', categoryId: 'salary' })
    expect(service.summary(november)).toEqual([
      expect.objectContaining({ income: 40000, expense: 3500, cardExpense: 2500 }),
    ])
    expect(service.summary(november, ['cash'])).toEqual([
      expect.objectContaining({ expense: 1000, cardExpense: 0 }),
    ])
  })

  it('creates a transaction in the current book, trims the note and remembers the wallet', () => {
    const id = service.save(null, values)
    const row = getRow(db, 'transactions', id)
    expect(row).toMatchObject({
      bookId: 'p1',
      walletId: 'card',
      amount: 6500,
      note: 'ลาเต้เย็น',
      deletedAt: null,
    })
    expect(listOps(db, 'pending').map((op) => [op.table, op.rowId])).toEqual([['transactions', id]])
    expect(service.defaultWalletId()).toBe('card')
  })

  it('edits in place, keeping createdAt, book and baseSeq', () => {
    transaction('t1', { createdAt: 77, changeSeq: 9 })
    service.save('t1', { ...values, amount: 99 })
    expect(getRow(db, 'transactions', 't1')).toMatchObject({
      amount: 99,
      createdAt: 77,
      bookId: 'p1',
    })
    expect(listOps(db, 'pending')[0].baseSeq).toBe(9)
  })

  it('deletes as a tombstone and brings it back for undo (rule 7)', () => {
    transaction('t1')
    service.remove('t1')
    expect(service.byId('t1')).toBeNull()
    expect(listOps(db, 'pending')[0].op).toBe('delete')
    service.restore('t1')
    expect(service.byId('t1')).not.toBeNull()
    expect(listOps(db, 'pending')).toHaveLength(1)
  })

  it('starts a new one on the first open wallet when none was used here', () => {
    expect(service.defaultWalletId()).toBe('cash')
    localStorage.setItem('tpn-book:tx:p1', 'gone')
    expect(service.defaultWalletId()).toBe('cash')
  })

  it('ranks "ใช้บ่อย" by uses in the last 90 days of the type, ties to the one recorded last', () => {
    service.today.set('2026-11-02')
    category('coffee', 'expense')
    category('fuel', 'expense')
    transaction('t1', { categoryId: 'coffee', createdAt: 10 })
    transaction('t2', { categoryId: 'coffee', createdAt: 11 })
    transaction('t3', { categoryId: 'food', createdAt: 12 })
    transaction('t4', { categoryId: 'fuel', createdAt: 13 })
    transaction('t5', { categoryId: 'fuel', occurredOn: '2026-08-01' }) // older than 90 days
    transaction('t6', { categoryId: 'food', deletedAt: 20 })
    transaction('t7', { categoryId: 'salary' })
    transaction('t8', { categoryId: 'food', bookId: 'p2' })
    expect(service.frequentCategoryIds('p1', 'expense')).toEqual(['coffee', 'fuel', 'food'])
    expect(service.frequentCategoryIds('p1', 'income')).toEqual(['salary'])
    expect(service.frequentCategoryIds('p1', 'expense', 90, 1)).toEqual(['coffee'])
    expect(service.frequentCategoryIds('', 'expense')).toEqual([])
  })

  it('remembers the type of the last one added, per book', () => {
    expect(service.lastType()).toBe('expense')
    service.rememberType('income')
    expect(service.lastType()).toBe('income')
    expect(service.lastType('p2')).toBe('expense')
  })

  it('tombstones live transactions whose wallet or category was deleted elsewhere (rule 10)', () => {
    transaction('t1', { walletId: 'card' })
    transaction('t2', { categoryId: 'salary' })
    transaction('t3')
    wallet('card', { sortOrder: 1, deletedAt: 9 })
    category('salary', 'income', { deletedAt: 9 })
    TestBed.tick()
    expect(service.byId('t1')).toBeNull()
    expect(service.byId('t2')).toBeNull()
    expect(service.byId('t3')).not.toBeNull()
    expect(listOps(db, 'pending').map((op) => [op.rowId, op.op])).toEqual([
      ['t1', 'delete'],
      ['t2', 'delete'],
    ])
  })

  it('moves live transactions of a merged category to its target instead (category rule 15)', () => {
    category('coffee', 'expense')
    transaction('t1', { categoryId: 'coffee' })
    category('coffee', 'expense', { deletedAt: 9, mergedIntoId: 'food' })
    TestBed.tick()
    expect(service.byId('t1')).toMatchObject({ categoryId: 'food', deletedAt: null })
    // The server makes the same move: nothing to push.
    expect(listOps(db, 'pending')).toHaveLength(0)
  })

  it('shows every wallet but those left out of the total, archived ones included (rule 11)', () => {
    wallet('kid', { excludeFromTotal: true })
    wallet('old', { isArchived: true })
    expect(service.viewWalletIds().sort()).toEqual(['card', 'cash', 'old'])
    service.selectWallet('kid')
    expect(service.viewWalletIds()).toEqual(['kid'])
    expect(JSON.parse(localStorage.getItem('tpn-book:tx:view:p1') ?? '{}')).toEqual({
      walletId: 'kid',
    })
  })

  it('shows credit cards under every wallet though they are out of the total (credit-card rule 5)', () => {
    wallet('kid', { excludeFromTotal: true })
    wallet('kcard', { excludeFromTotal: true, isCreditCard: true })
    expect(service.viewWalletIds().sort()).toEqual(['card', 'cash', 'kcard'])
  })

  describe('the period both tabs share (PeriodService)', () => {
    const period = () => TestBed.inject(PeriodService)

    it('starts the tabs at the oldest transaction and goes back to the current one on a new unit', () => {
      service.today.set('2026-11-02')
      transaction('old', { occurredOn: '2026-08-20' })
      expect(period().tabs()).toEqual([-3, -2, -1, 0, 'future'])
      period().select(-1)
      expect(period().range()).toEqual({ from: '2026-10-01', to: '2026-10-31' })
      expect(service.items().map((item) => item.id)).toEqual([])
      period().selectUnit('year')
      expect(period().tab()).toBe(0)
      expect(period().range()).toEqual({ from: '2026-01-01', to: '2026-12-31' })
      expect(service.items().map((item) => item.id)).toEqual(['old'])
    })

    it('moves to the next or previous period and stops at the ends', () => {
      service.today.set('2026-11-02')
      // The service opened on the real date's month; the new day moves it to November.
      TestBed.tick()
      period().move(1)
      expect(period().tab()).toBe('future')
      period().move(1)
      expect(period().tab()).toBe('future')
      period().move(-1)
      period().move(-1)
      expect(period().tab()).toBe(-1)
      expect(period().tabIndex()).toBe(0)
    })

    it('keeps the chosen period and wallet after a write or a pull (the book row is read again)', () => {
      service.today.set('2026-11-02')
      transaction('old', { occurredOn: '2026-08-20' })
      TestBed.tick()
      service.selectWallet('card')
      period().select(-1)
      service.save(null, values)
      TestBed.tick()
      pulled('books', {
        id: 'p1',
        name: 'renamed',
        icon: 'lucideHouse',
        color: '#16a34a',
        sortOrder: 0,
      })
      TestBed.tick()
      expect(period().tab()).toBe(-1)
      expect(service.viewWalletId()).toBe('card')
    })

    it('moves the current period and "อนาคต" on with the date, and keeps any other', () => {
      service.today.set('2026-11-30')
      TestBed.tick()
      period().select(0)
      service.today.set('2026-12-01')
      TestBed.tick()
      expect(period().range()).toEqual({ from: '2026-12-01', to: '2026-12-31' })
      period().select('future')
      service.today.set('2027-01-01')
      TestBed.tick()
      expect(period().range()).toEqual({ from: '2027-02-01', to: null })
      period().select(-1)
      service.today.set('2027-02-01')
      TestBed.tick()
      expect(period().range()).toEqual({ from: '2026-12-01', to: '2026-12-31' })
      expect(period().tab()).toBe(-2)
    })

    it('remembers the unit per book but not a custom range, and reads the old Transactions key', () => {
      period().selectUnit('week')
      expect(localStorage.getItem('tpn-book:tx:period:unit:p1')).toBe('week')
      period().selectCustom({ from: '2026-10-01', to: '2026-10-15' })
      expect(period().tab()).toBe(0)
      expect(period().custom()).toEqual({ from: '2026-10-01', to: '2026-10-15' })
      expect(localStorage.getItem('tpn-book:tx:period:unit:p1')).toBe('week')
      localStorage.setItem('tpn-book:tx:view:p2', JSON.stringify({ walletId: null, unit: 'year' }))
      TestBed.inject(BookService).select('p2')
      TestBed.tick()
      expect(period().unit()).toBe('year')
      expect(localStorage.getItem('tpn-book:tx:period:unit:p2')).toBe('year')
    })
  })

  it('narrows the list to categories, counted or excluded rows, and a currency (report.md)', () => {
    wallet('usd', { currencyCode: 'USD' })
    category('coffee', 'expense', { parentId: 'food' })
    transaction('a')
    transaction('b', { categoryId: 'coffee' })
    transaction('c', { categoryId: 'coffee', excludeFromReport: true })
    transaction('d', { categoryId: 'coffee', walletId: 'usd' })
    transaction('e', { categoryId: 'salary' })
    const ids = (filter: Parameters<TransactionService['list']>[2]) =>
      service
        .list(november, null, filter)
        .map((item) => item.id)
        .sort()
    expect(ids({ categoryIds: ['food', 'coffee'] })).toEqual(['a', 'b', 'c', 'd'])
    expect(ids({ categoryIds: ['coffee'], report: 'counted' })).toEqual(['b', 'd'])
    expect(ids({ report: 'excluded' })).toEqual(['c'])
    expect(ids({ categoryIds: ['coffee'], currencyCode: 'THB' })).toEqual(['b', 'c'])
    expect(ids({ categoryIds: [] })).toEqual([])
  })

  it('opens a fix with the refused values', () => {
    service.save(null, values)
    const op = listOps(db, 'pending')[0]
    db.exec(`UPDATE outbox SET status = 'rejected' WHERE op_id = ?`, [op.opId])
    service.openFix(op.opId)
    expect(service.sheet()).toMatchObject({
      mode: 'fix',
      opId: op.opId,
      bookId: 'p1',
      values: { walletId: 'card', amount: 6500 },
    })
    expect(TestBed.inject(WalletService).byId('card')).not.toBeNull()
  })
})
