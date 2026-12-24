import { ConflictError, NotFoundError } from '@/core/error'
import { randomToken, sha256 } from '@/core/security'
import { LINKS_PER_USER } from '@/shared/consts'
import { BOOK_LINK_LIMITS as L, BOOK_LINK_MESSAGE, BookLinkErrorCode } from './book-link.const'
import type {
  BookLink,
  BookLinkView,
  CategoryTotal,
  CurrencyFigures,
  DayRange,
  DaySpan,
  LinkTransaction,
  LinkWallet,
  OpenedBook,
} from './book-link.entity'
import type { BookLinkRepository } from './book-link.repository'
import type { CreatedBookLink } from './book-link.type'

export interface BookLinkServiceDeps {
  bookLinkRepo: BookLinkRepository
  now?: () => number
}

const isShort = ({ first, last }: DaySpan) =>
  (Date.parse(last) - Date.parse(first)) / L.DAY_MS < L.SHORT_BOOK_DAYS

/** The days read, never outside those shown: what was left on another day isn't told either. */
const within = (wanted: DayRange, shown: DayRange): DayRange => {
  const clamp = (day: string): string => {
    const late = shown.from !== null && day < shown.from ? shown.from : day
    return shown.to !== null && late > shown.to ? shown.to : late
  }
  return {
    from: wanted.from === null ? shown.from : clamp(wanted.from),
    to: wanted.to === null ? shown.to : clamp(wanted.to),
  }
}

/** One entry per currency, in the order its first wallet comes. */
const figuresOf = (
  wallets: LinkWallet[],
  before: Map<string, number>[],
  totals: CategoryTotal[]
): CurrencyFigures[] => {
  const byCode = new Map<string, CurrencyFigures>()
  for (const { id, currencyCode: code, minorUnit, initialBalance } of wallets) {
    const figures = byCode.get(code) ?? {
      code,
      minorUnit,
      opening: 0,
      income: 0,
      expense: 0,
      categories: [],
    }
    figures.opening += before.reduce((sum, money) => sum + (money.get(id) ?? 0), initialBalance)
    byCode.set(code, figures)
  }
  for (const { currencyCode, ...category } of totals) {
    const figures = byCode.get(currencyCode)
    if (figures) {
      figures[category.type] += category.amount
      figures.categories.push(category)
    }
  }
  return [...byCode.values()]
}

/** Drops the oldest day when the limit cut it in half: its net would be wrong. */
const wholeDays = (rows: LinkTransaction[], total: number): LinkTransaction[] => {
  const last = rows.at(-1)?.occurredOn
  const whole = rows.filter((row) => row.occurredOn !== last)
  return rows.length < total && whole.length > 0 ? whole : rows
}

