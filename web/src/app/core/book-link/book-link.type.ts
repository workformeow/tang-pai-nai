import type { CategoryType } from '@/core/category'
import type { DayRange } from '@/core/transaction'

/** A book's, category's or transaction's look. */
interface Badge {
  name: string
  icon: string
  color: string
}

/** What a link shows; it may change while the address stays the same. */
export interface BookLinkView {
  walletIds: string[]
  showTransactions: boolean
  showNotes: boolean
  /** The first day it shows (`YYYY-MM-DD`), null = all of the book. */
  showFrom: string | null
  /** The last day it shows, null = no end. */
  showTo: string | null
}

export interface NewBookLink extends BookLinkView {
  bookId: string
  days: number
}

export interface CreatedBookLink {
  id: string
  /** Answered once: the server keeps only its hash. */
  token: string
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

export interface BookLinkCategory extends Badge {
  type: CategoryType
  /** Minor units, never negative. */
  amount: number
}

/** One currency's figures: opening + income − expense = what is left. */
export interface BookLinkCurrency {
  code: string
  minorUnit: number
  /** What there was before the days shown, transfers and debts folded in; may be negative. */
  opening: number
  income: number
  expense: number
  categories: BookLinkCategory[]
}

export interface BookLinkTransaction extends Badge {
  type: CategoryType
  currencyCode: string
  occurredOn: string
  amount: number
  /** `''` when the owner doesn't show notes. */
  note: string
}

/** What a link opens: the book as it is now. */
export interface OpenedBook {
  book: Badge
  currencies: BookLinkCurrency[]
  /** Null when the owner doesn't show them; `count` may be more than the rows. */
  transactions: { count: number; rows: BookLinkTransaction[] } | null
  showNotes: boolean
  /** The first and the last day there are to choose from; null when there are no transactions. */
  span: { first: string; last: string } | null
  /** The last day the owner shows; null = no end. */
  showTo: string | null
  /** The days these figures cover; both null = all of them. */
  range: DayRange
  updatedAt: number
  expiresAt: number
}
