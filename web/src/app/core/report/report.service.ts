import { computed, DOCUMENT, inject, Service, signal } from '@angular/core'
import { BookService } from '@/core/book'
import { CATEGORY_TABLE } from '@/core/category'
import type { CategoryType } from '@/core/category'
import { OfflineService } from '@/core/offline'
import type { LocalDatabase, SqlValue } from '@/core/offline'
import {
  closedRange,
  FUTURE,
  periodRange,
  PeriodService,
  TAG_NONE,
  tagFilterSql,
  TRANSACTION_TABLE,
  TransactionService,
  TRANSFER_TABLE,
} from '@/core/transaction'
import {
  DEBT_ENTRY_SIGN_SQL,
  DEBT_ENTRY_TABLE,
  DEBT_TABLE,
  WALLET_TABLE,
  WalletService,
} from '@/core/wallet'
import { addDays, addMonths, fromDay } from '@/shared/utils'
import { TREND_STEP_MONTHS } from './report.type'
import type {
  CategoryShare,
  NetShare,
  ReportSummary,
  ReportView,
  Trend,
  TrendPoint,
  TrendStep,
} from './report.type'

const REPORT_VIEWS: readonly ReportView[] = ['income', 'expense', 'net']

/** A category name folded for pairing. e.g. `netKey(' อาหาร ')` → `'อาหาร'`, `netKey('Food')` → `'food'` */
export const netKey = (name: string): string => name.trim().toLocaleLowerCase()

/**
 * Income and expense shares paired by name into net rows, furthest from 0 first.
 * e.g. food −3000 and food +1000 → one row `{ net: -2000, categoryId: <the expense's> }`
 */
export const netShares = (
  income: readonly CategoryShare[],
  expense: readonly CategoryShare[]
): NetShare[] => {
  const pairs = new Map<string, { income?: CategoryShare; expense?: CategoryShare }>()
  for (const share of [...expense, ...income]) {
    const key = netKey(share.name)
    pairs.set(key, { ...pairs.get(key), [share.type]: share })
  }
  return [...pairs.entries()]
    .map(([key, pair]) => {
      const inAmount = pair.income?.amount ?? 0
      const outAmount = pair.expense?.amount ?? 0
      const lead = (inAmount > outAmount ? pair.income : pair.expense) ?? pair.income
      return {
        key,
        name: lead?.name ?? '',
        icon: lead?.icon ?? '',
        color: lead?.color ?? '',
        income: inAmount,
        expense: outAmount,
        net: inAmount - outAmount,
        categoryId: lead?.id ?? '',
      }
    })
    .filter((row) => row.net !== 0)
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net) || a.name.localeCompare(b.name))
}

/** A period with both ends (`closedRange`). */
interface FullRange {
  from: string
  to: string
}

/** A currency's balance (rule 9): every wallet in view, and the credit cards among them. */
interface Balance {
  all: number
  cards: number
}

/** Days from `from` to `to`, both counted. */
const dayCount = (from: string, to: string): number =>
  Math.round((fromDay(to).getTime() - fromDay(from).getTime()) / 86_400_000) + 1

/** Calendar months `from` to `to` touch, both counted. */
const monthCount = (from: string, to: string): number => {
  const [fromYear, fromMonth] = from.split('-').map(Number)
  const [toYear, toMonth] = to.split('-').map(Number)
  return (toYear - fromYear) * 12 + (toMonth - fromMonth) + 1
}

/** The first day of the month, quarter or year holding `day`. */
const stepStart = (day: string, step: TrendStep): string => {
  const [year, month] = day.split('-').map(Number)
  const size = TREND_STEP_MONTHS[step]
  const first = Math.floor((month - 1) / size) * size + 1
  return `${String(year).padStart(4, '0')}-${String(first).padStart(2, '0')}-01`
}

/**
 * The Reports tab (docs/features/report.md): the Transactions tab's period (`PeriodService`,
 * Q2) and chosen wallet (Q3), and every figure as one aggregate over the local database
 * (Volume). Nothing here writes.
 */
@Service()
export class ReportService {
  private offlineService = inject(OfflineService)
  private bookService = inject(BookService)
  private walletService = inject(WalletService)
  private transactionService = inject(TransactionService)
  private periodService = inject(PeriodService)

  private window = inject(DOCUMENT).defaultView
  private readonly STORAGE_KEY = 'tpn-report-view'

