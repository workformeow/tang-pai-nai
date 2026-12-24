import type { ElementRef } from '@angular/core'
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCloud } from '@ng-icons/lucide'
import { CATEGORY_DEFAULT_ICON } from '@/core/category'
import { LanguageService } from '@/core/i18n'
import { TransactionService } from '@/core/transaction'
import type { TransactionItem } from '@/core/transaction'
import { WalletService } from '@/core/wallet'
import { dayGroups } from '@/features/reports/report-rows'
import { IconBadge, WalletCorner } from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'
import { addDays, formatAmount } from '@/shared/utils'

/** The rows a drill-down page draws at a time (transaction.md → Volume). */
const PAGE = 100

/**
 * A report page's transactions in the Transactions tab's day cards (report.md → Web screens,
 * Q5): the big date, its words, the day's net, the rows (rule 13's order). A row opens the
 * transaction sheet. Drawn 100 rows at a time.
 */
@Component({
  selector: 'app-report-day-list',
  imports: [TranslocoPipe, NgIcon, IconBadge, WalletCorner],
  providers: [provideIcons({ lucideCloud })],
  host: { class: 'flex flex-col gap-3' },
  templateUrl: './day-list.html',
})
export class ReportDayList {
  private transactionService = inject(TransactionService)
  private walletService = inject(WalletService)
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)

  items = input.required<readonly TransactionItem[]>()
  /** The wallet's badge on each row, while "ทุกกระเป๋า" shows several wallets. */
  showWallet = input(false)

  categoryIcon = CATEGORY_DEFAULT_ICON as UserIcon
  private more = viewChild<ElementRef<HTMLElement>>('more')
  private limit = linkedSignal({ source: this.items, computation: () => PAGE })
  hasMore = computed(() => this.items().length > this.limit())

  days = computed(() => {
    this.languageService.language()
    const locale = this.languageService.locale()
    const today = this.transactionService.today()
    const wallets = new Map(this.walletService.wallets().map((wallet) => [wallet.id, wallet]))
    const pending = this.transactionService.pendingIds()
    const money = (minor: number, code: string) =>
      formatAmount(minor, this.walletService.minorUnit(code), locale, true)
    const dayWord = (day: string) =>
      day === today
        ? this.transloco.translate('transactions.today')
        : day === addDays(today, -1)
          ? this.transloco.translate('transactions.yesterday')
          : null
    return dayGroups(this.items(), this.limit(), locale, money, dayWord).map((group) => ({
      ...group,
      rows: group.rows.map((row) => ({
        ...row,
        wallet: (this.showWallet() ? wallets.get(row.item.walletId) : undefined) ?? null,
        pending: pending.has(row.item.id),
      })),
    }))
  })

  constructor() {
    // Draw the next page once the end of the list comes near.
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                this.limit.update((limit) => limit + PAGE)
              }
            },
            { rootMargin: '600px' }
          )
    inject(DestroyRef).onDestroy(() => observer?.disconnect())
    effect(() => {
      const more = this.more()
      observer?.disconnect()
      if (more) {
        observer?.observe(more.nativeElement)
      }
    })
  }

  open(item: TransactionItem): void {
    this.transactionService.open({ mode: 'edit', id: item.id })
  }
}
