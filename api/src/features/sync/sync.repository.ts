import { and, eq, gt, isNull, lt, lte, ne, sql } from 'drizzle-orm'
import type { Database, Executor } from '@/core/database'
import { demoRowCount } from '@/core/database/demo-rows'
import { sharedBookOf } from '@/core/database/live-access'
import { changeHistory, syncOps, syncState } from '@/core/database/schema/sync'
import { walletAccess } from '@/core/database/wallet-access'
import { wrapUnexpected } from '@/core/error'
import type {
  SyncPushHandler,
  SyncRegistry,
  SyncRow,
  SyncRowInput,
  SyncRowWrite,
  SyncTableHandler,
} from '@/core/sync'
import type { HistoryEntry, OpResult, SyncNotice, WalletAccess } from './sync.entity'

const STATE_ID = 1

export interface StoredOp {
  userId: string
  result: OpResult
}

interface SavedOp {
  opId: string
  userId: string
  deviceId: string
  appliedAt: number
  result: OpResult
}

/** Every query, on the database or inside a transaction (docs/features/offline-sync.md). */
const createSyncQueries = (db: Executor, registry: Pick<SyncRegistry, 'get'>) => {
  const run = async <T>(operation: string, work: () => Promise<T>, metadata?: object) =>
    wrapUnexpected(work, { operation: `syncRepository.${operation}`, metadata: { ...metadata } })

  const handler = (table: string): SyncTableHandler => {
    const found = registry.get(table)
    if (!found) {
      throw new Error(`Sync table "${table}" is not registered`)
    }
    return found
  }
  const pushHandler = (table: string): SyncPushHandler => {
    const found = handler(table).push
    if (!found) {
      throw new Error(`Sync table "${table}" is pull-only`)
    }
    return found
  }

  /** Reserves `count` `changeSeq`s in a row (at least 1); answers the first. */
  const takeSeqs = async (count: number): Promise<number> =>
    run('takeSeqs', async () => {
      const [state] = await db
        .update(syncState)
        .set({ lastSeq: sql`${syncState.lastSeq} + ${count}` })
        .where(eq(syncState.id, STATE_ID))
        .returning({ lastSeq: syncState.lastSeq })
      return state.lastSeq - count + 1
    })

  return {
    /** The next `changeSeq` from the database-wide counter. */
    nextSeq: async (): Promise<number> =>
      run('nextSeq', async () => {
        const [state] = await db
          .update(syncState)
          .set({ lastSeq: sql`${syncState.lastSeq} + 1` })
          .where(eq(syncState.id, STATE_ID))
          .returning({ lastSeq: syncState.lastSeq })
        return state.lastSeq
      }),

    takeSeqs,

    /** The highest `changeSeq` handed out so far (every row up to it has committed). */
    lastSeq: async (): Promise<number> =>
      run('lastSeq', async () => {
        const rows = await db
          .select({ lastSeq: syncState.lastSeq })
          .from(syncState)
          .where(eq(syncState.id, STATE_ID))
        return rows.at(0)?.lastSeq ?? 0
      }),

    purgedSeq: async (): Promise<number> =>
      run('purgedSeq', async () => {
        const rows = await db
          .select({ purgedSeq: syncState.purgedSeq })
          .from(syncState)
          .where(eq(syncState.id, STATE_ID))
        return rows.at(0)?.purgedSeq ?? 0
      }),

    raisePurgedSeq: async (seq: number): Promise<void> =>
      run('raisePurgedSeq', async () => {
        await db
          .update(syncState)
          .set({ purgedSeq: sql`max(${syncState.purgedSeq}, ${seq})` })
          .where(eq(syncState.id, STATE_ID))
      }),

    findOp: async (opId: string): Promise<StoredOp | null> =>
      run(
        'findOp',
        async () => {
          const rows = await db.select().from(syncOps).where(eq(syncOps.opId, opId))
          const row = rows.at(0)
          return row ? { userId: row.userId, result: JSON.parse(row.result) as OpResult } : null
        },
        { opId }
      ),

    saveOp: async ({ result, ...op }: SavedOp): Promise<void> =>
      run(
        'saveOp',
        async () => {
          await db.insert(syncOps).values({ ...op, result: JSON.stringify(result) })
        },
        { opId: op.opId }
      ),

    addHistory: async ({ previous, ...entry }: HistoryEntry): Promise<void> =>
      run('addHistory', async () => {
        await db.insert(changeHistory).values({ ...entry, previous: JSON.stringify(previous) })
      }),

    /** Notices pull carries to `deviceId` of `userId` with `since < changeSeq <= upTo` (rule 12). */
    notices: async (
      userId: string,
      deviceId: string,
      since: number,
      upTo: number
    ): Promise<SyncNotice[]> =>
      run('notices', async () => {
        const rows = await db
          .select()
          .from(changeHistory)
          .where(
            and(
              eq(changeHistory.loserUserId, userId),
              isNull(changeHistory.loserDeviceId),
              ne(changeHistory.overwrittenByDevice, deviceId),
              gt(changeHistory.changeSeq, since),
              lte(changeHistory.changeSeq, upTo)
            )
          )
          .orderBy(changeHistory.changeSeq)
        return rows.map((row) => ({
          id: row.id,
          table: row.table,
          rowId: row.rowId,
          previous: JSON.parse(row.previous) as Record<string, unknown>,
          overwrittenBy: row.overwrittenBy,
          createdAt: row.createdAt,
        }))
      }),

    deleteOpsBefore: async (before: number): Promise<number> =>
      run('deleteOpsBefore', async () => {
        const removed = await db
          .delete(syncOps)
          .where(lt(syncOps.appliedAt, before))
          .returning({ opId: syncOps.opId })
        return removed.length
      }),

    /** Rule 9: drops `change_history` entries made before `before`; returns how many. */
    deleteHistoryBefore: async (before: number): Promise<number> =>
      run('deleteHistoryBefore', async () => {
        const removed = await db
          .delete(changeHistory)
          .where(lt(changeHistory.createdAt, before))
          .returning({ id: changeHistory.id })
        return removed.length
      }),

    /** The wallet's owner and `userId`'s role on it; null when there's no such wallet (#16.2). */
    walletAccess: async (userId: string, walletId: string): Promise<WalletAccess | null> =>
      run('walletAccess', async () => walletAccess(db, userId, walletId), { walletId }),

    /** The wallet's book when the wallet is shared with someone (live-sync rule 6), else null. */
    sharedBookOf: async (walletId: string): Promise<string | null> =>
      run('sharedBookOf', async () => sharedBookOf(db, walletId), { walletId }),

    /** Demo rule 11: the live rows a demo user owns; null for any other user. */
    demoRowCount: async (userId: string): Promise<number | null> =>
      run('demoRowCount', async () => demoRowCount(db, userId), { userId }),

    // Per-table work, through the table's registered handler.

    pull: async (table: string, userId: string, since: number, limit: number): Promise<SyncRow[]> =>
      handler(table).pull(db, userId, since, limit),

    find: async (table: string, id: string): Promise<{ ownerId: string; row: SyncRow } | null> =>
      pushHandler(table).find(db, id),

    check: async (table: string, userId: string, row: SyncRowInput): Promise<string | null> =>
      pushHandler(table).check(db, userId, row),

    /** The handler's `resolve`, or the row as is. */
    resolve: async (table: string, userId: string, row: SyncRowInput): Promise<SyncRowInput> => {
      const push = pushHandler(table)
      return push.resolve ? push.resolve(db, userId, row) : row
    },

    write: async (table: string, userId: string, row: SyncRowWrite): Promise<SyncRow> =>
      pushHandler(table).write(db, userId, row),

    /** The handler's `followUp`, if it has one. */
    followUp: async (table: string, userId: string, row: SyncRow): Promise<void> => {
      const push = pushHandler(table)
      if (push.followUp) {
        await push.followUp(db, userId, row, takeSeqs)
      }
    },

    purge: async (table: string, before: number): Promise<{ removed: number; maxSeq: number }> =>
      pushHandler(table).purge(db, before),
  }
}

/** The queries of one op's transaction. */
export type SyncQueries = ReturnType<typeof createSyncQueries>

export const createSyncRepository = (db: Database, registry: Pick<SyncRegistry, 'get'>) => ({
  ...createSyncQueries(db, registry),

  /** Runs `work` in one write transaction, on queries bound to it. */
  transaction: async <T>(work: (tx: SyncQueries) => Promise<T>): Promise<T> =>
    wrapUnexpected(
      async () => db.transaction(async (tx) => work(createSyncQueries(tx, registry))),
      { operation: 'syncRepository.transaction', metadata: {} }
    ),
})

export type SyncRepository = ReturnType<typeof createSyncRepository>