  /**
   * What the breakdown shows: รายรับ, รายจ่าย or สุทธิ (the switch on the breakdown card). A
   * device setting like the theme: the last choice is kept in localStorage, รายจ่าย at first.
   */
  view = signal<ReportView>(this.readView())
  /** The currency chosen for the trend and breakdown (Q6); null = the first in view. */
  chosenCurrency = signal<string | null>(null)
  /**
   * The tag filter (tag.md → Reports, R1): tag ids (a row with any of them counts), `[TAG_NONE]`
   * for rows with no tag, or empty for all. Kept while the app is open, like the period.
   */
  tagFilter = signal<readonly string[]>([])

  today = this.periodService.today
  /** The book's live tags (the filter sheet). */
  tagOptions = computed(() => this.transactionService.tagOptions(this.bookService.current()?.id))
  /** The filter's live tags of the book (or `[TAG_NONE]`); empty = no filter. */
  activeTags = computed<readonly string[]>(() => {
    const tags = this.tagFilter()
    if (tags.includes(TAG_NONE)) {
      return [TAG_NONE]
    }
    const live = new Set(this.tagOptions().map((option) => option.id))
    return tags.filter((tag) => live.has(tag))
  })

  /** "ทุกกระเป๋า" or the wallet chosen on either tab (Q3). */
  walletIds = this.transactionService.viewWalletIds
  /** The chosen wallet, null on "ทุกกระเป๋า". */
  viewWallet = this.transactionService.viewWallet

  /** The tabs' "ทุกกระเป๋า": out of the total left out, credit cards kept. */
  private countedWallets = computed(() =>
    this.walletService.wallets().filter((wallet) => !wallet.excludeFromTotal || wallet.isCreditCard)
  )
  /** "ทุกกระเป๋า" whatever the tabs chose: the all-currencies page's scope (#24). */
  allWalletIds = computed(() => this.countedWallets().map((wallet) => wallet.id))
  /** Open counted wallets per currency (the all-currencies page's "n กระเป๋า"). */
  walletCounts = computed(() => {
    const counts = new Map<string, number>()
    for (const wallet of this.countedWallets()) {
      if (!wallet.isArchived) {
        counts.set(wallet.currencyCode, (counts.get(wallet.currencyCode) ?? 0) + 1)
      }
    }
    return counts
  })
  /** The counted wallets hold more than one currency: the "ทุกสกุล ›" link (#24). */
  manyCurrencies = computed(
    () => new Set(this.countedWallets().map((wallet) => wallet.currencyCode)).size > 1
  )

  /** The chosen period with both ends: "ทั้งหมด" and "อนาคต" run to the book's last row. */
  range = computed<FullRange>(() =>
    closedRange(
      this.periodService.range(),
      this.today(),
      this.periodService.firstDay(),
      this.periodService.lastDay()
    )
  )
  /**
   * The period before the chosen one, same length (E4); null when there is none to compare
   * with ("ทั้งหมด", or a period after today).
   */
  previousRange = computed<FullRange | null>(() => {
    const unit = this.periodService.unit()
    const tab = this.periodService.tab()
    const range = this.range()
    if (unit === 'all' || tab === FUTURE || range.from > this.today()) {
      return null
    }
    if (unit !== 'custom' && typeof tab === 'number') {
      const before = periodRange(unit, tab - 1, this.today(), this.periodService.range())
      return { from: before.from ?? range.from, to: before.to ?? range.from }
    }
    const days = dayCount(range.from, range.to)
    return { from: addDays(range.from, -days), to: addDays(range.from, -1) }
  })

