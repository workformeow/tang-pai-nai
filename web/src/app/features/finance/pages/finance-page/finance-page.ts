import { Component, computed, inject } from '@angular/core'
import { RouterLink } from '@angular/router'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideActivity,
  lucideChevronRight,
  lucideHandCoins,
  lucidePlane,
  lucideRepeat,
} from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { BookService } from '@/core/book'
import { DEBTS_ROUTE, DebtService } from '@/core/debt'
import { EVENTS_ROUTE, EventService } from '@/core/event'
import { LanguageService } from '@/core/i18n'
import { RECURRING_ROUTE, RecurringService, ruleTitle, shortDate } from '@/core/recurring'
import {
  activityDaysLeft,
  activityLeftText,
  ActivityService,
  TransactionService,
  TransferService,
} from '@/core/transaction'
import { WalletService } from '@/core/wallet'
import type { Wallet } from '@/core/wallet'
import { CurrencyFlag } from '@/shared/components/currency-flag'
import { IconBadge, WALLET_DEFAULT_ICON } from '@/shared/components/icon-badge'
import { RollingNumber } from '@/shared/components/rolling-number'
import { formatMoney } from '@/shared/utils'

/** A row of "ติดตาม": one subject, where it stands now, and its page. */
interface TrackRow {
  link: string
  icon: string
  /** Translation key. */
  label: string
  hint: string
  /** After the hint, in the destructive colour (overdue debts). */
  warning?: string
  /** On the right, one line each. */
  amounts: { text: string; tone: 'expense' | 'income' | 'plain' }[]
}

/**
 * The Finance tab (mock-up finance-tab F1), for looking at the money rather than managing wallets
 * (that is Account › กระเป๋า): the current book's total per currency, what the credit cards owe,
 * then a row each for debts, recurring rules, events and shared activity. A shared book shows its
 * total and activity only (sharing rule 10). The shell shows the first-wallet step instead while
 * the book has none (wallet rule 12).
 */
