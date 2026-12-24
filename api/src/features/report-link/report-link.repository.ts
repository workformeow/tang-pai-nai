import { and, desc, eq, gt, lte, sql } from 'drizzle-orm'
import type { Database } from '@/core/database'
import { countOpenLinks } from '@/core/database/link-count'
import { reportLinks, users } from '@/core/database/schema'
import type { NewReportLink, OpenedReport, ReportLink, SharedReport } from './report-link.entity'

export const createReportLinkRepository = (db: Database) => ({
  isDemo: async (userId: string): Promise<boolean> => {
    const rows = await db.select({ isDemo: users.isDemo }).from(users).where(eq(users.id, userId))
    return rows.at(0)?.isDemo === true
  },

  create: async (link: NewReportLink): Promise<string> => {
    const [row] = await db.insert(reportLinks).values(link).returning({ id: reportLinks.id })
    return row.id
  },

  /** Book links too: one limit covers both kinds. */
  countLive: async (userId: string, now: number): Promise<number> =>
    countOpenLinks(db, userId, now),

  /** Newest first. Only what the list shows is read out of `content`, which may be large. */
  listLive: async (userId: string, now: number): Promise<ReportLink[]> => {
    const field = (path: string) => sql<string>`json_extract(${reportLinks.content}, ${path})`
    const rows = await db
      .select({
        id: reportLinks.id,
        name: field('$.name'),
        unit: field('$.period.unit'),
        from: field('$.period.from'),
        to: field('$.period.to'),
        transactions: sql<
          number | null
        >`json_extract(${reportLinks.content}, '$.transactions.count')`,
        createdAt: reportLinks.createdAt,
        expiresAt: reportLinks.expiresAt,
      })
      .from(reportLinks)
      .where(and(eq(reportLinks.userId, userId), gt(reportLinks.expiresAt, now)))
      .orderBy(desc(reportLinks.createdAt))
    return rows.map(({ unit, from, to, transactions, ...row }) => ({
      ...row,
      period: { unit, from, to },
      withTransactions: transactions !== null,
    }))
  },

  findLive: async (tokenHash: string, now: number): Promise<OpenedReport | null> => {
    const rows = await db
      .select()
      .from(reportLinks)
      .where(and(eq(reportLinks.tokenHash, tokenHash), gt(reportLinks.expiresAt, now)))
    const row = rows.at(0)
    return row
      ? {
          // Checked by `reportLinkSchema.create` before it was stored.
          report: row.content as SharedReport,
          createdAt: row.createdAt,
          expiresAt: row.expiresAt,
        }
      : null
  },

  /** The user's own link; `false` when there is none by that id. */
  remove: async (userId: string, id: string): Promise<boolean> => {
    const rows = await db
      .delete(reportLinks)
      .where(and(eq(reportLinks.id, id), eq(reportLinks.userId, userId)))
      .returning({ id: reportLinks.id })
    return rows.length > 0
  },

  removeExpired: async (userId: string, now: number) => {
    await db
      .delete(reportLinks)
      .where(and(eq(reportLinks.userId, userId), lte(reportLinks.expiresAt, now)))
  },
})

export type ReportLinkRepository = ReturnType<typeof createReportLinkRepository>
