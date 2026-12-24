import { computed, inject } from '@angular/core'
import { TranslocoService } from '@jsverse/transloco'
import { LanguageService } from '@/core/i18n'
import { ReportService } from '@/core/report'
import type { ReportSummary } from '@/core/report'
import { FUTURE, PeriodService } from '@/core/transaction'
import type { PeriodUnit } from '@/core/transaction'
import type { Wallet } from '@/core/wallet'
import { formatAmount, fromDay } from '@/shared/utils'

/** `dd/mm/yyyy`, as the period chips write dates (ค.ศ.). */
const dmy = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`

/**
 * A period by name, not by distance (`ต.ค. 2026`, `Q3 2026`, `2026`, `01/10/2026 – 15/10/2026`),
 * for the summary's heading and a category's share line.
 * e.g. (the app's Thai locale) `periodName('month', { from: '2026-10-01', to: '2026-10-31' }, locale)` →
 * `'ต.ค. 2026'`; `'quarter'` from `'2026-07-01'` → `'Q3 2026'`; `'custom'` 1–15 Oct →
 * `'01/10/2026 – 15/10/2026'`
 */
export const periodName = (
  unit: PeriodUnit,
  range: { from: string; to: string },
  locale: string
): string => {
  const date = fromDay(range.from)
  switch (unit) {
    case 'month':
      return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' }).format(date)
    case 'quarter':
      return `Q${Math.floor(date.getMonth() / 3) + 1} ${date.getFullYear()}`
    case 'year':
      return String(date.getFullYear())
    case 'day':
      return dmy(range.from)
    default:
      return `${dmy(range.from)} – ${dmy(range.to)}`
  }
}

/**
 * A share of a whole as a rounded percentage (display only; the amounts stay exact).
 * e.g. `sharePercent(1, 3, locale)` → `'33.3%'`, `sharePercent(5, 0, locale)` → `'0%'`
 */
export const sharePercent = (part: number, whole: number, locale: string): string =>
  new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(
    whole > 0 ? part / whole : 0
  )

/** One balance at both ends of the period (rule 9), named by a translation key. */
export interface BalanceLine {
  label: string
  start: number
  end: number
  /** What a card owes at the end: in the expense colour. */
  owes: boolean
}

/**
 * The balances under the summary, in the words of the Finance and Transactions tabs. On
 * "ทุกกระเป๋า" (`wallet` null) ยอดรวม, then หลังหักหนี้บัตร only when the cards aren't at 0 at either
 * end; one wallet: ยอดเงิน; one card: ค้างจ่าย, or ยอดเงิน when it was paid more than it owed.
 * e.g. `{ start: 379, end: 350, cardStart: -63, cardEnd: -120 }` → ยอดรวม 442 › 470,
 * หลังหักหนี้บัตร 379 › 350
 */
export const balanceLines = (
  {
    start,
    end,
    cardStart,
    cardEnd,
  }: Pick<ReportSummary, 'start' | 'end' | 'cardStart' | 'cardEnd'>,
  wallet: Pick<Wallet, 'isCreditCard'> | null
): BalanceLine[] => {
  if (wallet?.isCreditCard && start <= 0 && end <= 0) {
    // `0 - x`: never -0, which would read "-0.00".
    return [{ label: 'wallets.owed', start: 0 - start, end: 0 - end, owes: end < 0 }]
  }
  if (wallet) {
    return [{ label: 'transactions.balance', start, end, owes: false }]
  }
  const total = {
    label: 'wallets.total',
    start: start - cardStart,
    end: end - cardEnd,
    owes: false,
  }
  return cardStart === 0 && cardEnd === 0
    ? [total]
    : [total, { label: 'reports.afterCards', start, end, owes: false }]
}

/**
 * The period's name and the money formatting every report page shares (call in an injection
 * context). The chips and the swipe are `PeriodService`'s, shared with the Transactions tab.
 */
export const reportView = () => {
  const reportService = inject(ReportService)
  const periodService = inject(PeriodService)
  const languageService = inject(LanguageService)
  const transloco = inject(TranslocoService)

  return {
    /** The chosen period by name; "อนาคต" and "ทั้งหมด" by their chip's word. */
    period: computed(() => {
      languageService.language()
      const unit = periodService.unit()
      if (periodService.tab() === FUTURE || unit === 'all') {
        return transloco.translate(
          unit === 'all' ? 'transactions.period.all' : 'transactions.period.future'
        )
      }
      return periodName(unit, reportService.range(), languageService.locale())
    }),
    /** Signed figures without the symbol (one currency in view, as the Transactions tab). */
    amount: (minor: number, signed = true) =>
      formatAmount(minor, reportService.minorUnit(), languageService.locale(), signed),
  }
}
