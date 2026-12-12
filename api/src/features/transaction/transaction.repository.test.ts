import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '@/core/database'
import { users } from '@/core/database/schema/auth'
import { books } from '@/core/database/schema/book'
import { categories } from '@/core/database/schema/category'
import { currencies } from '@/core/database/schema/currency'
import { debts } from '@/core/database/schema/debt'
import { events } from '@/core/database/schema/event'
import { tags } from '@/core/database/schema/tag'
import { wallets } from '@/core/database/schema/wallet'
import { openMigratedDatabase } from '@/core/database/test-database'
import type { SyncPushHandler, SyncRowWrite } from '@/core/sync'
import { makeTempDir, removeTempDir } from '@/shared/testing/temp-dir'
import { TRANSACTION_MESSAGE } from './transaction.const'
import { transactionSyncHandler } from './transaction.repository'

let dir: string
let close: () => void
let db: Database

const push = transactionSyncHandler.push as SyncPushHandler

const transaction = (id: string, changeSeq: number, extra: Partial<SyncRowWrite> = {}) => ({
  id,
  bookId: 'pa',
  walletId: 'cash',
  categoryId: 'food',
  amount: 6500,
  occurredOn: '2026-11-02',
  note: '',
  excludeFromReport: false,
  recurringId: null,
  debtId: null,
  eventId: null,
  tagIds: [] as string[],
  addedBy: null,
  createdAt: 1000,
  updatedAt: 1000,
  deletedAt: null,
  changeSeq,
  updatedBy: 'alice',
  ...extra,
})

const sync = (userId: string, deletedAt: number | null = null) => ({
  createdAt: 1,
  updatedAt: 1,
  deletedAt,
  changeSeq: 1,
  updatedBy: userId,
})

const book = (id: string, userId: string, deletedAt: number | null = null) => ({
  id,
  userId,
  name: id,
  icon: 'lucideHouse',
  color: '#15803d',
  sortOrder: 0,
  ...sync(userId, deletedAt),
})

const wallet = (
  id: string,
  userId: string,
  bookId: string,
  extra: Partial<typeof wallets.$inferInsert> = {}
) => ({
  id,
  userId,
  bookId,
  name: id,
  currencyCode: 'THB',
  initialBalance: 0,
  icon: 'lucideWallet',
  color: '#15803d',
  excludeFromTotal: false,
  isArchived: false,
  sortOrder: 0,
  ...sync(userId),
  ...extra,
})

const category = (
  id: string,
  userId: string,
  bookId: string,
  extra: Partial<typeof categories.$inferInsert> = {}
) => ({
  id,
  userId,
  bookId,
  type: 'expense' as const,
  parentId: null,
  name: id,
  icon: 'lucideShapes',
  color: '#475569',
  isHidden: false,
  sortOrder: 0,
  ...sync(userId),
  ...extra,
})

beforeEach(async () => {
  dir = makeTempDir('transaction')
  const created = await openMigratedDatabase(dir)
  await created.db.update(currencies).set({ isActive: true }).where(eq(currencies.code, 'USD'))
  await created.db.insert(users).values([
    { id: 'alice', email: 'a@example.com', displayName: 'a' },
    { id: 'bob', email: 'b@example.com', displayName: 'b' },
  ])
  await created.db
    .insert(books)
    .values([
      book('pa', 'alice'),
      book('pa2', 'alice'),
      book('gone', 'alice', 500),
      book('pb', 'bob'),
    ])
  await created.db
    .insert(wallets)
    .values([
      wallet('cash', 'alice', 'pa'),
      wallet('card', 'alice', 'pa'),
      wallet('usd', 'alice', 'pa', { currencyCode: 'USD' }),
      wallet('old', 'alice', 'pa', { isArchived: true }),
      wallet('dead', 'alice', 'pa', { deletedAt: 900 }),
      wallet('other', 'alice', 'pa2'),
      wallet('bobs', 'bob', 'pb'),
    ])
  await created.db
    .insert(categories)
    .values([
      category('food', 'alice', 'pa'),
      category('salary', 'alice', 'pa', { type: 'income' }),
      category('oldcat', 'alice', 'pa', { isHidden: true }),
      category('deadcat', 'alice', 'pa', { deletedAt: 900 }),
      category('othercat', 'alice', 'pa2'),
      category('bobcat', 'bob', 'pb'),
    ])
  db = created.db
  close = () => created.client.close()
})

