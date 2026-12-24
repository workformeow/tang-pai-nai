import { LINKS_PER_USER } from '@/shared/consts'

const DAY_MS = 24 * 60 * 60_000

export const REPORT_LINK_LIMITS = {
  DAY_MS,
  /** How long a link may last, in days. */
  DAYS: [1, 7, 30],
  /** Live links per user, book links included. */
  PER_USER: LINKS_PER_USER,
  /** Transactions and sub-categories in one report. */
  ROWS_MAX: 500,
  SHARES_MAX: 500,
  /** "หมวด › หมวดย่อย": two category names and the arrow. */
  NAME_MAX: 100,
  ICON_MAX: 40,
  NOTE_MAX: 500,
  AMOUNT_MAX: 1_000_000_000_000_000,
} as const

/** The body of a report with `ROWS_MAX` rows; every other route keeps Express's 100 kB. */
export const REPORT_LINK_BODY_LIMIT = '1mb'

/** `code` beside `message` in error responses, for the web app to pick its text. */
export enum ReportLinkErrorCode {
  LIMIT = 'REPORT_LINK_LIMIT',
}

export const REPORT_LINK_MESSAGE = {
  LIMIT: `At most ${REPORT_LINK_LIMITS.PER_USER} links can be open at a time`,
  // One answer for expired, cancelled and never existed: a stranger learns nothing from it.
  NOT_FOUND: 'This link is no longer available',
} as const
