import { asc, eq } from 'drizzle-orm'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '@/core/database'
import { users } from '@/core/database/schema/auth'
import { books } from '@/core/database/schema/book'
import { categories } from '@/core/database/schema/category'
import { debts } from '@/core/database/schema/debt'
import { recurringRules } from '@/core/database/schema/recurring'
import { transactions } from '@/core/database/schema/transaction'
import { wallets } from '@/core/database/schema/wallet'
import { openMigratedDatabase } from '@/core/database/test-database'
import type { SyncPushHandler, SyncRowWrite } from '@/core/sync'
import { makeTempDir, removeTempDir } from '@/shared/testing/temp-dir'
import { CATEGORY_MESSAGE } from './category.const'
import { categorySyncHandler } from './category.repository'
import type { Client } from '@libsql/client'

let dir: string
let client: Client
let db: Database

const push = categorySyncHandler.push as SyncPushHandler

const category = (
  id: string,
  name: string,
  changeSeq: number,
  extra: Partial<SyncRowWrite> = {}
) => ({
  id,
  bookId: 'pa',
  type: 'expense',
  parentId: null,
  name,
  icon: 'lucideShapes',
  color: '#475569',
  isHidden: false,
  sortOrder: 0,
  mergedIntoId: null,
  createdAt: 1000,
  updatedAt: 1000,
  deletedAt: null,
  changeSeq,
  updatedBy: 'alice',
  ...extra,
})

const book = (id: string, userId: string, deletedAt: number | null = null) => ({
  id,
  userId,
  name: id,
  icon: 'lucideHouse',
  color: '#15803d',
  sortOrder: 0,
  createdAt: 1,
  updatedAt: 1,
  deletedAt,
  changeSeq: 1,
  updatedBy: userId,
})

beforeEach(async () => {
  dir = makeTempDir('category')
  const created = await openMigratedDatabase(dir)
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
  db = created.db
  client = created.client
})

afterEach(() => {
  client.close()
  removeTempDir(dir)
})

describe('0024_archive_cleanup', () => {
  // The migration's data steps (after the two column renames), run again on prepared rows.
  const statements = readFileSync(join('drizzle', '0024_archive_cleanup.sql'), 'utf8').split(
    '--> statement-breakpoint'
  )
  const cleanUp = async () => {
    for (const statement of statements.slice(2)) {
      await client.execute(statement)
    }
  }

  it('renames hidden siblings that share a name, open first, then the oldest', async () => {
    const long = 'ก'.repeat(40)
    await db.insert(categories).values(
      [
        category('food', 'Food', 1, { createdAt: 5 }),
        category('old1', 'food', 2, { isHidden: true, createdAt: 1 }),
        category('old2', 'FOOD', 3, { isHidden: true, createdAt: 2 }),
        category('sub', 'Food', 4, { parentId: 'food' }), // another parent: kept
        category('inc', 'Food', 5, { type: 'income' }), // another type: kept
        category('gone', 'Food', 6, { deletedAt: 9 }), // a tombstone: kept
        category('long1', long, 7, { isHidden: true, createdAt: 1 }),
        category('long2', long, 8, { isHidden: true, createdAt: 2 }),
      ].map((row) => ({ ...row, userId: 'alice' }) as typeof categories.$inferInsert)
    )
    const before = await client.execute('SELECT last_seq FROM sync_state WHERE id = 1')
    const last = Number(before.rows[0]?.['last_seq'])
    await cleanUp()
    const rows = await db.select().from(categories).orderBy(asc(categories.id))
    const names = Object.fromEntries(rows.map((row) => [row.id, row.name]))
    expect(names).toMatchObject({
      food: 'Food',
      old1: 'food (เดิม)',
      old2: 'FOOD (เดิม 2)',
      sub: 'Food',
      inc: 'Food',
      gone: 'Food',
      long1: long,
      long2: `${'ก'.repeat(33)} (เดิม)`,
    })
    const seqs = rows.filter((row) => row.changeSeq > last).map((row) => row.id)
    expect(seqs.sort()).toEqual(['long2', 'old1', 'old2'])
    const after = await client.execute('SELECT last_seq FROM sync_state WHERE id = 1')
    expect(Number(after.rows[0]?.['last_seq'])).toBe(last + 3)
  })

  it('shows the children hidden with their hidden parent, which hides them through it', async () => {
    await db.insert(categories).values(
      [
        category('home', 'Home', 1, { isHidden: true }),
        category('rent', 'Rent', 2, { parentId: 'home', isHidden: true }),
        category('water', 'Water', 3, { parentId: 'home' }),
        category('gone', 'Gone', 4, { parentId: 'home', isHidden: true, deletedAt: 9 }),
        category('food', 'Food', 5),
        category('tea', 'Tea', 6, { parentId: 'food', isHidden: true }), // own choice: kept
      ].map((row) => ({ ...row, userId: 'alice' }) as typeof categories.$inferInsert)
    )
    const before = await client.execute('SELECT last_seq FROM sync_state WHERE id = 1')
    const last = Number(before.rows[0]?.['last_seq'])
    await cleanUp()
    const rows = await db.select().from(categories).orderBy(asc(categories.id))
    const hidden = Object.fromEntries(rows.map((row) => [row.id, row.isHidden]))
    expect(hidden).toEqual({
      home: true,
      rent: false,
      water: false,
      gone: true,
      food: false,
      tea: true,
    })
    expect(rows.find((row) => row.id === 'rent')?.changeSeq).toBe(last + 1)
    const after = await client.execute('SELECT last_seq FROM sync_state WHERE id = 1')
    expect(Number(after.rows[0]?.['last_seq'])).toBe(last + 1)
  })
})