  /** One card per currency, in currency order (rules 1, 9–11). */
  summaries = computed<ReportSummary[]>(() => this.summarize(this.range(), this.walletIds()))
  /** Every currency of the period over every counted wallet (the all-currencies page, #24). */
  overview = computed<ReportSummary[]>(() => this.summarize(this.range(), this.allWalletIds()))
  /**
   * Whether the period has anything to show (else the empty state): money in or out, rows left
   * out, or transfers that moved the balances (a savings wallet).
   */
  hasData = computed(() =>
    this.summaries().some(
      (line) =>
        line.income > 0 ||
        line.expense > 0 ||
        line.excludedCount > 0 ||
        line.transfer !== 0 ||
        line.debt !== 0
    )
  )
  currencies = computed(() => this.summaries().map((line) => line.currencyCode))
  currencyCode = computed(() => {
    const codes = this.currencies()
    const chosen = this.chosenCurrency()
    return chosen && codes.includes(chosen) ? chosen : (codes.at(0) ?? null)
  })
  minorUnit = computed(() => this.walletService.minorUnit(this.currencyCode() ?? ''))
  /** The chosen type's breakdown; empty while the view is สุทธิ. */
  breakdown = computed(() => {
    const code = this.currencyCode()
    const view = this.view()
    return code && view !== 'net' ? this.byCategory(this.range(), this.walletIds(), view, code) : []
  })
  /** The สุทธิ view: income and expense paired by category name (`netShares`). */
  netBreakdown = computed<NetShare[]>(() => {
    const code = this.currencyCode()
    if (!code || this.view() !== 'net') {
      return []
    }
    const range = this.range()
    const walletIds = this.walletIds()
    return netShares(
      this.byCategory(range, walletIds, 'income', code),
      this.byCategory(range, walletIds, 'expense', code)
    )
  })
  /**
   * Rule 7: the chosen period split into its months (quarters, years for a long range); none for
   * a day or a week, even one across two months.
   */
  trend = computed<Trend | null>(() => {
    const code = this.currencyCode()
    const { from, to } = this.range()
    const months = monthCount(from, to)
    const unit = this.periodService.unit()
    if (!code || months <= 1 || unit === 'day' || unit === 'week') {
      return null
    }
    const step: TrendStep = months <= 12 ? 'month' : months <= 36 ? 'quarter' : 'year'
    const points: TrendPoint[] = []
    for (let start = stepStart(from, step); start <= to;) {
      const next = addMonths(start, TREND_STEP_MONTHS[step])
      const end = addDays(next, -1)
      points.push({
        from: start < from ? from : start,
        to: end > to ? to : end,
        income: 0,
        expense: 0,
      })
      start = next
    }
    return { step, points: this.bucket(points, this.walletIds(), code) }
  })

  /**
   * The breakdown (rules 4–6): top-level categories of `type` with their sub-categories' money
   * folded in, largest first; with `parentId`, that parent's sub-categories plus the money on
   * the parent itself as a `direct` row (Q4).
   */
  byCategory(
    range: FullRange,
    walletIds: readonly string[],
    type: CategoryType,
    currencyCode: string,
    parentId: string | null = null
  ): CategoryShare[] {
    const where = this.where(range, walletIds)
    if (!where) {
      return []
    }
    const key = parentId ? 'c.id' : 'coalesce(c.parent_id, c.id)'
    const params: SqlValue[] = [...where.params, type, currencyCode]
    let scope = ''
    if (parentId) {
      scope = 'AND (c.id = ? OR c.parent_id = ?)'
      params.push(parentId, parentId)
    }
    const rows = this.read(
      (db) =>
        db.selectObjects(
          `SELECT s.id, s.total, s.n, s.children, k.name, k.icon, k.color, k.is_hidden
           FROM (
             SELECT ${key} AS id, sum(t.amount) AS total, count(*) AS n,
               count(DISTINCT CASE WHEN c.parent_id IS NOT NULL THEN c.id END) AS children
             FROM ${TRANSACTION_TABLE} t
             JOIN ${CATEGORY_TABLE} c ON c.id = t.category_id
             JOIN ${WALLET_TABLE} w ON w.id = t.wallet_id
             WHERE ${where.sql} AND t.exclude_from_report = 0 AND c.type = ?
               AND w.currency_code = ? ${scope}
             GROUP BY 1
           ) s
           LEFT JOIN ${CATEGORY_TABLE} k ON k.id = s.id
           ORDER BY s.total DESC, k.sort_order, k.name`,
          params
        ),
      []
    )
    return rows.map((row) => {
      const id = String(row['id'])
      return {
        id,
        name: String(row['name'] ?? ''),
        icon: String(row['icon'] ?? ''),
        color: String(row['color'] ?? ''),
        type,
        amount: Number(row['total']),
        count: Number(row['n']),
        isHidden: row['is_hidden'] === 1,
        childCount: parentId ? 0 : Number(row['children']),
        direct: id === parentId,
      }
    })
  }

  /** Σ amount of counted rows on `categoryIds` (a category page's total and E4). */
  categoryTotal(
    range: FullRange,
    walletIds: readonly string[],
    categoryIds: readonly string[],
    currencyCode: string
  ): number {
    const where = this.where(range, walletIds)
    if (!where || categoryIds.length === 0) {
      return 0
    }
    return this.read(
      (db) =>
        Number(
          db.selectValue(
            `SELECT coalesce(sum(t.amount), 0)
             FROM ${TRANSACTION_TABLE} t JOIN ${WALLET_TABLE} w ON w.id = t.wallet_id
             WHERE ${where.sql} AND t.exclude_from_report = 0 AND w.currency_code = ?
               AND t.category_id IN (${categoryIds.map(() => '?').join(', ')})`,
            [...where.params, currencyCode, ...categoryIds]
          ) ?? 0
        ),
      0
    )
  }