afterEach(() => {
  close()
  removeTempDir(dir)
})

describe('transactionSyncHandler', () => {
  it('writes a transaction and replaces it on the next write, without userId', async () => {
    expect(await push.write(db, 'alice', transaction('t1', 15, { note: 'ข้าว' }))).toEqual(
      transaction('t1', 15, { note: 'ข้าว' })
    )
    await push.write(db, 'alice', transaction('t1', 16, { amount: 99, excludeFromReport: true }))
    expect(await push.find(db, 't1')).toEqual({
      ownerId: 'alice',
      row: transaction('t1', 16, { amount: 99, excludeFromReport: true }),
    })
    expect(await push.find(db, 'nope')).toBeNull()
  })

  it("pulls only the user's transactions after the cursor, tombstones included", async () => {
    await push.write(db, 'alice', transaction('t1', 15))
    await push.write(
      db,
      'bob',
      transaction('t2', 16, { bookId: 'pb', walletId: 'bobs', categoryId: 'bobcat' })
    )
    await push.write(db, 'alice', transaction('t3', 17, { deletedAt: 1000 }))
    expect((await transactionSyncHandler.pull(db, 'alice', 15, 10)).map((row) => row.id)).toEqual([
      't3',
    ])
    expect(await transactionSyncHandler.pull(db, 'alice', 0, 1)).toHaveLength(1)
    expect((await transactionSyncHandler.pull(db, 'bob', 0, 10)).map((row) => row.id)).toEqual([
      't2',
    ])
  })

  it("refuses a book that isn't the user's live one, and a move to another book", async () => {
    for (const bookId of ['pb', 'gone', 'nope']) {
      expect(await push.check(db, 'alice', transaction('t9', 0, { bookId }))).toBe(
        TRANSACTION_MESSAGE.BOOK_GONE
      )
    }
    await push.write(db, 'alice', transaction('t1', 15))
    expect(
      await push.check(
        db,
        'alice',
        transaction('t1', 0, { bookId: 'pa2', walletId: 'other', categoryId: 'othercat' })
      )
    ).toBe(TRANSACTION_MESSAGE.BOOK_FIXED)
  })

  it("needs the user's live wallet and category of the same book; archived ones are fine", async () => {
    const check = async (extra: Partial<SyncRowWrite>) =>
      push.check(db, 'alice', transaction('t9', 0, extra))
    expect(await check({})).toBeNull()
    expect(await check({ walletId: 'old', categoryId: 'oldcat' })).toBeNull()
    expect(await check({ categoryId: 'salary' })).toBeNull()
    for (const walletId of ['dead', 'bobs', 'nope']) {
      expect(await check({ walletId })).toBe(TRANSACTION_MESSAGE.WALLET_GONE)
    }
    for (const categoryId of ['deadcat', 'bobcat', 'nope']) {
      expect(await check({ categoryId })).toBe(TRANSACTION_MESSAGE.CATEGORY_GONE)
    }
    expect(await check({ walletId: 'other' })).toBe(TRANSACTION_MESSAGE.OTHER_BOOK)
    expect(await check({ categoryId: 'othercat' })).toBe(TRANSACTION_MESSAGE.OTHER_BOOK)
  })

  it('refuses a move to a wallet with another currency, not to one with the same', async () => {
    await push.write(db, 'alice', transaction('t1', 15))
    expect(await push.check(db, 'alice', transaction('t1', 0, { walletId: 'card' }))).toBeNull()
    expect(await push.check(db, 'alice', transaction('t1', 0, { walletId: 'usd' }))).toBe(
      TRANSACTION_MESSAGE.CURRENCY_FIXED
    )
    // A new transaction may go to any wallet.
    expect(await push.check(db, 'alice', transaction('t2', 0, { walletId: 'usd' }))).toBeNull()
  })

  it('runs no check on a tombstone', async () => {
    expect(
      await push.check(db, 'alice', transaction('t9', 0, { walletId: 'bobs', deletedAt: 5 }))
    ).toBeNull()
  })

  it('purges old tombstones, and goes with a purged wallet, category or book', async () => {
    await push.write(db, 'alice', transaction('t1', 15, { deletedAt: 100 }))
    await push.write(db, 'alice', transaction('t2', 16, { deletedAt: 900 }))
    expect(await push.purge(db, 500)).toEqual({ removed: 1, maxSeq: 15 })
    expect(await push.find(db, 't2')).not.toBeNull()
    await push.write(db, 'alice', transaction('t3', 17, { walletId: 'card' }))
    await push.write(db, 'alice', transaction('t4', 18, { categoryId: 'salary' }))
    await db.delete(wallets).where(eq(wallets.id, 'card'))
    await db.delete(categories).where(eq(categories.id, 'salary'))
    expect(await push.find(db, 't3')).toBeNull()
    expect(await push.find(db, 't4')).toBeNull()
    await db.delete(books)
    expect(await push.find(db, 't2')).toBeNull()
  })

  it('moves a live row on a merged category to its target before the checks (rule 15)', async () => {
    await db
      .insert(categories)
      .values([
        category('coffee', 'alice', 'pa', { deletedAt: 900, mergedIntoId: 'food' }),
        category('tea', 'alice', 'pa', { deletedAt: 900, mergedIntoId: 'deadcat' }),
      ])
    const late = { ...transaction('t9', 0, { categoryId: 'coffee' }), changeSeq: undefined }
    expect(await push.resolve?.(db, 'alice', late)).toEqual({ ...late, categoryId: 'food' })
    // A plain tombstone, a dead end or a tombstone row stays as pushed (and the check decides).
    for (const categoryId of ['deadcat', 'tea', 'food']) {
      const row = transaction('t9', 0, { categoryId })
      expect(await push.resolve?.(db, 'alice', row)).toBe(row)
    }
    const deleted = transaction('t9', 0, { categoryId: 'coffee', deletedAt: 5 })
    expect(await push.resolve?.(db, 'alice', deleted)).toBe(deleted)
  })

  it('stores the recurring rule of an occurrence, and keeps the stored one on a second create (recurring rule 9)', async () => {
    const row = { id: 'x', createdAt: 1, updatedAt: 1, deletedAt: null }
    expect(push.keepsStored?.({ ...row, recurringId: 'r1' })).toBe(true)
    expect(push.keepsStored?.({ ...row, recurringId: null })).toBe(false)
  })

  it('links a debt of its book and currency; a link to a gone debt is cleared (debt rule 8)', async () => {
    const debtRow = (id: string, bookId: string, extra: object = {}) => ({
      id,
      userId: 'alice',
      bookId,
      direction: 'borrowed',
      person: id,
      note: '',
      currencyCode: 'THB',
      countAs: 'spent',
      categoryId: null,
      dueOn: null,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null as number | null,
      changeSeq: 90,
      updatedBy: 'alice',
      ...extra,
    })
    await db
      .insert(debts)
      .values([
        debtRow('mom', 'pa'),
        debtRow('far', 'pa2'),
        debtRow('gone', 'pa', { deletedAt: 5 }),
      ])
    const linked = (debtId: string, extra: Partial<SyncRowWrite> = {}) =>
      transaction('t9', 0, { debtId, ...extra })
    expect(await push.check(db, 'alice', linked('mom'))).toBeNull()
    expect(await push.check(db, 'alice', linked('far'))).toBe(TRANSACTION_MESSAGE.DEBT_OTHER_BOOK)
    expect(await push.check(db, 'alice', linked('mom', { walletId: 'usd' }))).toBe(
      TRANSACTION_MESSAGE.DEBT_OTHER_CURRENCY
    )
    expect(await push.resolve?.(db, 'alice', linked('gone'))).toMatchObject({ debtId: null })
    expect(await push.resolve?.(db, 'alice', linked('nope'))).toMatchObject({ debtId: null })
    expect(await push.resolve?.(db, 'alice', linked('mom'))).toMatchObject({ debtId: 'mom' })
    expect((await push.write(db, 'alice', linked('mom'))).debtId).toBe('mom')
  })

  it('tags an event of its book; a link to a gone event is cleared (event rule 3)', async () => {
    const eventRow = (id: string, bookId: string, extra: object = {}) => ({
      id,
      userId: bookId === 'pb' ? 'bob' : 'alice',
      bookId,
      name: id,
      icon: 'lucidePlane',
      color: '#0e7490',
      startOn: '2026-11-07',
      endOn: null,
      isClosed: false,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null as number | null,
      changeSeq: 95,
      updatedBy: 'alice',
      ...extra,
    })
    await db
      .insert(events)
      .values([
        eventRow('cm', 'pa'),
        eventRow('done', 'pa', { isClosed: true }),
        eventRow('far', 'pa2'),
        eventRow('gone', 'pa', { deletedAt: 5 }),
        eventRow('bobs', 'pb'),
      ])
    const tagged = (eventId: string) => transaction('t9', 0, { eventId })
    expect(await push.check(db, 'alice', tagged('cm'))).toBeNull()
    expect(await push.check(db, 'alice', tagged('done'))).toBeNull()
    expect(await push.check(db, 'alice', tagged('far'))).toBe(TRANSACTION_MESSAGE.EVENT_OTHER_BOOK)
    for (const id of ['gone', 'nope', 'bobs']) {
      expect(await push.resolve?.(db, 'alice', tagged(id))).toMatchObject({ eventId: null })
    }
    expect(await push.resolve?.(db, 'alice', tagged('cm'))).toMatchObject({ eventId: 'cm' })
    expect((await push.write(db, 'alice', tagged('cm'))).eventId).toBe('cm')
  })

  it('keeps live tags of its book in the order sent; gone or foreign ones are dropped (tag rule 5)', async () => {
    const tagRow = (id: string, bookId: string, deletedAt: number | null = null) => ({
      id,
      userId: bookId === 'pb' ? 'bob' : 'alice',
      bookId,
      name: id,
      color: '#2563eb',
      createdAt: 1,
      updatedAt: 1,
      deletedAt,
      changeSeq: 96,
      updatedBy: 'alice',
    })
    await db
      .insert(tags)
      .values([
        tagRow('work', 'pa'),
        tagRow('claim', 'pa'),
        tagRow('far', 'pa2'),
        tagRow('gone', 'pa', 5),
        tagRow('bobs', 'pb'),
      ])
    const tagged = transaction('t9', 0, { tagIds: ['claim', 'far', 'gone', 'bobs', 'work'] })
    expect(await push.check(db, 'alice', tagged)).toBeNull()
    const resolved = await push.resolve?.(db, 'alice', tagged)
    expect(resolved).toMatchObject({ tagIds: ['claim', 'work'] })
    const written = await push.write(db, 'alice', { ...tagged, tagIds: resolved?.tagIds })
    expect(written.tagIds).toEqual(['claim', 'work'])
  })
})

