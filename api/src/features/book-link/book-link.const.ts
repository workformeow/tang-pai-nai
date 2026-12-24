import { LINKS_PER_USER } from '@/shared/consts'

const DAY_MS = 24 * 60 * 60_000

export const BOOK_LINK_LIMITS = {
  DAY_MS,
  /** How long a link may last, in days, from when it is made or renewed. */
  DAYS: [1, 7, 30],
  WALLETS_MAX: 200,
  /** A book whose transactions fit in this many days may open whole. */
  SHORT_BOOK_DAYS: 31,
  /** Transactions one opening answers, the newest. */
  ROWS_MAX: 500,
} as const

/** `code` beside `message` in error responses, for the web app to pick its text. */
export enum BookLinkErrorCode {
  LIMIT = 'BOOK_LINK_LIMIT',
  WALLETS = 'BOOK_LINK_WALLETS_INVALID',
}

export const BOOK_LINK_MESSAGE = {
  LIMIT: `At most ${LINKS_PER_USER} links can be open at a time`,
  WALLETS: 'Some of these wallets can no longer be shared',
  // One answer for expired, cancelled and never existed: a stranger learns nothing from it.
  NOT_FOUND: 'Link',
  BOOK_NOT_FOUND: 'Book',
} as const
