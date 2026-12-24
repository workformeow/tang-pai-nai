/** A category's or a transaction's look. Colours are `#rrggbb`. */
interface Badge {
  name: string
  icon: string
  color: string
}

/** The report as its owner's device sent it: figures, not text, so a reader picks the language. */
export interface SharedReport extends Badge {
  type: 'income' | 'expense'
  /** The parent's own money only, without its sub-categories. */
  directOnly: boolean
  period: { unit: string; from: string; to: string }
  currencyCode: string
  minorUnit: number
  /** Minor units, never negative: `type` gives the sign. */
  total: number
  shares: (Badge & { amount: number })[] | null
  /** Null unless the owner chose to show them; `count` may be more than the rows sent. */
  transactions: {
    count: number
    rows: (Badge & { occurredOn: string; amount: number; note: string })[]
  } | null
}

export interface NewReportLink {
  userId: string
  tokenHash: string
  content: SharedReport
  createdAt: number
  expiresAt: number
}

/** A link in its owner's list. */
export interface ReportLink {
  id: string
  name: string
  period: SharedReport['period']
  withTransactions: boolean
  createdAt: number
  expiresAt: number
}

/** What the link opens. Nothing here says who shared it. */
export interface OpenedReport {
  report: SharedReport
  createdAt: number
  expiresAt: number
}