describe('categorySyncHandler', () => {
  it('writes a category and replaces it on the next write, without userId', async () => {
    expect(await push.write(db, 'alice', category('c1', 'Food', 15))).toEqual(
      category('c1', 'Food', 15)
    )
    await push.write(db, 'alice', category('c2', 'Coffee', 16, { parentId: 'c1' }))
    await push.write(db, 'alice', category('c2', 'Tea', 17, { parentId: 'c1', isHidden: true }))
    expect(await push.find(db, 'c2')).toEqual({
      ownerId: 'alice',
      row: category('c2', 'Tea', 17, { parentId: 'c1', isHidden: true }),
    })
    expect(await push.find(db, 'nope')).toBeNull()
  })

  it("pulls only the user's categories after the cursor, tombstones included", async () => {
    await push.write(db, 'alice', category('c1', 'A', 15))
    await push.write(db, 'bob', category('c2', 'B', 16, { bookId: 'pb', updatedBy: 'bob' }))
    await push.write(db, 'alice', category('c3', 'C', 17, { deletedAt: 1000 }))
    const rows = await categorySyncHandler.pull(db, 'alice', 15, 10)
    expect(rows.map((row) => row.id)).toEqual(['c3'])
    expect(await categorySyncHandler.pull(db, 'alice', 0, 1)).toHaveLength(1)
    expect((await categorySyncHandler.pull(db, 'bob', 0, 10)).map((row) => row.id)).toEqual(['c2'])
  })

  it("refuses a book that isn't the user's live one, and a move to another book", async () => {
    for (const bookId of ['pb', 'gone', 'nope']) {
      expect(await push.check(db, 'alice', category('c9', 'X', 0, { bookId }))).toBe(
        CATEGORY_MESSAGE.BOOK_GONE
      )
    }
    await push.write(db, 'alice', category('c1', 'Food', 15))
    expect(await push.check(db, 'alice', category('c1', 'Food', 0, { bookId: 'pa2' }))).toBe(
      CATEGORY_MESSAGE.BOOK_FIXED
    )
  })

  it('needs a live, top-level parent of the same book and type, hidden or not', async () => {
    await push.write(db, 'alice', category('food', 'Food', 15))
    await push.write(db, 'alice', category('coffee', 'Coffee', 16, { parentId: 'food' }))
    await push.write(db, 'alice', category('salary', 'Salary', 17, { type: 'income' }))
    await push.write(db, 'alice', category('other', 'Other', 18, { bookId: 'pa2' }))
    await push.write(db, 'alice', category('old', 'Old', 19, { isHidden: true }))
    await push.write(db, 'alice', category('dead', 'Dead', 20, { deletedAt: 900 }))
    await push.write(db, 'bob', category('bobs', 'Bob', 21, { bookId: 'pb' }))
    const under = async (parentId: string, extra: Partial<SyncRowWrite> = {}) =>
      push.check(db, 'alice', category('c9', 'New', 0, { parentId, ...extra }))
    expect(await under('food')).toBeNull()
    expect(await under('coffee')).toBe(CATEGORY_MESSAGE.PARENT_INVALID) // a child
    expect(await under('salary')).toBe(CATEGORY_MESSAGE.PARENT_INVALID) // another type
    expect(await under('other')).toBe(CATEGORY_MESSAGE.PARENT_INVALID) // another book
    expect(await under('dead')).toBe(CATEGORY_MESSAGE.PARENT_GONE)
    expect(await under('bobs')).toBe(CATEGORY_MESSAGE.PARENT_GONE)
    expect(await under('nope')).toBe(CATEGORY_MESSAGE.PARENT_GONE)
    // A child under a hidden parent is hidden with it, its own flag aside (#27).
    expect(await under('old')).toBeNull()
  })

  it('keeps a parent with live children top-level and of its type', async () => {
    await push.write(db, 'alice', category('food', 'Food', 15))
    await push.write(db, 'alice', category('home', 'Home', 16))
    await push.write(db, 'alice', category('coffee', 'Coffee', 17, { parentId: 'food' }))
    expect(await push.check(db, 'alice', category('food', 'Food', 0, { parentId: 'home' }))).toBe(
      CATEGORY_MESSAGE.HAS_CHILDREN
    )
    expect(await push.check(db, 'alice', category('food', 'Food', 0, { type: 'income' }))).toBe(
      CATEGORY_MESSAGE.TYPE_FIXED
    )
    expect(
      await push.check(db, 'alice', category('home', 'Home', 0, { type: 'income' }))
    ).toBeNull()
    // A child may move to the top level or under another parent.
    expect(await push.check(db, 'alice', category('coffee', 'Coffee', 0))).toBeNull()
    expect(
      await push.check(db, 'alice', category('coffee', 'Coffee', 0, { parentId: 'home' }))
    ).toBeNull()
    // Once its child is gone, the parent is free again.
    await push.write(
      db,
      'alice',
      category('coffee', 'Coffee', 18, { parentId: 'food', deletedAt: 5 })
    )
    expect(
      await push.check(db, 'alice', category('food', 'Food', 0, { parentId: 'home' }))
    ).toBeNull()
  })

  it('refuses a name used by a sibling, hidden or not, in any case, and nowhere else', async () => {
    await push.write(db, 'alice', category('food', 'Food', 15))
    await push.write(db, 'alice', category('other1', 'Other', 16, { parentId: 'food' }))
    await push.write(db, 'alice', category('old', 'Old', 17, { isHidden: true }))
    const name = async (text: string, extra: Partial<SyncRowWrite> = {}) =>
      push.check(db, 'alice', category('c9', text, 0, extra))
    expect(await name('FOOD')).toBe(CATEGORY_MESSAGE.NAME_TAKEN)
    expect(await name('other', { parentId: 'food' })).toBe(CATEGORY_MESSAGE.NAME_TAKEN)
    expect(await name('Other')).toBeNull() // top level, not under Food
    expect(await name('Food', { type: 'income' })).toBeNull()
    expect(await name('Food', { bookId: 'pa2' })).toBeNull()
    // A hidden category keeps its name (#27), and hiding one frees none.
    expect(await name('old')).toBe(CATEGORY_MESSAGE.NAME_TAKEN)
    expect(await name('Food', { isHidden: true })).toBe(CATEGORY_MESSAGE.NAME_TAKEN)
    expect(await push.check(db, 'alice', category('food', 'Food', 0))).toBeNull() // itself
    expect(await push.check(db, 'alice', category('old', 'Old', 0, { isHidden: false }))).toBeNull()
  })

  it('refuses a 201st category, hidden ones counted', async () => {
    for (let i = 1; i <= 200; i++) {
      await push.write(db, 'alice', category(`c${i}`, `C${i}`, 100 + i))
    }
    expect(await push.check(db, 'alice', category('c201', 'C201', 0))).toBe(
      CATEGORY_MESSAGE.TOO_MANY
    )
    expect(await push.check(db, 'alice', category('c201', 'C201', 0, { isHidden: true }))).toBe(
      CATEGORY_MESSAGE.TOO_MANY
    )
    expect(await push.check(db, 'alice', category('c200', 'Renamed', 0))).toBeNull()
    expect(await push.check(db, 'alice', category('c201', 'C201', 0, { bookId: 'pa2' }))).toBeNull()
  })

  it('runs no check on a tombstone', async () => {
    expect(
      await push.check(db, 'alice', category('c9', 'X', 0, { bookId: 'pb', deletedAt: 5 }))
    ).toBeNull()
  })

  it('purges old tombstones, and its children go with a purged parent or book', async () => {
    await push.write(db, 'alice', category('c1', 'A', 15, { deletedAt: 100 }))
    await push.write(db, 'alice', category('c2', 'B', 16, { deletedAt: 900 }))
    await push.write(db, 'alice', category('c3', 'C', 17, { parentId: 'c1', deletedAt: 900 }))
    expect(await push.purge(db, 500)).toEqual({ removed: 1, maxSeq: 15 })
    expect(await push.find(db, 'c3')).toBeNull()
    await push.write(db, 'alice', category('c4', 'D', 18, { bookId: 'gone', deletedAt: 900 }))
    await db.delete(books)
    expect(await push.find(db, 'c4')).toBeNull()
  })

  it('keeps the type of a category with live transactions (rule 4)', async () => {
    await push.write(db, 'alice', category('food', 'Food', 15))
    await push.write(db, 'alice', category('home', 'Home', 16))
    await db.insert(wallets).values({
      id: 'cash',
      userId: 'alice',
      bookId: 'pa',
      name: 'Cash',
      currencyCode: 'THB',
      initialBalance: 0,
      icon: 'lucideWallet',
      color: '#15803d',
      excludeFromTotal: false,
      isArchived: false,
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      changeSeq: 40,
      updatedBy: 'alice',
    })
    const transaction = (
      id: string,
      extra: { walletId: string; categoryId: string; deletedAt?: number }
    ) => ({
      id,
      userId: 'alice',
      bookId: 'pa',
      amount: 100,
      occurredOn: '2026-11-02',
      note: '',
      excludeFromReport: false,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      changeSeq: 50,
      updatedBy: 'alice',
      ...extra,
    })
    await db
      .insert(transactions)
      .values([
        transaction('t1', { walletId: 'cash', categoryId: 'food' }),
        transaction('t2', { walletId: 'cash', categoryId: 'home', deletedAt: 5 }),
      ])
    expect(await push.check(db, 'alice', category('food', 'Food', 0, { type: 'income' }))).toBe(
      CATEGORY_MESSAGE.TYPE_USED
    )
    expect(await push.check(db, 'alice', category('food', 'Meals', 0))).toBeNull()
    expect(
      await push.check(db, 'alice', category('home', 'Home', 0, { type: 'income' }))
    ).toBeNull()
  })

  it('keeps the type of a category with a live recurring rule (recurring rule 15)', async () => {
    await push.write(db, 'alice', category('home', 'Home', 16))
    await db.insert(wallets).values({
      id: 'cash',
      userId: 'alice',
      bookId: 'pa',
      name: 'Cash',
      currencyCode: 'THB',
      initialBalance: 0,
      icon: 'lucideWallet',
      color: '#15803d',
      excludeFromTotal: false,
      isArchived: false,
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      changeSeq: 40,
      updatedBy: 'alice',
    })
    await db.insert(recurringRules).values({
      id: 'r1',
      userId: 'alice',
      bookId: 'pa',
      kind: 'transaction',
      walletId: 'cash',
      categoryId: 'home',
      toWalletId: null,
      amount: 100,
      note: '',
      excludeFromReport: false,
      startOn: '2026-11-01',
      frequency: 'month',
      interval: 1,
      endOn: null,
      endCount: null,
      confirm: false,
      nextOn: '2026-12-01',
      isPaused: false,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      changeSeq: 70,
      updatedBy: 'alice',
    })
    expect(await push.check(db, 'alice', category('home', 'Home', 0, { type: 'income' }))).toBe(
      CATEGORY_MESSAGE.TYPE_USED
    )
  })

  describe('merge (rule 15)', () => {
    let seq = 100
    const takeSeqs = async (count: number) => {
      const first = seq + 1
      seq += count
      return Promise.resolve(first)
    }
    const tombstone = (id: string, name: string, mergedIntoId: string, extra = {}) =>
      category(id, name, 60, { deletedAt: 900, updatedAt: 900, mergedIntoId, ...extra })

    beforeEach(async () => {
      seq = 100
      await db.insert(wallets).values({
        id: 'cash',
        userId: 'alice',
        bookId: 'pa',
        name: 'Cash',
        currencyCode: 'THB',
        initialBalance: 0,
        icon: 'lucideWallet',
        color: '#15803d',
        excludeFromTotal: false,
        isArchived: false,
        sortOrder: 0,
        createdAt: 1,
        updatedAt: 1,
        deletedAt: null,
        changeSeq: 40,
        updatedBy: 'alice',
      })
      for (const [id, name, extra] of [
        ['food', 'Food', {}],
        ['rice', 'Rice', { parentId: 'food' }],
        ['water', 'Water', { parentId: 'food' }],
        ['home', 'Home', {}],
        ['rent', 'Rent', { parentId: 'home' }],
        ['salary', 'Salary', { type: 'income' }],
      ] as const) {
        await push.write(db, 'alice', category(id, name, 15, extra))
      }
    })

    const addTransactions = async (categoryId: string, ids: string[], deletedAt?: number) => {
      await db.insert(transactions).values(
        ids.map((id) => ({
          id,
          userId: 'alice',
          bookId: 'pa',
          walletId: 'cash',
          categoryId,
          amount: 100,
          occurredOn: '2026-11-02',
          note: '',
          excludeFromReport: false,
          createdAt: 1,
          updatedAt: 1,
          deletedAt: deletedAt ?? null,
          changeSeq: 50,
          updatedBy: 'alice',
        }))
      )
    }
    const transaction = async (id: string) =>
      (await db.select().from(transactions).where(eq(transactions.id, id))).at(0)
    const stored = async (id: string) =>
      (await db.select().from(categories).where(eq(categories.id, id))).at(0)

    it('stores mergedIntoId on a tombstone only', async () => {
      const written = await push.write(db, 'alice', tombstone('water', 'Water', 'rice'))
      expect(written.mergedIntoId).toBe('rice')
      const live = await push.write(
        db,
        'alice',
        category('rent', 'Rent', 61, { mergedIntoId: 'x' })
      )
      expect(live.mergedIntoId).toBeNull()
    })

    it("moves a merged tombstone's live transactions, each with its own seq", async () => {
      await addTransactions('water', ['t1', 't2', 't3'])
      await addTransactions('water', ['t4'], 5)
      const row = await push.write(db, 'alice', tombstone('water', 'Water', 'rice'))
      await push.followUp?.(db, 'alice', row, takeSeqs)
      const moved = await Promise.all(['t1', 't2', 't3'].map(transaction))
      expect(moved.map((t) => t?.categoryId)).toEqual(['rice', 'rice', 'rice'])
      expect(moved.map((t) => t?.changeSeq)).toEqual([101, 102, 103])
      expect(moved[0]).toMatchObject({ updatedAt: 900, updatedBy: 'alice' })
      // A deleted transaction stays where it was.
      expect(await transaction('t4')).toMatchObject({ categoryId: 'water', changeSeq: 50 })
    })

    it("moves a merged tombstone's live recurring rules too (recurring rule 13)", async () => {
      const rule = (id: string, extra: object) => ({
        id,
        userId: 'alice',
        bookId: 'pa',
        kind: 'transaction',
        walletId: 'cash',
        categoryId: null as string | null,
        toWalletId: null as string | null,
        amount: 100,
        note: '',
        excludeFromReport: false,
        startOn: '2026-11-01',
        frequency: 'month',
        interval: 1,
        endOn: null,
        endCount: null,
        confirm: false,
        nextOn: '2026-12-01',
        isPaused: false,
        createdAt: 1,
        updatedAt: 1,
        deletedAt: null as number | null,
        changeSeq: 70,
        updatedBy: 'alice',
        ...extra,
      })
      await db
        .insert(recurringRules)
        .values([
          rule('r1', { categoryId: 'water' }),
          rule('r2', { categoryId: 'water', deletedAt: 5 }),
        ])
      const row = await push.write(db, 'alice', tombstone('water', 'Water', 'rice'))
      await push.followUp?.(db, 'alice', row, takeSeqs)
      const [r1] = await db.select().from(recurringRules).where(eq(recurringRules.id, 'r1'))
      const [r2] = await db.select().from(recurringRules).where(eq(recurringRules.id, 'r2'))
      expect(r1).toMatchObject({ categoryId: 'rice', changeSeq: 101, updatedBy: 'alice' })
      expect(r2).toMatchObject({ categoryId: 'water', changeSeq: 70 })
    })

    it("moves a merged tombstone's live debts too, and a debt fixes its category's type (debt rule 9)", async () => {
      await db.insert(debts).values({
        id: 'd1',
        userId: 'alice',
        bookId: 'pa',
        direction: 'borrowed',
        person: 'KTC',
        note: '',
        currencyCode: 'THB',
        countAs: 'repaid',
        categoryId: 'water',
        dueOn: null,
        createdAt: 1,
        updatedAt: 1,
        deletedAt: null,
        changeSeq: 80,
        updatedBy: 'alice',
      })
      expect(await push.check(db, 'alice', category('water', 'Water', 0, { type: 'income' }))).toBe(
        CATEGORY_MESSAGE.TYPE_USED
      )
      const row = await push.write(db, 'alice', tombstone('water', 'Water', 'rice'))
      await push.followUp?.(db, 'alice', row, takeSeqs)
      const [d1] = await db.select().from(debts).where(eq(debts.id, 'd1'))
      expect(d1).toMatchObject({ categoryId: 'rice', changeSeq: 101, updatedBy: 'alice' })
    })

    it("merges a top-level source's leftover children into the target, with their rows", async () => {
      await addTransactions('home', ['t1'])
      await addTransactions('rent', ['t2'])
      const row = await push.write(db, 'alice', tombstone('home', 'Home', 'food'))
      await push.followUp?.(db, 'alice', row, takeSeqs)
      expect(await stored('rent')).toMatchObject({
        deletedAt: 900,
        mergedIntoId: 'food',
        changeSeq: 101,
      })
      expect((await transaction('t1'))?.categoryId).toBe('food')
      expect((await transaction('t2'))?.categoryId).toBe('food')
    })

    it('changes nothing for a plain tombstone or one whose target is gone or unfit', async () => {
      await addTransactions('water', ['t1'])
      await push.write(db, 'alice', category('gone', 'Gone', 16, { deletedAt: 5 }))
      for (const target of [null, 'gone', 'salary', 'nope']) {
        const row = await push.write(db, 'alice', {
          ...tombstone('water', 'Water', 'rice'),
          mergedIntoId: target,
        })
        await push.followUp?.(db, 'alice', row, takeSeqs)
      }
      expect(await transaction('t1')).toMatchObject({ categoryId: 'water', changeSeq: 50 })
      expect(seq).toBe(100)
    })

    it('merges a live child pushed under a merged parent into its target', async () => {
      await push.write(db, 'alice', tombstone('home', 'Home', 'food'))
      const child = category('new', 'New', 0, { parentId: 'home', updatedAt: 1200 })
      expect(await push.resolve?.(db, 'alice', child)).toEqual({
        ...child,
        deletedAt: 1200,
        mergedIntoId: 'food',
      })
      // Under a live parent, or a plain tombstone, it stays as pushed.
      const underFood = category('new', 'New', 0, { parentId: 'food' })
      expect(await push.resolve?.(db, 'alice', underFood)).toBe(underFood)
      await push.write(db, 'alice', category('rent', 'Rent', 61, { deletedAt: 5 }))
      const top = category('new', 'New', 0)
      expect(await push.resolve?.(db, 'alice', top)).toBe(top)
    })
  })
})