  /** The type total of the breakdown (the base of every share). */
  typeTotal(
    range: FullRange,
    walletIds: readonly string[],
    type: CategoryType,
    currencyCode: string
  ): number {
    const line = this.summarize(range, walletIds).find((item) => item.currencyCode === currencyCode)
    return line ? (type === 'income' ? line.income : line.expense) : 0
  }

  /** Chooses what the breakdown shows and keeps it for the next visit. */
  setView(view: ReportView): void {
    this.view.set(view)
    try {
      this.window?.localStorage.setItem(this.STORAGE_KEY, view)
    } catch {
      // A blocked storage only forgets the choice.
    }
  }

  private readView(): ReportView {
    try {
      const saved = this.window?.localStorage.getItem(this.STORAGE_KEY)
      return REPORT_VIEWS.find((view) => view === saved) ?? 'expense'
    } catch {
      return 'expense'
    }
  }

  private summarize(range: FullRange, walletIds: readonly string[]): ReportSummary[] {
    const tags = this.activeTags()
    const base = this.transactionService.summary(range, walletIds, { tags })
    const where = this.where(range, walletIds)
    if (!where) {
      return []
    }
    const excluded = new Map<string, { count: number; sum: number }>()
    for (const row of this.read(
      (db) =>
        db.selectObjects(
          `SELECT w.currency_code AS currency, count(*) AS n,
             sum(CASE WHEN c.type = 'income' THEN t.amount ELSE -t.amount END) AS total
           FROM ${TRANSACTION_TABLE} t
           JOIN ${CATEGORY_TABLE} c ON c.id = t.category_id
           JOIN ${WALLET_TABLE} w ON w.id = t.wallet_id
           WHERE ${where.sql} AND t.exclude_from_report = 1
           GROUP BY w.currency_code`,
          where.params
        ),
      []
    )) {
      excluded.set(String(row['currency']), { count: Number(row['n']), sum: Number(row['total']) })
    }
    const lines = new Map(base.map((line) => [line.currencyCode, line]))
    for (const code of excluded.keys()) {
      if (!lines.has(code)) {
        lines.set(code, {
          currencyCode: code,
          minorUnit: this.walletService.minorUnit(code),
          income: 0,
          expense: 0,
          net: 0,
          transfer: 0,
          debt: 0,
          cardExpense: 0,
        })
      }
    }
    const start = this.balancesAt(addDays(range.from, -1), walletIds)
    const end = this.balancesAt(range.to, walletIds)
    // Rule 10: up to today in the current period.
    const today = this.today()
    const last = range.from <= today && today < range.to ? today : range.to
    const days = dayCount(range.from, last)
    return [...lines.values()]
      .sort((a, b) => this.walletService.compareCurrency(a.currencyCode, b.currencyCode))
      .map((line) => {
        const left = excluded.get(line.currencyCode) ?? { count: 0, sum: 0 }
        return {
          currencyCode: line.currencyCode,
          minorUnit: line.minorUnit,
          income: line.income,
          expense: line.expense,
          net: line.net,
          // A tag filter (tag.md → Reports): transfers and debts carry no tag.
          transfer: tags.length > 0 ? 0 : line.transfer,
          debt: tags.length > 0 ? 0 : line.debt,
          excludedCount: left.count,
          excluded: left.sum,
          start: start.get(line.currencyCode)?.all ?? 0,
          end: end.get(line.currencyCode)?.all ?? 0,
          cardStart: start.get(line.currencyCode)?.cards ?? 0,
          cardEnd: end.get(line.currencyCode)?.cards ?? 0,
          // Rounded half up to the minor unit, in integers; none for a period still to come.
          perDay:
            dayCount(range.from, range.to) > 1 && range.from <= today
              ? Math.floor((2 * line.expense + days) / (2 * days))
              : null,
        }
      })
  }

