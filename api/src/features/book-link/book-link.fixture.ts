import { books, categories, transactions, transfers, users, wallets } from '@/core/database/schema'
import { openMigratedDatabase } from '@/core/database/test-database'
import { makeTempDir, removeTempDir } from '@/shared/testing/temp-dir'
import { createBookLinkRepository } from './book-link.repository'
import { createBookLinkService } from './book-link.service'
import type { BookLinkView, DayRange } from './book-link.entity'

const uuid = (last: string) => `00000000-0000-7000-8000-${last.padStart(12, '0')}`

export const ID = {
  alice: uuid('a'),
  bob: uuid('b'),
  demo: uuid('d'),
  trip: uuid('10'),
  bobBook: uuid('11'),
  cash: uuid('20'),
  savings: uuid('21'),
  yen: uuid('22'),
  bobWallet: uuid('23'),
  pool: uuid('30'),
  food: uuid('31'),
  noodles: uuid('32'),
  nothing: uuid('ff'),
} as const

/** The whole of the cash wallet. */
export const VIEW: BookLinkView = {
  walletIds: [ID.cash],
  showTransactions: true,
  showNotes: true,
  showFrom: null,
  showTo: null,
}
export const ALL_DAYS: DayRange = { from: null, to: null }

/** Midday on 24 Dec 2026, UTC. */
export const NOW = Date.UTC(2026, 11, 24, 12)

/**
 * A migrated database with Alice's trip (a cash wallet opened with 1,000.00, savings, yen), Bob's
 * book and a demo user; `spend` / `earn` / `move` add money and the clock can be moved.
 */
export const setUpBookLinks = async () => {
  const dir = makeTempDir('book-link')
  const { client, db } = await openMigratedDatabase(dir)
  const clock = { now: NOW }
  await db.insert(users).values([
    { id: ID.alice, email: 'alice@example.com', displayName: 'Alice' },
    { id: ID.bob, email: 'bob@example.com', displayName: 'Bob' },
    { id: ID.demo, email: 'demo@example.com', displayName: 'Demo', isDemo: true },
  ])
  const at = { createdAt: 1, updatedAt: 1, changeSeq: 1, updatedBy: ID.alice }
  const book = { icon: 'lucidePlane', color: '#0369a1', sortOrder: 0, ...at }
  await db.insert(books).values([
    { ...book, id: ID.trip, userId: ID.alice, name: 'ทริปกองกลาง' },
    { ...book, id: ID.bobBook, userId: ID.bob, name: 'Bob' },
  ])
  const wallet = {
    ...at,
    userId: ID.alice,
    bookId: ID.trip,
    currencyCode: 'THB',
    initialBalance: 0,
    icon: 'i',
    color: 'c',
    excludeFromTotal: false,
    isArchived: false,
    sortOrder: 0,
  }
  await db.insert(wallets).values([
    { ...wallet, id: ID.cash, name: 'เงินสด', initialBalance: 100_000 },
    { ...wallet, id: ID.savings, name: 'ออม', sortOrder: 1 },
    {
      ...wallet,
      id: ID.yen,
      name: 'เยน',
      currencyCode: 'JPY',
      initialBalance: 5_000,
      sortOrder: 2,
    },
    { ...wallet, id: ID.bobWallet, userId: ID.bob, bookId: ID.bobBook, name: 'b' },
  ])
  const category = {
    ...at,
    userId: ID.alice,
    bookId: ID.trip,
    icon: 'i',
    color: '#c2410c',
    isHidden: false,
    sortOrder: 0,
  }
  await db.insert(categories).values([
    { ...category, id: ID.pool, type: 'income', name: 'เงินกองกลาง' },
    { ...category, id: ID.food, type: 'expense', name: 'อาหาร' },
    { ...category, id: ID.noodles, type: 'expense', name: 'ก๋วยเตี๋ยว', parentId: ID.food },
  ])

  let made = 0
  const add = async (
    categoryId: string,
    occurredOn: string,
    amount: number,
    { walletId = ID.cash, note = '' } = {}
  ) => {
    made += 1
    const row = {
      id: uuid(`f${String(made).padStart(5, '0')}`),
      userId: ID.alice,
      bookId: ID.trip,
      walletId,
      categoryId,
      amount,
      occurredOn,
      note,
      excludeFromReport: false,
      createdAt: made,
      updatedAt: made,
      changeSeq: made,
      updatedBy: ID.alice,
    }
    await db.insert(transactions).values(row)
    return row.id
  }
  const move = async (occurredOn: string, amount: number, to: string = ID.savings) => {
    made += 1
    await db.insert(transfers).values({
      id: uuid(`e${String(made).padStart(5, '0')}`),
      userId: ID.alice,
      bookId: ID.trip,
      fromWalletId: ID.cash,
      toWalletId: to,
      amount,
      occurredOn,
      note: '',
      createdAt: made,
      updatedAt: made,
      changeSeq: made,
      updatedBy: ID.alice,
    })
  }

  const repo = createBookLinkRepository(db)
  const service = createBookLinkService({ bookLinkRepo: repo, now: () => clock.now })
  /** Opens a link just made with `view`, and says what matters of it. */
  const look = async (view: Partial<BookLinkView>, range: DayRange = ALL_DAYS, whole = false) => {
    const { token } = await service.create(ID.alice, ID.trip, { ...VIEW, ...view }, 7)
    const opened = await service.open(token, range, whole)
    const [first] = opened.currencies
    return {
      opening: first.opening,
      left: first.opening + first.income - first.expense,
      days: opened.transactions?.rows.map((row) => row.occurredOn),
      span: opened.span,
      range: opened.range,
    }
  }
  const close = () => {
    client.close()
    removeTempDir(dir)
  }
  return {
    db,
    repo,
    service,
    clock,
    look,
    move,
    spend: async (day: string, amount: number, more?: { walletId?: string; note?: string }) =>
      add(ID.food, day, amount, more),
    earn: async (day: string, amount: number) => add(ID.pool, day, amount),
    add,
    close,
  }
}
