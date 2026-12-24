import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { id } from '@/core/database/columns'
import { users } from '@/core/database/schema/auth'

// A category report anyone with the link may read (docs/features/report.md). Server only, never
// synced. Rows go away when cancelled or past `expiresAt`.
export const reportLinks = sqliteTable(
  'report_links',
  {
    id: id(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** SHA-256 of the token in the link; the token itself is never stored. */
    tokenHash: text().notNull().unique(),
    /** The report as it was when shared, as the owner's device sent it. */
    content: text({ mode: 'json' }).$type<unknown>().notNull(),
    createdAt: integer().notNull(),
    expiresAt: integer().notNull(),
  },
  (table) => [
    index('report_links_user_idx').on(table.userId),
    index('report_links_expires_idx').on(table.expiresAt),
  ]
)
