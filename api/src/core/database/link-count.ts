import { and, eq, gt, isNull } from 'drizzle-orm'
import { books } from './schema/book'
import { bookLinks } from './schema/book-link'
import { reportLinks } from './schema/report-link'
import type { Executor } from './client'

/**
 * How many links of `userId` still open. A deleted book's links open nothing and aren't listed, so
 * they don't count. Both link features need it, so it lives here (like `wallet-access`).
 */
export const countOpenLinks = async (
  executor: Executor,
  userId: string,
  now: number
): Promise<number> => {
  const reports = await executor.$count(
    reportLinks,
    and(eq(reportLinks.userId, userId), gt(reportLinks.expiresAt, now))
  )
  const ofBooks = await executor
    .select({ id: bookLinks.id })
    .from(bookLinks)
    .innerJoin(books, eq(books.id, bookLinks.bookId))
    .where(and(eq(bookLinks.userId, userId), gt(bookLinks.expiresAt, now), isNull(books.deletedAt)))
  return reports + ofBooks.length
}
