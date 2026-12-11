import { and, eq, inArray, isNull } from 'drizzle-orm'
import { tags } from './schema/tag'
import type { Executor } from './client'

/** A row's `tagIds` as strings, or `[]` when it holds none (or no array). */
export const tagIdsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []

/**
 * Tag rule 5: of a pushed row's `tagIds`, keeps the owner's live tags of the row's book, in the
 * order sent. A gone tag or one of another book is dropped, never refused (like a gone event).
 * It reads the tags table, which transactions and recurring rules can't import, so it lives here
 * (like `event-link`).
 */
export const keepLiveTagIds = async (
  executor: Executor,
  userId: string,
  tagIds: readonly string[],
  bookId: string
): Promise<string[]> => {
  if (tagIds.length === 0) {
    return []
  }
  const found = await executor
    .select({ id: tags.id })
    .from(tags)
    .where(
      and(
        inArray(tags.id, [...tagIds]),
        eq(tags.userId, userId),
        eq(tags.bookId, bookId),
        isNull(tags.deletedAt)
      )
    )
  const live = new Set(found.map((row) => row.id))
  return tagIds.filter((id) => live.has(id))
}