describe('transactionSyncHandler › shared (sharing rules 12, 15)', () => {
  const shared = push.shared
  const linked = transaction('t1', 5, {
    recurringId: 'r1',
    debtId: 'd1',
    eventId: 'e1',
    addedBy: 'bob',
  })

  it('names the wallet a row lives in', () => {
    expect(shared?.walletOf({ walletId: 'cash' })).toBe('cash')
    expect(shared?.walletOf({ id: 't1' })).toBeNull()
  })

  it("adds an editor's row without links, recording who added it", () => {
    const pushed = transaction('t2', 0, { eventId: 'e1', debtId: 'd1', addedBy: 'alice' })
    expect(shared?.forEditor(pushed, null, 'bob')).toMatchObject({
      recurringId: null,
      debtId: null,
      eventId: null,
      addedBy: 'bob',
    })
  })

  it("keeps the stored tags on an editor's edit, and gives an editor's add none (tag rule 8)", () => {
    const stored = transaction('t1', 5, { tagIds: ['work'] })
    const pushed = transaction('t1', 5, { tagIds: ['other'] })
    expect(shared?.forEditor(pushed, stored, 'bob')).toMatchObject({ tagIds: ['work'] })
    expect(shared?.forEditor(transaction('t2', 0, { tagIds: ['x'] }), null, 'bob')).toMatchObject({
      tagIds: [],
    })
  })

  it("keeps the stored links and adder on an editor's edit", () => {
    const pushed = transaction('t1', 5, { amount: 1, addedBy: 'carol' })
    expect(shared?.forEditor(pushed, linked, 'carol')).toMatchObject({
      amount: 1,
      recurringId: 'r1',
      debtId: 'd1',
      eventId: 'e1',
      addedBy: 'bob',
    })
  })

  it("keeps the stored adder on the owner's write, and none on the owner's add", () => {
    expect(shared?.forOwner(transaction('t1', 5, { addedBy: null }), linked)).toMatchObject({
      addedBy: 'bob',
    })
    expect(shared?.forOwner(transaction('t3', 0, { addedBy: 'bob' }), null)).toMatchObject({
      addedBy: null,
    })
  })

  it('stores addedBy', async () => {
    expect((await push.write(db, 'alice', transaction('t4', 9, { addedBy: 'bob' }))).addedBy).toBe(
      'bob'
    )
  })
})
