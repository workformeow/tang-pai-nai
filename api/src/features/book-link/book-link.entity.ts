/** A book's, category's or transaction's look. Colours are `#rrggbb`. */
export interface Badge {
  name: string
  icon: string
  color: string
}

/** What a link shows; its owner may change it while the address stays the same. */
export interface BookLinkView {
  walletIds: string[]
  showTransactions: boolean
  showNotes: boolean
  /** The first day it shows (`YYYY-MM-DD`), null = all of the book. */
  showFrom: string | null
  /** The last day it shows, null = no end. */
  showTo: string | null
}

/** Days to read, both ends included; null = no limit on that side. */
export interface DayRange {
  from: string | null
  to: string | null
}

/** The first and the last day with transactions. */
export interface DaySpan {
  first: string
  last: string
}

export interface NewBookLink extends BookLinkView {
  userId: string
  bookId: string
  tokenHash: string
  createdAt: number
  expiresAt: number
}

/** A link in its owner's list. */
export interface BookLink extends BookLinkView {
  id: string
  bookId: string
  bookName: string
  createdAt: number
  expiresAt: number
}

/** A stored link on a live book, with what opening it needs. */
export interface OpenableLink extends BookLinkView {
  bookId: string
  book: Badge
  expiresAt: number
}

export interface LinkWallet {
  id: string
  currencyCode: string
  minorUnit: number
  initialBalance: number
}

export type MoneyType = 'income' | 'expense'

/** A top-level category's money in one currency, its sub-categories included. */
export interface CategoryTotal extends Badge {
  currencyCode: string
  type: MoneyType
  /** Minor units, never negative: `type` gives the sign. */
  amount: number
}

export interface LinkTransaction extends Badge {
  type: MoneyType
  currencyCode: string
  occurredOn: string
  amount: number
  note: string
}

/** One currency's figures: opening + income − expense = what is left. */
export interface CurrencyFigures {
  code: string
  minorUnit: number
  /**
   * What there was before the days shown, with transfers and debts folded in; may be negative.
   */
  opening: number
  income: number
  expense: number
  categories: (Badge & { type: MoneyType; amount: number })[]
}

/** What the link opens. Nothing here says whose book it is or names a wallet. */
export interface OpenedBook {
  book: Badge
  /** In the owner's wallet order. */
  currencies: CurrencyFigures[]
  /** Null when the owner doesn't show them; `count` may be more than the rows sent. */
  transactions: { count: number; rows: LinkTransaction[] } | null
  showNotes: boolean
  /** The days there are to choose from; null when there are no transactions. */
  span: DaySpan | null
  /** The last day the owner shows; null = no end. */
  showTo: string | null
  /** The days these figures cover, as asked for or, for a short book, all of them. */
  range: DayRange
  /** When the money shown last changed. */
  updatedAt: number
  expiresAt: number
}
