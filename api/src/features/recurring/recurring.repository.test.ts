import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '@/core/database'
import { users } from '@/core/database/schema/auth'
import { books } from '@/core/database/schema/book'
import { categories } from '@/core/database/schema/category'
import { currencies } from '@/core/database/schema/currency'
import { debts } from '@/core/database/schema/debt'
import { tags } from '@/core/database/schema/tag'
import { wallets } from '@/core/database/schema/wallet'
import { openMigratedDatabase } from '@/core/database/test-database'
import type { SyncPushHandler, SyncRowWrite } from '@/core/sync'
import { makeTempDir, removeTempDir } from '@/shared/testing/temp-dir'
import { RECURRING_LIMITS, RECURRING_MESSAGE } from './recurring.const'
import { recurringSyncHandler } from './recurring.repository'

let dir: string
let close: () => void
let db: Database
const push = recurringSyncHandler.push as SyncPushHandler

const rule = (id: string, changeSeq: number, extra: Partial<SyncRowWrite> = {}) => ({
  id,
  bookId: 'pa',
  kind: 'transaction',
  walletId: 'bank',
  categoryId: 'rent',
  toWalletId: null,
  debtId: null,
  amount: 850000,
  note: '',
  excludeFromReport: false,
  tagIds: [] as string[],
  startOn: '2026-10-01',
  frequency: 'month',
  interval: 1,
  endOn: null,
  endCount: null,
  confirm: false,
  nextOn: '2026-12-01',
  isPaused: false,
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
  dir = makeTempDir('recurring')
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
      wallet('bank', 'alice', 'pa'),
      wallet('save', 'alice', 'pa'),
      wallet('usd', 'alice', 'pa', { currencyCode: 'USD' }),
      wallet('old', 'alice', 'pa', { isArchived: true }),
      wallet('dead', 'alice', 'pa', { deletedAt: 900 }),
      wallet('other', 'alice', 'pa2'),
      wallet('bobs', 'bob', 'pb'),
    ])
  await created.db
    .insert(categories)
    .values([
      category('rent', 'alice', 'pa'),
      category('home', 'alice', 'pa'),
      category('merged', 'alice', 'pa', { deletedAt: 800, mergedIntoId: 'home' }),
      category('gonecat', 'alice', 'pa', { deletedAt: 800 }),
      category('elsewhere', 'alice', 'pa2'),
    ])
  db = created.db
  close = () => created.client.close()
})

afterEach(() => {
  close()
  removeTempDir(dir)
})

