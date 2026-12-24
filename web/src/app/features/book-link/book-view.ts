import type { BookLinkCurrency, BookLinkTransaction } from '@/core/book-link'
import type { CategoryType } from '@/core/category'
import { FUTURE, periodRange, periodTabs, signedAmount } from '@/core/transaction'
import type { PeriodTab, PeriodUnit } from '@/core/transaction'
import { userColor } from '@/shared/components/icon-badge'
import type { DayCard, ShareBar } from '@/shared/components/read-rows'
import { formatAmount, fromDay } from '@/shared/utils'

/**
 * The unit's periods, oldest first, as in the app, without those that hold nothing of the link:
 * before its first day, after its last one (`until`), and "อนาคต" when no transaction lies ahead.
 */
export const linkTabs = (
  unit: PeriodUnit,
  today: string,
  span: { first: string; last: string } | null,
  until: string | null
): PeriodTab[] => {
  const tabs = periodTabs(unit, today, span?.first ?? null).filter((tab) => {
    const { from, to } = periodRange(unit, tab, today, { from: null, to: null })
    if (tab === 0) {
      return from === null || until === null || from <= until
    }
    return (
      span !== null &&
      (tab === FUTURE
        ? (from ?? '') <= span.last
        : (to ?? '') >= span.first && (until === null || (from ?? '') <= until))
    )
  })
  return tabs.length > 0 ? tabs : [0]
}

/** One currency on the book's card, as text. */
export interface CurrencyLine {
  code: string
  left: string
  spent: string
  /** What there was to spend: opening + income; null when that is nothing, so no bar either. */
  total: string | null
  percent: string
  /** The bar's length, 0–100. */
  size: number
  isOver: boolean
}

export const currencyLines = (
  currencies: readonly BookLinkCurrency[],
  locale: string
): CurrencyLine[] =>
  currencies.map(({ code, minorUnit, opening, income, expense }) => {
    const total = opening + income
    const money = (minor: number) => formatAmount(minor, minorUnit, locale)
    const part = total > 0 ? expense / total : 0
    return {
      code,
      left: money(total - expense),
      spent: money(expense),
      total: total > 0 ? money(total) : null,
      percent: new Intl.NumberFormat(locale, {
        style: 'percent',
        maximumFractionDigits: 0,
      }).format(part),
      size: Math.min(part, 1) * 100,
      isOver: expense > total,
    }
  })

/** A currency's categories of one type with their share of its total, largest first. */
export const categoryBars = (
  { categories, minorUnit }: BookLinkCurrency,
  type: CategoryType,
  locale: string
): { total: string; rows: ShareBar[] } => {
  const ofType = categories.filter((category) => category.type === type)
  const total = ofType.reduce((sum, { amount }) => sum + amount, 0)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  return {
    total: formatAmount(total, minorUnit, locale),
    rows: ofType.map(({ name, icon, color, amount }) => ({
      name,
      icon,
      color: userColor(color),
      money: formatAmount(amount, minorUnit, locale),
      size: (amount / total) * 100,
      share: percent.format(amount / total),
    })),
  }
}

/**
 * Transactions by day, in the order given. A book of several currencies names each amount's;
 * `dayWord` may name a day ("วันนี้"), null = its weekday.
 */
export const dayCards = (
  rows: readonly BookLinkTransaction[],
  currencies: readonly BookLinkCurrency[],
  locale: string,
  dayWord: (day: string) => string | null
): DayCard[] => {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' })
  const monthYear = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
  const units = new Map(currencies.map(({ code, minorUnit }) => [code, minorUnit]))
  const money = (minor: number, code: string) => {
    const amount = formatAmount(minor, units.get(code) ?? 2, locale, true)
    return currencies.length > 1 ? `${amount} ${code}` : amount
  }
  const cardOf = (day: string, ofDay: BookLinkTransaction[]): DayCard => ({
    day,
    number: day.slice(8, 10),
    title: dayWord(day) ?? weekday.format(fromDay(day)),
    subtitle: monthYear.format(fromDay(day)),
    totals: currencies.flatMap(({ code }) => {
      const same = ofDay.filter((row) => row.currencyCode === code)
      const net = same.reduce((sum, row) => sum + signedAmount(row.amount, row.type), 0)
      return same.length > 0 ? [money(net, code)] : []
    }),
    rows: ofDay.map((row) => ({
      icon: row.icon,
      color: row.color,
      name: row.name,
      note: row.note,
      amount: money(signedAmount(row.amount, row.type), row.currencyCode),
      positive: row.type === 'income',
    })),
  })
  return [...new Set(rows.map((row) => row.occurredOn))].map((day) =>
    cardOf(
      day,
      rows.filter((row) => row.occurredOn === day)
    )
  )
}
