import { and, asc, count, eq, gt, isNull, lt, max, ne, sql } from 'drizzle-orm'
import type { Executor } from '@/core/database'
import { books } from '@/core/database/schema/book'
import { tags } from '@/core/database/schema/tag'
import type { SyncRowInput, SyncTableHandler } from '@/core/sync'
import { TAG_LIMITS, TAG_MESSAGE } from './tag.const'
import { validateTag } from './tag.schema'
import type { Tag } from './tag.entity'
import type { SQL } from 'drizzle-orm'

type TagRow = typeof tags.$inferSelect

const toTag = ({ userId: _userId, ...row }: TagRow): Tag => row

const findRow = async (executor: Executor, id: string) =>
  (await executor.select().from(tags).where(eq(tags.id, id))).at(0)

const isLiveBook = async (executor: Executor, userId: string, bookId: string) => {
  const rows = await executor
    .select({ id: books.id })
    .from(books)
    .where(and(eq(books.id, bookId), eq(books.userId, userId), isNull(books.deletedAt)))
  return rows.length > 0
}

/** Live tags of the book other than `id` that match `where`. */
const countOthers = async (executor: Executor, id: string, bookId: string, where?: SQL) => {
  const [{ total }] = await executor
    .select({ total: count() })
    .from(tags)
    .where(and(eq(tags.bookId, bookId), isNull(tags.deletedAt), ne(tags.id, id), where))
  return total
}

/** Rules a device can't check offline (tag rules 1–2); the message or null. */
const checkTag = async (
  executor: Executor,
  userId: string,
  row: SyncRowInput
): Promise<string | null> => {
  // A tombstone breaks no rule (offline-sync rule 10: deletes run no check).
  if (row.deletedAt !== null) {
    return null
  }
  const bookId = String(row.bookId)
  const stored = await findRow(executor, row.id)
  if (stored && stored.bookId !== bookId) {
    return TAG_MESSAGE.BOOK_FIXED
  }
  if (!(await isLiveBook(executor, userId, bookId))) {
    return TAG_MESSAGE.BOOK_GONE
  }
  const sameName = sql`lower(${tags.name}) = lower(${String(row.name)})`
  if ((await countOthers(executor, row.id, bookId, sameName)) > 0) {
    return TAG_MESSAGE.NAME_TAKEN
  }
  if ((await countOthers(executor, row.id, bookId)) >= TAG_LIMITS.PER_BOOK) {
    return TAG_MESSAGE.LIMIT
  }
  return null
}

/** The tags table's sync handler (docs/features/tag.md rule 1). */
export const tagSyncHandler: SyncTableHandler = {
  table: 'tags',
  pull: async (executor, userId, since, limit) => {
    const rows = await executor
      .select()
      .from(tags)
      .where(and(eq(tags.userId, userId), gt(tags.changeSeq, since)))
      .orderBy(asc(tags.changeSeq))
      .limit(limit)
    return rows.map(toTag)
  },
  push: {
    validate: validateTag,
    find: async (executor, id) => {
      const row = await findRow(executor, id)
      return row ? { ownerId: row.userId, row: toTag(row) } : null
    },
    check: async (executor, userId, row) => checkTag(executor, userId, row),
    write: async (executor, userId, row) => {
      const values = {
        id: row.id,
        userId,
        bookId: String(row.bookId),
        name: String(row.name),
        color: String(row.color),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        deletedAt: row.deletedAt,
        changeSeq: row.changeSeq,
        updatedBy: row.updatedBy,
      }
      const [written] = await executor
        .insert(tags)
        .values(values)
        .onConflictDoUpdate({ target: tags.id, set: values })
        .returning()
      return toTag(written)
    },
    purge: async (executor, before) => {
      const old = lt(tags.deletedAt, before)
      const [{ maxSeq }] = await executor
        .select({ maxSeq: max(tags.changeSeq) })
        .from(tags)
        .where(old)
      const removed = await executor.delete(tags).where(old).returning({ id: tags.id })
      return { removed: removed.length, maxSeq: maxSeq ?? 0 }
    },
  },
}