describe('recurringSyncHandler', () => {
  it('writes a rule and replaces it on the next write, without userId', async () => {
    expect(await push.write(db, 'alice', rule('r1', 15, { note: 'ห้อง' }))).toEqual(
      rule('r1', 15, { note: 'ห้อง' })
    )
    await push.write(db, 'alice', rule('r1', 16, { nextOn: null, endCount: 2 }))
    expect(await push.find(db, 'r1')).toEqual({
      ownerId: 'alice',
      row: rule('r1', 16, { nextOn: null, endCount: 2 }),
    })
    expect(await push.find(db, 'nope')).toBeNull()
  })

  it("pulls only the user's rules after the cursor, tombstones included", async () => {
    await push.write(db, 'alice', rule('r1', 15))
    await push.write(
      db,
      'bob',
      rule('r2', 16, {
        bookId: 'pb',
        walletId: 'bobs',
        categoryId: null,
        kind: 'transfer',
        toWalletId: 'bobs',
      })
    )
    await push.write(db, 'alice', rule('r3', 17, { deletedAt: 1000 }))
    expect((await recurringSyncHandler.pull(db, 'alice', 15, 10)).map((row) => row.id)).toEqual([
      'r3',
    ])
    expect((await recurringSyncHandler.pull(db, 'bob', 0, 10)).map((row) => row.id)).toEqual(['r2'])
  })

  it("needs the user's live book, which never changes", async () => {
    for (const bookId of ['pb', 'gone', 'nope']) {
      expect(await push.check(db, 'alice', rule('r9', 0, { bookId }))).toBe(
        RECURRING_MESSAGE.BOOK_GONE
      )
    }
    await push.write(db, 'alice', rule('r1', 15))
    expect(
      await push.check(
        db,
        'alice',
        rule('r1', 0, { bookId: 'pa2', walletId: 'other', categoryId: 'elsewhere' })
      )
    ).toBe(RECURRING_MESSAGE.BOOK_FIXED)
  })

  it('needs live wallets and category of the book; archived ones are fine (rule 12)', async () => {
    const check = async (extra: Partial<SyncRowWrite>) =>
      push.check(db, 'alice', rule('r9', 0, extra))
    expect(await check({})).toBeNull()
    expect(await check({ walletId: 'old' })).toBeNull()
    for (const walletId of ['dead', 'bobs', 'nope']) {
      expect(await check({ walletId })).toBe(RECURRING_MESSAGE.WALLET_GONE)
    }
    expect(await check({ walletId: 'other' })).toBe(RECURRING_MESSAGE.OTHER_BOOK)
    expect(await check({ categoryId: 'gonecat' })).toBe(RECURRING_MESSAGE.CATEGORY_GONE)
    expect(await check({ categoryId: 'elsewhere' })).toBe(RECURRING_MESSAGE.OTHER_BOOK)
  })

  it('checks a transfer rule’s second wallet: live, same book and currency', async () => {
    const check = async (toWalletId: string) =>
      push.check(db, 'alice', rule('r9', 0, { kind: 'transfer', categoryId: null, toWalletId }))
    expect(await check('save')).toBeNull()
    expect(await check('dead')).toBe(RECURRING_MESSAGE.TO_WALLET_GONE)
    expect(await check('other')).toBe(RECURRING_MESSAGE.OTHER_BOOK)
    expect(await check('usd')).toBe(RECURRING_MESSAGE.OTHER_CURRENCY)
  })

  it('holds at most 100 live rules per book; a stored one and a tombstone pass', async () => {
    for (let i = 0; i < RECURRING_LIMITS.PER_BOOK; i++) {
      await push.write(db, 'alice', rule(`f${i}`, 20 + i))
    }
    expect(await push.check(db, 'alice', rule('r9', 0))).toBe(RECURRING_MESSAGE.LIMIT)
    expect(await push.check(db, 'alice', rule('f0', 0, { amount: 1 }))).toBeNull()
    expect(await push.check(db, 'alice', rule('r9', 0, { deletedAt: 5 }))).toBeNull()
  })

  it('follows a merged category, and never moves nextOn back for the same schedule (rules 9, 13)', async () => {
    const resolve = async (row: SyncRowWrite) => (await push.resolve?.(db, 'alice', row)) ?? row
    expect((await resolve(rule('r1', 0, { categoryId: 'merged' }))).categoryId).toBe('home')
    await push.write(db, 'alice', rule('r1', 15, { nextOn: '2027-01-01' }))
    expect((await resolve(rule('r1', 0, { nextOn: '2026-12-01' }))).nextOn).toBe('2027-01-01')
    expect((await resolve(rule('r1', 0, { nextOn: '2027-02-01' }))).nextOn).toBe('2027-02-01')
    // A new schedule may start earlier.
    expect((await resolve(rule('r1', 0, { frequency: 'week', nextOn: '2026-11-12' }))).nextOn).toBe(
      '2026-11-12'
    )
    // Ended (null) is the furthest.
    await push.write(db, 'alice', rule('r2', 16, { nextOn: null }))
    expect((await resolve(rule('r2', 0, { nextOn: '2026-12-01' }))).nextOn).toBeNull()
  })

  it('keeps live tags of its book and drops the rest (tag rules 5, 6)', async () => {
    await db.insert(tags).values(
      ['work', 'gone'].map((id) => ({
        id,
        userId: 'alice',
        bookId: 'pa',
        name: id,
        color: '#2563eb',
        createdAt: 1,
        updatedAt: 1,
        deletedAt: id === 'gone' ? 5 : null,
        changeSeq: 96,
        updatedBy: 'alice',
      }))
    )
    const tagged = rule('r1', 0, { tagIds: ['gone', 'work', 'nope'] })
    const resolved = (await push.resolve?.(db, 'alice', tagged)) ?? tagged
    expect(resolved.tagIds).toEqual(['work'])
    const written = await push.write(db, 'alice', {
      ...tagged,
      changeSeq: 20,
      tagIds: resolved.tagIds,
    })
    expect(written.tagIds).toEqual(['work'])
  })

  it('calls versions that differ only in nextOn and the sync columns the same change', () => {
    const same = (a: SyncRowWrite, b: SyncRowWrite) => push.sameChange?.(a, b)
    expect(same(rule('r1', 1), rule('r1', 9, { nextOn: '2027-01-01', updatedAt: 5 }))).toBe(true)
    expect(same(rule('r1', 1), rule('r1', 1, { amount: 1 }))).toBe(false)
    expect(same(rule('r1', 1), rule('r1', 1, { isPaused: true }))).toBe(false)
    expect(same(rule('r1', 1), rule('r1', 1, { tagIds: ['work'] }))).toBe(false)
    expect(same(rule('r1', 1, { tagIds: ['a'] }), rule('r1', 9, { tagIds: ['a'] }))).toBe(true)
  })

  it('purges old tombstones, and goes with a purged wallet or category', async () => {
    await push.write(db, 'alice', rule('r1', 15, { deletedAt: 100 }))
    await push.write(db, 'alice', rule('r2', 16, { deletedAt: 900 }))
    expect(await push.purge(db, 500)).toEqual({ removed: 1, maxSeq: 15 })
    await push.write(db, 'alice', rule('r3', 17, { walletId: 'old' }))
    await db.delete(wallets).where(eq(wallets.id, 'old'))
    expect(await push.find(db, 'r3')).toBeNull()
    await push.write(db, 'alice', rule('r4', 18, { categoryId: 'home' }))
    await db.delete(categories).where(eq(categories.id, 'home'))
    expect(await push.find(db, 'r4')).toBeNull()
  })

  it('checks a debt rule’s or an instalment rule’s debt: live, the book, the currency', async () => {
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
    const repay = async (debtId: string, extra: Partial<SyncRowWrite> = {}) =>
      push.check(db, 'alice', rule('r9', 0, { kind: 'debt', categoryId: null, debtId, ...extra }))
    expect(await repay('mom')).toBeNull()
    expect(await repay('gone')).toBe(RECURRING_MESSAGE.DEBT_GONE)
    expect(await repay('far')).toBe(RECURRING_MESSAGE.DEBT_OTHER_BOOK)
    expect(await repay('mom', { walletId: 'usd' })).toBe(RECURRING_MESSAGE.DEBT_OTHER_CURRENCY)
    expect(await push.check(db, 'alice', rule('r9', 0, { debtId: 'mom' }))).toBeNull()
    expect(
      (
        await push.write(
          db,
          'alice',
          rule('r9', 5, { kind: 'debt', categoryId: null, debtId: 'mom' })
        )
      ).debtId
    ).toBe('mom')
  })
})
