import { signedAmount } from '@/core/transaction'
import type { TransactionItem } from '@/core/transaction'
import { userColor } from '@/shared/components/icon-badge'
import { formatAmount, fromDay } from '@/shared/utils'
import { sharePercent } from './report-view'

/** A category's row in a breakdown, on the page and in a shared picture. */
export interface ShareRow {
  name: string
  icon: string
  color: string
  amount: number
  money: string
  /** The bar's length, 0–100: the largest row is full. */
  size: number
  share: string
}

/** The breakdown's rows with their figures as text, in the order given. */
export const shareRows = <T extends Pick<ShareRow, 'name' | 'icon' | 'color' | 'amount'>>(
  shares: readonly T[],
  total: number,
  minorUnit: number,
  locale: string
): (ShareRow & { source: T })[] => {
  const largest = Math.max(1, ...shares.map((share) => share.amount))
  return shares.map((share) => ({
    source: share,
    // Money on the parent itself goes by the parent's own name (owner, 2026-12).
    name: share.name,
    icon: share.icon,
    color: userColor(share.color),
    amount: share.amount,
    money: formatAmount(share.amount, minorUnit, locale),
    size: (share.amount / largest) * 100,
    share: sharePercent(share.amount, total, locale),
  }))
}

/** What a day card needs of a transaction. */
type DayItem = Pick<TransactionItem, 'occurredOn' | 'amount' | 'type' | 'currencyCode'>

/** One day's card: the big date, its words, the day's net and its rows. */
export interface DayGroup<T = TransactionItem> {
  day: string
  number: string
  title: string
  subtitle: string
  total: string
  rows: { item: T; amount: string; positive: boolean }[]
}

/**
 * The first `limit` transactions by day, in the order given. A day's net counts all of its rows,
 * the ones past the limit too. `dayWord` may name a day ("วันนี้"); null = its weekday.
 */
export const dayGroups = <T extends DayItem>(
  items: readonly T[],
  limit: number,
  locale: string,
  money: (minor: number, currencyCode: string) => string,
  dayWord: (day: string) => string | null = () => null
): DayGroup<T>[] => {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' })
  const monthYear = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
  const sums = new Map<string, number>()
  for (const item of items) {
    sums.set(
      item.occurredOn,
      (sums.get(item.occurredOn) ?? 0) + signedAmount(item.amount, item.type)
    )
  }
  const groups: DayGroup<T>[] = []
  for (const item of items.slice(0, limit)) {
    let group = groups.at(-1)
    if (group?.day !== item.occurredOn) {
      const date = fromDay(item.occurredOn)
      group = {
        day: item.occurredOn,
        number: item.occurredOn.slice(8, 10),
        title: dayWord(item.occurredOn) ?? weekday.format(date),
        subtitle: monthYear.format(date),
        // One currency per page (the report's), so one figure per day.
        total: money(sums.get(item.occurredOn) ?? 0, item.currencyCode),
        rows: [],
      }
      groups.push(group)
    }
    const signed = signedAmount(item.amount, item.type)
    group.rows.push({ item, amount: money(signed, item.currencyCode), positive: signed > 0 })
  }
  return groups
}
