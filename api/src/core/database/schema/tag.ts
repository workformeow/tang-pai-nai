import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { syncColumns } from '@/core/database/columns'
import { users } from '@/core/database/schema/auth'
import { books } from '@/core/database/schema/book'

// docs/features/tag.md → Data model. A label of the user's own that transactions and recurring
// rules carry in `tagIds` (several per row); its figures are computed in Reports, never stored.
export const tags = sqliteTable(
  'tags',
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // Cascade: purging a book's old tombstone takes its tags' tombstones with it.
    bookId: text()
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    /** 1–30 characters, unique in the book (case ignored). */
    name: text().notNull(),
    /** `#rrggbb`. */
    color: text().notNull(),
    ...syncColumns,
  },
  (table) => [
    index('tags_user_seq_idx').on(table.userId, table.changeSeq),
    index('tags_change_seq_idx').on(table.changeSeq),
    index('tags_book_idx').on(table.bookId),
  ]
)
