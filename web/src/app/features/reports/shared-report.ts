import { sharedPeriodName } from '@/core/report-link'
import type { SharedReport } from '@/core/report-link'
import { signedAmount } from '@/core/transaction'
import { userColor } from '@/shared/components/icon-badge'
import { formatAmount } from '@/shared/utils'
import { dayGroups, shareRows } from './report-rows'
import type { ReportImage } from './report-image'

export type Translate = (key: string, params?: Record<string, unknown>) => string

/**
 * The newest rows a link holds, whole days only: a day cut in half would show a wrong net. A
 * single day longer than the limit is cut all the same.
 * e.g. (days 3, 2, 2) `wholeDays(rows, 2)` → the row of day 3
 */
export const wholeDays = <T extends { occurredOn: string }>(
  rows: readonly T[],
  limit: number
): T[] => {
  let end = Math.min(limit, rows.length)
  while (end > 0 && end < rows.length && rows[end - 1].occurredOn === rows[end].occurredOn) {
    end--
  }
  return rows.slice(0, end || limit)
}

/**
 * A shared report's figures as the texts a picture and a link's page show, at most `limit`
 * transactions. Days go by weekday: "วันนี้" is wrong when it's read tomorrow.
 */
export const reportTexts = (
  report: SharedReport,
  { limit, asOf, locale, t }: { limit: number; asOf: number; locale: string; t: Translate }
): ReportImage => {
  const { type, currencyCode, transactions } = report
  const shown = Math.min(limit, transactions?.rows.length ?? 0)
  const money = (minor: number) => formatAmount(minor, report.minorUnit, locale, true)
  return {
    name: report.name,
    icon: report.icon,
    color: userColor(report.color),
    tag: report.directOnly ? t('reports.directOnly') : null,
    period: sharedPeriodName(report.period, locale, t),
    currencyCode,
    amount: money(signedAmount(report.total, type)),
    tone: report.total > 0 ? type : 'plain',
    shares: report.shares && {
      heading: t('reports.subCategories'),
      rows: shareRows(report.shares, report.total, report.minorUnit, locale),
    },
    transactions: transactions && {
      heading: t('reports.count', { count: transactions.count }),
      days: dayGroups(
        transactions.rows.map((row) => ({ ...row, type, currencyCode })),
        limit,
        locale,
        money
      ),
      more:
        transactions.count > shown
          ? t('reports.share.more', { count: transactions.count - shown })
          : null,
    },
    asOf: t('reports.share.asOf', {
      date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(asOf),
    }),
  }
}