export const createBookLinkService = ({
  bookLinkRepo,
  now = () => Date.now(),
}: BookLinkServiceDeps) => {
  const checkWallets = async (bookId: string, walletIds: string[]) => {
    const open = await bookLinkRepo.openWallets(bookId, walletIds)
    if (open.length !== new Set(walletIds).size) {
      throw new ConflictError(BOOK_LINK_MESSAGE.WALLETS).withCode(BookLinkErrorCode.WALLETS)
    }
  }

  /** The token is answered this once: only its hash is kept. */
  const create = async (
    userId: string,
    bookId: string,
    view: BookLinkView,
    days: number
  ): Promise<CreatedBookLink> => {
    if (!(await bookLinkRepo.ownsBook(userId, bookId))) {
      throw new NotFoundError(BOOK_LINK_MESSAGE.BOOK_NOT_FOUND)
    }
    await checkWallets(bookId, view.walletIds)
    const at = now()
    await bookLinkRepo.removeExpired(userId, at)
    if ((await bookLinkRepo.countLive(userId, at)) >= LINKS_PER_USER) {
      throw new ConflictError(BOOK_LINK_MESSAGE.LIMIT).withCode(BookLinkErrorCode.LIMIT)
    }
    const token = randomToken()
    const expiresAt = at + days * L.DAY_MS
    const id = await bookLinkRepo.create({
      ...view,
      userId,
      bookId,
      tokenHash: sha256(token),
      createdAt: at,
      expiresAt,
    })
    return { id, token, createdAt: at, expiresAt }
  }

  const list = async (userId: string): Promise<BookLink[]> => bookLinkRepo.listLive(userId, now())

  const getById = async (userId: string, id: string): Promise<BookLink> => {
    const found = (await list(userId)).find((link) => link.id === id)
    if (!found) {
      throw new NotFoundError(BOOK_LINK_MESSAGE.NOT_FOUND)
    }
    return found
  }

  /** What it shows; the address and its last day stay. */
  const update = async (userId: string, id: string, view: BookLinkView): Promise<BookLink> => {
    const { bookId } = await getById(userId, id)
    await checkWallets(bookId, view.walletIds)
    await bookLinkRepo.update(userId, id, view, now())
    return getById(userId, id)
  }

  /** `days` from now, only while it still opens: an ended link stays ended. */
  const renew = async (userId: string, id: string, days: number): Promise<BookLink> => {
    const at = now()
    await bookLinkRepo.update(userId, id, { expiresAt: at + days * L.DAY_MS }, at)
    return getById(userId, id)
  }

  const remove = async (userId: string, id: string) => {
    if (!(await bookLinkRepo.remove(userId, id))) {
      throw new NotFoundError(BOOK_LINK_MESSAGE.NOT_FOUND)
    }
  }

  /**
   * The book as it is now, on the days asked for. Wallets deleted or archived since are left out,
   * nothing before `showFrom` is told apart from the opening, and nothing after `showTo` at all.
   */
  const open = async (
    token: string,
    wanted: DayRange,
    wholeIfShort = false
  ): Promise<OpenedBook> => {
    const at = now()
    const link = await bookLinkRepo.findLive(sha256(token), at)
    const wallets = link ? await bookLinkRepo.openWallets(link.bookId, link.walletIds) : []
    if (!link || wallets.length === 0) {
      throw new NotFoundError(BOOK_LINK_MESSAGE.NOT_FOUND)
    }
    const ids = wallets.map((wallet) => wallet.id)
    const shown = { from: link.showFrom, to: link.showTo }
    const span = await bookLinkRepo.daySpan(ids, shown)
    // An owner who picked the last day picked the days to look at.
    const whole = wholeIfShort && (link.showTo !== null || (span !== null && isShort(span)))
    const asked = whole ? { from: null, to: null } : wanted
    const range = within(asked, shown)
    const [moved, before, totals, changedAt, count, newest] = await Promise.all([
      bookLinkRepo.otherMoney(ids, range.to),
      range.from === null ? new Map<string, number>() : bookLinkRepo.netBefore(ids, range.from),
      bookLinkRepo.categoryTotals(ids, range),
      bookLinkRepo.lastChange(ids),
      link.showTransactions ? bookLinkRepo.countTransactions(ids, range) : 0,
      link.showTransactions ? bookLinkRepo.newestTransactions(ids, range, L.ROWS_MAX) : [],
    ])
    return {
      book: link.book,
      currencies: figuresOf(wallets, [moved, before], totals),
      transactions: link.showTransactions
        ? {
            count,
            rows: wholeDays(newest, count).map((row) =>
              link.showNotes ? row : { ...row, note: '' }
            ),
          }
        : null,
      showNotes: link.showNotes,
      span,
      showTo: link.showTo,
      range: asked,
      // Devices stamp their own writes, and a clock may run ahead.
      updatedAt: Math.min(changedAt, at),
      expiresAt: link.expiresAt,
    }
  }

  return { create, list, update, renew, remove, open }
}

export type BookLinkService = ReturnType<typeof createBookLinkService>
