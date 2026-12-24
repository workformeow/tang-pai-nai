import type { CategoryType } from '@/core/category'
import type { FUTURE, PeriodUnit } from '@/core/transaction'

/** A category's or a transaction's look. */
interface Badge {
  name: string
  icon: string
  color: string
}

/** The chosen period, for naming it; "อนาคต" is a tab of every unit. */
export interface SharedPeriod {
  unit: PeriodUnit | typeof FUTURE
  from: string
  to: string
}

export interface SharedTransaction extends Badge {
  occurredOn: string
  /** Minor units, never negative: the report's `type` gives the sign. */
  amount: number
  note: string
}

/**
 * A category report as it leaves the device: in a link, and what a picture is drawn from. Figures,
 * not text, so a reader picks the language. Never the share of all spending or the change from the
 * period before, from which the owner's whole spending could be worked out.
 */
export interface SharedReport extends Badge {
  type: CategoryType
  /** The parent's own money only, without its sub-categories. */
  directOnly: boolean
  period: SharedPeriod
  currencyCode: string
  minorUnit: number
  total: number
  shares: (Badge & { amount: number })[] | null
  /** Null when the owner didn't choose to show them; `count` may be more than the rows. */
  transactions: { count: number; rows: SharedTransaction[] } | null
}

export interface CreatedReportLink {
  id: string
  /** Answered once: the server keeps only its hash. */
  token: string
  createdAt: number
  expiresAt: number
}

/** A link in its owner's list. */
export interface ReportLink {
  id: string
  name: string
  period: SharedPeriod
  withTransactions: boolean
  createdAt: number
  expiresAt: number
}

/** What a link opens. */
export interface OpenedReport {
  report: SharedReport
  createdAt: number
  expiresAt: number
}
