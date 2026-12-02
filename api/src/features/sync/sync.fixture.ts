import { and, asc, eq, gt, isNull, lt, ne, sql } from 'drizzle-orm'
import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { Database, Executor } from '@/core/database'
import { users } from '@/core/database/schema/auth'
import { books } from '@/core/database/schema/book'
import { currencies } from '@/core/database/schema/currency'
import { events } from '@/core/database/schema/event'
import { changeHistory, syncOps, syncState } from '@/core/database/schema/sync'
import { walletMembers, wallets } from '@/core/database/schema/wallet'
import { createTestDatabase } from '@/core/database/test-database'
import type { SyncPushHandler, SyncRow, SyncTableHandler } from '@/core/sync'
import type { HistoryEntry, OpResult } from './sync.entity'

// Test data for the sync service and HTTP tests (docs/features/offline-sync.md): the real sync
// tables, plus one test-only table, `test_rows`, that stands for any synced feature table. A row's
// `kind` is the table name a device pushes (`notes`, `entries`), so one handler shape serves all.

const testRows = sqliteTable(
  'test_rows',
  {
    kind: text().notNull(),
    id: text().notNull(),
    userId: text().notNull(),
    title: text().notNull(),
    walletId: text(),
    link: text(),
    addedBy: text(),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
    deletedAt: integer(),
    changeSeq: integer().notNull(),
    updatedBy: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.kind, table.id] })]
)

const CREATE_TEST_ROWS = sql`CREATE TABLE test_rows (
  kind text NOT NULL, id text NOT NULL, user_id text NOT NULL, title text NOT NULL,
  wallet_id text, link text, added_by text,
  created_at integer NOT NULL, updated_at integer NOT NULL, deleted_at integer,
  change_seq integer NOT NULL, updated_by text NOT NULL,
  PRIMARY KEY (kind, id))`

type TestRow = typeof testRows.$inferSelect

/** The row as pull answers it: `notes` carry a title, `entries` also live in a wallet. */
const toRow = ({ kind, userId: _userId, walletId, link, addedBy, ...row }: TestRow): SyncRow =>
  kind === 'entries' ? { ...row, walletId, link, addedBy } : row

const nullable = (value: unknown): string | null => (typeof value === 'string' ? value : null)

/** A pushable table stored in `test_rows`; `push` overrides or adds hooks. */
export const testTable = (
  kind: string,
  push: Pick<SyncPushHandler, 'validate'> & Partial<SyncPushHandler>
): SyncTableHandler => ({
  table: kind,
  pull: async (executor, userId, since, limit) =>
    (
      await executor
        .select()
        .from(testRows)
        .where(
          and(eq(testRows.kind, kind), eq(testRows.userId, userId), gt(testRows.changeSeq, since))
        )
        .orderBy(asc(testRows.changeSeq))
        .limit(limit)
    ).map(toRow),
  push: {
    find: async (executor, id) => {
      const row = (
        await executor
          .select()
          .from(testRows)
          .where(and(eq(testRows.kind, kind), eq(testRows.id, id)))
      ).at(0)
      return row ? { ownerId: row.userId, row: toRow(row) } : null
    },
    check: async () => null,
    write: async (executor, userId, row) => {
      const values = {
        kind,
        id: row.id,
        userId,
        title: String(row.title),
        walletId: nullable(row.walletId),
        link: nullable(row.link),
        addedBy: nullable(row.addedBy),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        deletedAt: row.deletedAt,
        changeSeq: row.changeSeq,
        updatedBy: row.updatedBy,
      }
      const [saved] = await executor
        .insert(testRows)
        .values(values)
        .onConflictDoUpdate({ target: [testRows.kind, testRows.id], set: values })
        .returning()
      return toRow(saved)
    },
    purge: async (executor, before) => {
      const removed = await executor
        .delete(testRows)
        .where(and(eq(testRows.kind, kind), lt(testRows.deletedAt, before)))
        .returning({ changeSeq: testRows.changeSeq })
      return {
        removed: removed.length,
        maxSeq: Math.max(0, ...removed.map((row) => row.changeSeq)),
      }
    },
    ...push,
  },
})

/** A feature rule about other rows: a live note's title is unique per user. */
export const uniqueTitle: SyncPushHandler['check'] = async (executor, userId, row) => {
  const clash = await executor
    .select({ id: testRows.id })
    .from(testRows)
    .where(
      and(
        eq(testRows.kind, 'notes'),
        eq(testRows.userId, userId),
        eq(testRows.title, String(row.title)),
        ne(testRows.id, row.id),
        isNull(testRows.deletedAt)
      )
    )
  return clash.length > 0 ? 'Title in use' : null
}

