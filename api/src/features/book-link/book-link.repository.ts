import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lt, lte, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import type { Database } from '@/core/database'
import { countOpenLinks } from '@/core/database/link-count'
import { otherMoney } from '@/core/database/other-money'
import {
  bookLinks,
  books,
  categories,
  currencies,
  debtEntries,
  transactions,
  transfers,
  users,
  wallets,
} from '@/core/database/schema'
import type {
  BookLink,
  BookLinkView,
  CategoryTotal,
  DayRange,
  DaySpan,
  LinkTransaction,
  LinkWallet,
  NewBookLink,
  OpenableLink,
} from './book-link.entity'

/** The category itself, or its parent. */
const topCategories = alias(categories, 'top')

/** Live transactions of the wallets, on the days of `range`. */
const shownRows = (walletIds: string[], { from, to }: DayRange) =>
  and(
    inArray(transactions.walletId, walletIds),
    isNull(transactions.deletedAt),
    from === null ? undefined : gte(transactions.occurredOn, from),
    to === null ? undefined : lte(transactions.occurredOn, to)
  )

export const createBookLinkRepository = (db: Database) => ({
  isDemo: async (userId: string): Promise<boolean> => {
    const rows = await db.select({ isDemo: users.isDemo }).from(users).where(eq(users.id, userId))
    return rows.at(0)?.isDemo === true
  },

  ownsBook: async (userId: string, bookId: string): Promise<boolean> =>
    (await db.$count(
      books,
      and(eq(books.id, bookId), eq(books.userId, userId), isNull(books.deletedAt))
    )) > 0,

  create: async (link: NewBookLink): Promise<string> => {
    const [row] = await db.insert(bookLinks).values(link).returning({ id: bookLinks.id })
    return row.id
  },

  /** Report links too: one limit covers both kinds. */
  countLive: async (userId: string, now: number): Promise<number> =>
    countOpenLinks(db, userId, now),

  /** Newest first, of live books only. */
  listLive: async (userId: string, now: number): Promise<BookLink[]> =>
    db
      .select({
        id: bookLinks.id,
        bookId: bookLinks.bookId,
        bookName: books.name,
        walletIds: bookLinks.walletIds,
        showTransactions: bookLinks.showTransactions,
        showNotes: bookLinks.showNotes,
        showFrom: bookLinks.showFrom,
        showTo: bookLinks.showTo,
        createdAt: bookLinks.createdAt,
        expiresAt: bookLinks.expiresAt,
      })
      .from(bookLinks)
      .innerJoin(books, eq(books.id, bookLinks.bookId))
      .where(
        and(eq(bookLinks.userId, userId), gt(bookLinks.expiresAt, now), isNull(books.deletedAt))
      )
      .orderBy(desc(bookLinks.createdAt)),

  /** The user's own link that still opens; `null` when there is none by that id. */
  update: async (
    userId: string,
    id: string,
    change: BookLinkView | { expiresAt: number },
    now: number
  ): Promise<string | null> => {
    const rows = await db
      .update(bookLinks)
      .set(change)
      .where(and(eq(bookLinks.id, id), eq(bookLinks.userId, userId), gt(bookLinks.expiresAt, now)))
      .returning({ id: bookLinks.id })
    return rows.at(0)?.id ?? null
  },

  /** The user's own link; `false` when there is none by that id. */
  remove: async (userId: string, id: string): Promise<boolean> => {
    const rows = await db
      .delete(bookLinks)
      .where(and(eq(bookLinks.id, id), eq(bookLinks.userId, userId)))
      .returning({ id: bookLinks.id })
    return rows.length > 0
  },

  removeExpired: async (userId: string, now: number) => {
    await db
      .delete(bookLinks)
      .where(and(eq(bookLinks.userId, userId), lte(bookLinks.expiresAt, now)))
  },

  findLive: async (tokenHash: string, now: number): Promise<OpenableLink | null> => {
    const rows = await db
      .select({
        bookId: bookLinks.bookId,
        book: { name: books.name, icon: books.icon, color: books.color },
        walletIds: bookLinks.walletIds,
        showTransactions: bookLinks.showTransactions,
        showNotes: bookLinks.showNotes,
        showFrom: bookLinks.showFrom,
        showTo: bookLinks.showTo,
        expiresAt: bookLinks.expiresAt,
      })
      .from(bookLinks)
      .innerJoin(books, eq(books.id, bookLinks.bookId))
      .where(
        and(
          eq(bookLinks.tokenHash, tokenHash),
          gt(bookLinks.expiresAt, now),
          isNull(books.deletedAt)
        )
      )
    return rows.at(0) ?? null
  },

  /** The book's live, open wallets among `ids`, in the owner's order. */
  openWallets: async (bookId: string, ids: string[]): Promise<LinkWallet[]> =>
    db
      .select({
        id: wallets.id,
        currencyCode: wallets.currencyCode,
        minorUnit: currencies.minorUnit,
        initialBalance: wallets.initialBalance,
      })
      .from(wallets)
      .innerJoin(currencies, eq(currencies.code, wallets.currencyCode))
      .where(
        and(
          eq(wallets.bookId, bookId),
          inArray(wallets.id, ids),
          isNull(wallets.deletedAt),
          eq(wallets.isArchived, false)
        )
      )
      .orderBy(asc(wallets.sortOrder), asc(wallets.createdAt)),

  /** Transfers and debt entries up to `until`, per wallet. */
  otherMoney: async (walletIds: string[], until: string | null): Promise<Map<string, number>> =>
    otherMoney(db, walletIds, until),

  /** Income − expense before `day`, per wallet. */
  netBefore: async (walletIds: string[], day: string): Promise<Map<string, number>> => {
    const rows = await db
      .select({
        id: transactions.walletId,
        net: sql<number>`sum(CASE WHEN ${categories.type} = 'income' THEN ${transactions.amount} ELSE -${transactions.amount} END)`.mapWith(
          Number
        ),
      })
      .from(transactions)
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .where(
        and(
          inArray(transactions.walletId, walletIds),
          isNull(transactions.deletedAt),
          lt(transactions.occurredOn, day)
        )
      )
      .groupBy(transactions.walletId)
    return new Map(rows.map((row) => [row.id, row.net]))
  },

  /** The first and the last day with transactions within `range`; null when there are none. */
  daySpan: async (walletIds: string[], range: DayRange): Promise<DaySpan | null> => {
    const day = transactions.occurredOn
    const [row] = await db
      .select({
        first: sql<string | null>`min(${day})`,
        last: sql<string | null>`max(${day})`,
      })
      .from(transactions)
      .where(shownRows(walletIds, range))
    const { first, last } = row
    return first !== null && last !== null ? { first, last } : null
  },

  /** `excludeFromReport` rows count: what is left must add up. Largest first. */
  categoryTotals: async (walletIds: string[], range: DayRange): Promise<CategoryTotal[]> => {
    const amount = sql<number>`sum(${transactions.amount})`.mapWith(Number)
    return db
      .select({
        name: topCategories.name,
        icon: topCategories.icon,
        color: topCategories.color,
        type: topCategories.type,
        currencyCode: wallets.currencyCode,
        amount,
      })
      .from(transactions)
      .innerJoin(wallets, eq(wallets.id, transactions.walletId))
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .innerJoin(
        topCategories,
        eq(topCategories.id, sql`coalesce(${categories.parentId}, ${categories.id})`)
      )
      .where(shownRows(walletIds, range))
      .groupBy(topCategories.id, wallets.currencyCode)
      .orderBy(desc(amount))
  },

  countTransactions: async (walletIds: string[], range: DayRange): Promise<number> => {
    const [row] = await db
      .select({ count: count() })
      .from(transactions)
      .where(shownRows(walletIds, range))
    return row.count
  },

  /** Newest day first. */
  newestTransactions: async (
    walletIds: string[],
    range: DayRange,
    limit: number
  ): Promise<LinkTransaction[]> =>
    db
      .select({
        name: categories.name,
        icon: categories.icon,
        color: categories.color,
        type: categories.type,
        currencyCode: wallets.currencyCode,
        occurredOn: transactions.occurredOn,
        amount: transactions.amount,
        note: transactions.note,
      })
      .from(transactions)
      .innerJoin(wallets, eq(wallets.id, transactions.walletId))
      .innerJoin(categories, eq(categories.id, transactions.categoryId))
      .where(shownRows(walletIds, range))
      .orderBy(desc(transactions.occurredOn), desc(transactions.createdAt), desc(transactions.id))
      .limit(limit),

  /** When any money of these wallets last changed, deletes included. */
  lastChange: async (walletIds: string[]): Promise<number> => {
    const newest = (column: Parameters<typeof sql>[1]) =>
      sql<number | null>`max(${column})`.mapWith(Number)
    const found = await Promise.all([
      db
        .select({ at: newest(wallets.updatedAt) })
        .from(wallets)
        .where(inArray(wallets.id, walletIds)),
      db
        .select({ at: newest(transactions.updatedAt) })
        .from(transactions)
        .where(inArray(transactions.walletId, walletIds)),
      db
        .select({ at: newest(transfers.updatedAt) })
        .from(transfers)
        .where(
          sql`${inArray(transfers.fromWalletId, walletIds)} OR ${inArray(transfers.toWalletId, walletIds)}`
        ),
      db
        .select({ at: newest(debtEntries.updatedAt) })
        .from(debtEntries)
        .where(inArray(debtEntries.walletId, walletIds)),
    ])
    return Math.max(...found.map((rows) => rows.at(0)?.at ?? 0))
  },
})

export type BookLinkRepository = ReturnType<typeof createBookLinkRepository>
