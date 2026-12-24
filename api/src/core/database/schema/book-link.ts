import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { id } from '@/core/database/columns'
import { users } from '@/core/database/schema/auth'
import { books } from '@/core/database/schema/book'

// A book anyone with the link may look at, read fresh each time (unlike `report_links`, which keep
// what was sent). Server only, never synced. Rows go away when cancelled or past `expiresAt`.
export const bookLinks = sqliteTable(
  'book_links',
  {
    id: id(),
    /** The book's owner, who made it. */
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookId: text()
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    /** SHA-256 of the token in the link; the token itself is never stored. */
    tokenHash: text().notNull().unique(),
    /** The wallets it shows; one made later isn't added by itself. */
    walletIds: text({ mode: 'json' }).$type<string[]>().notNull(),
    showTransactions: integer({ mode: 'boolean' }).notNull(),
    showNotes: integer({ mode: 'boolean' }).notNull(),
    /** The first day it shows (`YYYY-MM-DD`); earlier money is only in the opening. Null = all. */
    showFrom: text(),
    /** The last day it shows (`YYYY-MM-DD`), later money left out entirely. Null = up to now. */
    showTo: text(),
    createdAt: integer().notNull(),
    expiresAt: integer().notNull(),
  },
  (table) => [
    index('book_links_user_idx').on(table.userId),
    index('book_links_book_idx').on(table.bookId),
    index('book_links_expires_idx').on(table.expiresAt),
  ]
)