/** Master data: the real `currencies` table, pull-only. A row's sync id is its `code`. */
export const currencyTable: SyncTableHandler = {
  table: 'currencies',
  pull: async (executor: Executor, _userId, since, limit) =>
    (
      await executor
        .select()
        .from(currencies)
        .where(gt(currencies.changeSeq, since))
        .orderBy(asc(currencies.changeSeq))
        .limit(limit)
    ).map((row) => ({ id: row.code, ...row })),
}

const sync = (userId: string) => ({ createdAt: 1, updatedAt: 1, changeSeq: 1, updatedBy: userId })

/**
 * A fresh database for sync tests: `test_rows`, the given users, and one currency (THB at
 * `changeSeq` 1) with the counter at 1, so the first pushed row gets `changeSeq` 2.
 */
export const createSyncTestDatabase = async (name: string, userIds: string[]) => {
  const test = await createTestDatabase(name)
  const { db } = test
  await db.run(CREATE_TEST_ROWS)
  await db.delete(currencies)
  await db.insert(currencies).values({
    code: 'THB',
    minorUnit: 2,
    isActive: true,
    sortOrder: 0,
    createdAt: 1,
    updatedAt: 1,
    changeSeq: 1,
  })
  await db.update(syncState).set({ lastSeq: 1 }).where(eq(syncState.id, 1))
  await db
    .insert(users)
    .values(userIds.map((id) => ({ id, email: `${id}@example.com`, displayName: id })))

  return {
    ...test,
    /** The stored row of a table and its owner, or null. */
    row: async (kind: string, id: string) => {
      const row = (
        await db
          .select()
          .from(testRows)
          .where(and(eq(testRows.kind, kind), eq(testRows.id, id)))
      ).at(0)
      return row ? { ownerId: row.userId, row: toRow(row) } : null
    },
    /** `change_history`, by `changeSeq`. */
    history: async (): Promise<HistoryEntry[]> =>
      (await db.select().from(changeHistory).orderBy(asc(changeHistory.changeSeq))).map(
        ({ walletId: _walletId, previous, ...entry }) => ({
          ...entry,
          previous: JSON.parse(previous) as Record<string, unknown>,
        })
      ),
    /** The stored result of an op, if it was recorded. */
    opResult: async (opId: string): Promise<OpResult | undefined> => {
      const row = (await db.select().from(syncOps).where(eq(syncOps.opId, opId))).at(0)
      return row ? (JSON.parse(row.result) as OpResult) : undefined
    },
  }
}

export type SyncTestDatabase = Awaited<ReturnType<typeof createSyncTestDatabase>>

/**
 * Sharing rules 11–14: Alice's book `pa` holds `home` (shared: `editor` editor, `viewer` viewer)
 * and `cash` (hers alone); Dave's book holds `daves`.
 */
export const seedSharedWallets = async (
  db: Database,
  people: { owner: string; editor: string; viewer: string; other: string }
) => {
  const book = (id: string, userId: string) => ({
    id,
    userId,
    name: id,
    icon: 'lucideHouse',
    color: '#15803d',
    sortOrder: 0,
    ...sync(userId),
  })
  await db.insert(books).values([book('pa', people.owner), book('dp', people.other)])
  const wallet = (id: string, userId: string, bookId: string) => ({
    id,
    userId,
    bookId,
    name: id,
    currencyCode: 'THB',
    initialBalance: 0,
    icon: 'lucideWallet',
    color: '#2563eb',
    excludeFromTotal: false,
    isArchived: false,
    sortOrder: 0,
    ...sync(userId),
  })
  await db
    .insert(wallets)
    .values([
      wallet('home', people.owner, 'pa'),
      wallet('cash', people.owner, 'pa'),
      wallet('daves', people.other, 'dp'),
    ])
  await db.insert(walletMembers).values([
    { walletId: 'home', userId: people.editor, role: 'editor', addedAt: 1 },
    { walletId: 'home', userId: people.viewer, role: 'viewer', addedAt: 1 },
  ])
}

/** Demo rule 11: makes `userId` a demo with `count` live rows of its own (events on a book). */
export const seedDemoRows = async (db: Database, userId: string, count: number) => {
  await db.update(users).set({ isDemo: true }).where(eq(users.id, userId))
  await db.insert(books).values({
    id: `book-${userId}`,
    userId,
    name: 'Demo',
    icon: 'lucideHouse',
    color: '#15803d',
    sortOrder: 0,
    ...sync(userId),
  })
  const rows = Array.from({ length: count - 1 }, (_, i) => ({
    id: `event-${userId}-${i}`,
    userId,
    bookId: `book-${userId}`,
    name: `Event ${i}`,
    icon: 'lucidePlane',
    color: '#2563eb',
    startOn: '2027-01-01',
    isClosed: false,
    ...sync(userId),
  }))
  for (let i = 0; i < rows.length; i += 200) {
    await db.insert(events).values(rows.slice(i, i + 200))
  }
}