@Component({
  selector: 'app-finance-page',
  imports: [TranslocoPipe, NgIcon, HlmButton, IconBadge, CurrencyFlag, RollingNumber, RouterLink],
  providers: [
    provideIcons({
      lucideActivity,
      lucideChevronRight,
      lucideHandCoins,
      lucidePlane,
      lucideRepeat,
    }),
  ],
  templateUrl: './finance-page.html',
})
export class FinancePage {
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)
  walletService = inject(WalletService)
  transferService = inject(TransferService)
  private transactionService = inject(TransactionService)
  private debtService = inject(DebtService)
  private recurringService = inject(RecurringService)
  private eventService = inject(EventService)
  private activityService = inject(ActivityService)

  /** A book shared with me is in use (sharing rule 10). */
  shared = inject(BookService).isShared
  defaultIcon = WALLET_DEFAULT_ICON

  // ── The total (wallet rule 7; credit-card rule 6) ──────────────────────────

  /** Rule 7: one line per currency; ฿0.00 while nothing counts. */
  totals = computed(() => {
    const totals = this.walletService.totals()
    const code = this.walletService.defaultCurrency()
    const lines =
      totals.length > 0
        ? totals
        : [{ currencyCode: code, minorUnit: this.walletService.minorUnit(code), amount: 0 }]
    return lines.map((line) => ({ ...line, text: this.money(line.amount, line.currencyCode) }))
  })

  /** Credit-card rule 6 (Q1): the total less what the cards owe, while they owe something. */
  afterCards = computed(() => {
    const totals = this.walletService.totals()
    return this.walletService.owedTotals().map((owed) => {
      const total = totals.find((line) => line.currencyCode === owed.currencyCode)?.amount ?? 0
      return {
        currencyCode: owed.currencyCode,
        text: this.money(total - owed.amount, owed.currencyCode),
      }
    })
  })

  // ── Credit cards (credit-card rule 6) ──────────────────────────────────────

  cards = computed(() => (this.shared() ? [] : this.walletService.cards()))
  /** What the cards owe per currency, joined; null while they owe nothing. */
  owedText = computed(() => {
    const lines = this.walletService.owedTotals()
    return lines.length > 0
      ? lines.map((line) => this.money(line.amount, line.currencyCode)).join(' · ')
      : null
  })

  // ── "ติดตาม" ───────────────────────────────────────────────────────────────

  rows = computed<TrackRow[]>(() => {
    this.languageService.language()
    const activity = this.activityRow()
    const own = this.shared() ? [] : [this.debtsRow(), this.recurringRow(), this.eventsRow()]
    return activity ? [...own, activity] : own
  })

  /** A card's right side: what it owes, else its balance. */
  cardText(card: Wallet): string {
    const owed = this.walletService.owed(card)
    return this.money(owed > 0 ? owed : this.walletService.balance(card), card.currencyCode)
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /** Open debts per direction: how many, how many overdue, what is left per currency. */
  private debtsRow(): TrackRow {
    const open = this.debtService.openItems()
    const hints: string[] = []
    const amounts: TrackRow['amounts'] = []
    for (const direction of ['borrowed', 'lent'] as const) {
      const items = open.filter((item) => item.debt.direction === direction)
      if (items.length === 0) {
        continue
      }
      const key = direction === 'borrowed' ? 'finance.debtsBorrowed' : 'finance.debtsLent'
      hints.push(this.t(key, { count: items.length }))
      const left = new Map<string, number>()
      for (const { debt, left: rest } of items) {
        left.set(debt.currencyCode, (left.get(debt.currencyCode) ?? 0) + Math.max(0, rest))
      }
      for (const [code, amount] of left) {
        amounts.push({
          text: this.money(amount, code),
          tone: direction === 'borrowed' ? 'expense' : 'income',
        })
      }
    }
    const overdue = open.filter((item) => item.overdue).length
    return {
      link: DEBTS_ROUTE,
      icon: 'lucideHandCoins',
      label: 'title.debts',
      hint: hints.length > 0 ? hints.join(' · ') : this.t('finance.debtsNone'),
      warning: overdue > 0 ? this.t('debts.overdueCount', { count: overdue }) : undefined,
      amounts,
    }
  }

  /** What waits to be confirmed, else the next rule with its date and amount. */
  private recurringRow(): TrackRow {
    const row = { link: RECURRING_ROUTE, icon: 'lucideRepeat', label: 'title.recurring' }
    const due = this.recurringService.due().length
    if (due > 0) {
      return { ...row, hint: this.t('recurring.due', { count: due }), amounts: [] }
    }
    const items = this.recurringService.items()
    // Sorted by next date.
    const next = items.find((item) => item.state === 'active' && item.rule.nextOn !== null)
    if (!next?.rule.nextOn) {
      const key = items.length > 0 ? 'finance.recurringIdle' : 'finance.recurringNone'
      return { ...row, hint: this.t(key), amounts: [] }
    }
    return {
      ...row,
      hint: this.t('finance.recurringNext', {
        name: ruleTitle(next, this.t),
        date: shortDate(next.rule.nextOn, this.languageService.locale(), false),
      }),
      amounts: [{ text: this.money(next.rule.amount, next.currencyCode), tone: 'plain' }],
    }
  }

  /** The event in use now and what it cost so far, else an open one. */
  private eventsRow(): TrackRow {
    const row = { link: EVENTS_ROUTE, icon: 'lucidePlane', label: 'title.events' }
    const open = this.eventService.openItems()
    const item = open.find((other) => other.current) ?? open.at(0)
    if (!item) {
      const key = this.eventService.items().length > 0 ? 'finance.eventsIdle' : 'finance.eventsNone'
      return { ...row, hint: this.t(key), amounts: [] }
    }
    const { name, startOn } = item.event
    const starts = startOn > this.transactionService.today()
    return {
      ...row,
      hint: starts
        ? this.t('finance.eventStarts', {
            name,
            date: shortDate(startOn, this.languageService.locale(), false),
          })
        : this.t('finance.eventSpent', { name }),
      amounts:
        starts && item.count === 0
          ? []
          : item.money.map((line) => ({
              text: this.money(line.expense, line.currencyCode),
              tone: 'plain',
            })),
    }
  }

  /** Shared activity, while the book has any (shared-activity rules 1 and 7). */
  private activityRow(): TrackRow | null {
    const scope = this.activityService.scope()
    if (!scope) {
      return null
    }
    // "เหลือ n วัน" in the last week of an ended share.
    const days = scope.ended ? activityDaysLeft(scope.expiresAt) : null
    return {
      link: '/finance/activity',
      icon: 'lucideActivity',
      label: 'title.activity',
      hint:
        days === null || days > 7 ? this.t('finance.activityHint') : activityLeftText(days, this.t),
      amounts: [],
    }
  }

  private money(amount: number, currencyCode: string): string {
    return formatMoney(
      amount,
      currencyCode,
      this.walletService.minorUnit(currencyCode),
      this.languageService.locale()
    )
  }

  private t = (key: string, params?: Record<string, unknown>) =>
    this.transloco.translate(key, params)
}