  /**
   * Rule 9: the wallets' balance per currency at the end of `day` (transaction rule 12:
   * `initialBalance`, every live transaction, transfers in − out), one aggregate; `cards` is the
   * credit cards' part of it.
   */
  private balancesAt(day: string, walletIds: readonly string[]): Map<string, Balance> {
    const sums = new Map<string, Balance>()
    const bookId = this.bookService.current()?.id
    if (!bookId || walletIds.length === 0) {
      return sums
    }
    const add = (code: string, amount: number, isCard: boolean) => {
      const sum = sums.get(code) ?? { all: 0, cards: 0 }
      sums.set(code, { all: sum.all + amount, cards: sum.cards + (isCard ? amount : 0) })
    }
    const inWallets = walletIds.map(() => '?').join(', ')
    const ids = new Set(walletIds)
    for (const wallet of this.walletService.wallets()) {
      if (ids.has(wallet.id)) {
        add(wallet.currencyCode, wallet.initialBalance, wallet.isCreditCard)
      }
    }
    const rows = this.read(
      (db) =>
        db.selectObjects(
          `SELECT w.currency_code AS currency, w.is_credit_card AS card, sum(x.amount) AS total
           FROM (
             SELECT t.wallet_id AS wallet_id,
               CASE WHEN c.type = 'income' THEN t.amount ELSE -t.amount END AS amount
             FROM ${TRANSACTION_TABLE} t JOIN ${CATEGORY_TABLE} c ON c.id = t.category_id
             WHERE t.book_id = ? AND t.deleted_at IS NULL AND t.occurred_on <= ?
               AND t.wallet_id IN (${inWallets})
             UNION ALL
             SELECT from_wallet_id, -amount FROM ${TRANSFER_TABLE}
             WHERE book_id = ? AND deleted_at IS NULL AND occurred_on <= ?
               AND from_wallet_id IN (${inWallets})
             UNION ALL
             SELECT to_wallet_id, amount FROM ${TRANSFER_TABLE}
             WHERE book_id = ? AND deleted_at IS NULL AND occurred_on <= ?
               AND to_wallet_id IN (${inWallets})
             UNION ALL
             SELECT e.wallet_id, ${DEBT_ENTRY_SIGN_SQL}
             FROM ${DEBT_ENTRY_TABLE} e JOIN ${DEBT_TABLE} d ON d.id = e.debt_id
             WHERE e.book_id = ? AND e.deleted_at IS NULL AND e.occurred_on <= ?
               AND e.wallet_id IN (${inWallets})
           ) x
           JOIN ${WALLET_TABLE} w ON w.id = x.wallet_id
           GROUP BY w.currency_code, w.is_credit_card`,
          [
            ...[bookId, day, ...walletIds],
            ...[bookId, day, ...walletIds],
            ...[bookId, day, ...walletIds],
            ...[bookId, day, ...walletIds],
          ]
        ),
      []
    )
    for (const row of rows) {
      add(String(row['currency']), Number(row['total']), Number(row['card']) === 1)
    }
    return sums
  }

  /** Rule 7: income and expense of each point's days, in one aggregate. */
  private bucket(
    points: TrendPoint[],
    walletIds: readonly string[],
    currencyCode: string
  ): TrendPoint[] {
    const first = points.at(0)
    const last = points.at(-1)
    const where = first && last ? this.where({ from: first.from, to: last.to }, walletIds) : null
    if (!where) {
      return points
    }
    const cases = points.map((_, i) => `WHEN t.occurred_on <= ? THEN ${i}`).join(' ')
    const rows = this.read(
      (db) =>
        db.selectObjects(
          `SELECT CASE ${cases} END AS bucket, c.type AS type, sum(t.amount) AS total
           FROM ${TRANSACTION_TABLE} t
           JOIN ${CATEGORY_TABLE} c ON c.id = t.category_id
           JOIN ${WALLET_TABLE} w ON w.id = t.wallet_id
           WHERE ${where.sql} AND t.exclude_from_report = 0 AND w.currency_code = ?
           GROUP BY 1, 2`,
          [...points.map((point) => point.to), ...where.params, currencyCode]
        ),
      []
    )
    const result = points.map((point) => ({ ...point }))
    for (const row of rows) {
      const point = result.at(Number(row['bucket']))
      if (point) {
        point[row['type'] === 'income' ? 'income' : 'expense'] += Number(row['total'])
      }
    }
    return result
  }

  /** The current book's live rows in `range` of `walletIds` (null: no book / wallet). */
  private where(
    range: FullRange,
    walletIds: readonly string[]
  ): { sql: string; params: SqlValue[] } | null {
    const bookId = this.bookService.current()?.id
    if (!bookId || walletIds.length === 0) {
      return null
    }
    const tags = this.activeTags()
    const filter = tags.length > 0 ? tagFilterSql(tags) : null
    return {
      sql: `t.book_id = ? AND t.deleted_at IS NULL AND t.occurred_on >= ? AND t.occurred_on <= ?
        AND t.wallet_id IN (${walletIds.map(() => '?').join(', ')})${filter ? ` AND ${filter.sql}` : ''}`,
      params: [bookId, range.from, range.to, ...walletIds, ...(filter?.params ?? [])],
    }
  }

  private read<T>(work: (db: LocalDatabase) => T, fallback: T): T {
    this.offlineService.changes()
    return this.offlineService.isOpen() ? work(this.offlineService.db()) : fallback
  }
}
