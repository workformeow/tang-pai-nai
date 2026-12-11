import { Component, computed, inject, model } from '@angular/core'
import { Router } from '@angular/router'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideRefreshCw } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { HlmSpinner } from '@spartan-ng/helm/spinner'
import { AuthStore } from '@/core/auth'
import { BOOK_TABLE, BookService } from '@/core/book'
import { CategoryService } from '@/core/category'
import { LanguageService } from '@/core/i18n'
import { LiveService } from '@/core/live'
import { NetworkStatusService } from '@/core/network'
import { SyncService } from '@/core/offline'
import type { OutboxOp, SyncRow } from '@/core/offline'
import { WALLET_TABLE, WalletService } from '@/core/wallet'
import { SheetFrame } from '@/shared/components/sheet'
import { formatAmount } from '@/shared/utils'

/** Where "fix" opens a rejected op's values, per table. */
const FIX_ROUTES: Readonly<Record<string, string>> = {
  books: '/account/books',
  categories: '/account/categories',
  // The wallet sheet lives in the shell, so it opens on the tab itself (even its first-wallet step).
  [WALLET_TABLE]: '/wallets',
  transactions: '/transactions',
  transfers: '/transactions',
  // The rule's sheet opens from the rules page, which reads its kind (recurring.md).
  recurring_rules: '/account/recurring',
  // The debts page opens a debt's or an entry's sheet with the refused values (debt.md).
  debts: '/wallets/debts',
  debt_entries: '/wallets/debts',
  // The events page opens the event sheet with the refused values (event.md).
  events: '/transactions/events',
  // The tags page opens the tag sheet with the refused values (tag.md).
  tags: '/account/tags',
}

/**
 * A row's summary line: the parts that have text, then its note when it has one.
 * e.g. `summaryLine(['อาหาร', '20.00'], 'ข้าว')` → `'อาหาร · 20.00 · ข้าว'`,
 * `summaryLine([undefined, '20.00'], null)` → `'20.00'`
 */
export const summaryLine = (parts: readonly (string | undefined)[], note: unknown): string =>
  [...parts, typeof note === 'string' ? note : ''].filter((part) => part).join(' · ')

/** A debt entry's row: a debt and a kind (principal / repayment), no category. */
const isDebtEntry = (row: SyncRow): boolean =>
  typeof row['debtId'] === 'string' && typeof row['kind'] === 'string' && !row['categoryId']

/**
 * The sync sheet the header pill opens (offline-sync → Web screens): the last sync, "sync now",
 * rejected ops (fix or discard) and conflict notices. Loaded on first open, so the drawer code
 * stays out of the initial bundle.
 */
@Component({
  selector: 'app-sync-sheet',
  imports: [TranslocoPipe, NgIcon, HlmButton, HlmSpinner, HlmDrawerImports, SheetFrame],
  providers: [provideIcons({ lucideRefreshCw })],
  templateUrl: './sync-sheet.html',
})
export class SyncSheet {
  private router = inject(Router)
  private walletService = inject(WalletService)
  private categoryService = inject(CategoryService)
  private languageService = inject(LanguageService)
  syncService = inject(SyncService)
  liveService = inject(LiveService)
  private bookService = inject(BookService)
  private transloco = inject(TranslocoService)
  networkStatusService = inject(NetworkStatusService)
  authStore = inject(AuthStore)

  open = model(false)

  /**
   * Rejected ops to show: a refused book create carries its refused child rows (category rule
   * 12), which are listed under it rather than one by one.
   */
  /**
   * Rejected ops to show: a refused book create carries its refused child rows (category rule
   * 12), which are listed under it rather than one by one.
   */
  shown = computed<{ op: OutboxOp; withText: string | null }[]>(() => {
    this.languageService.language()
    return this.bookService.rejectedItems().map(({ op, children }) => {
      if (children.length === 0) {
        return { op, withText: null }
      }
      const count = (table: string) => children.filter((child) => child.table === table).length
      const parts = [
        count('categories') > 0
          ? this.transloco.translate('sync.withCategories', { count: count('categories') })
          : null,
        count(WALLET_TABLE) > 0
          ? this.transloco.translate('sync.withWallets', { count: count(WALLET_TABLE) })
          : null,
        count('transactions') + count('transfers') > 0
          ? this.transloco.translate('sync.withTransactions', {
              count: count('transactions') + count('transfers'),
            })
          : null,
        count('debts') > 0
          ? this.transloco.translate('sync.withDebts', { count: count('debts') })
          : null,
      ].filter((part) => part !== null)
      return {
        op,
        withText: this.transloco.translate('sync.withChildren', {
          items: parts.join(this.transloco.translate('sync.and')),
        }),
      }
    })
  })

  discard(opId: string, table: string): void {
    if (table === BOOK_TABLE) {
      this.bookService.discardRefused(opId)
      return
    }
    this.syncService.discard(opId)
  }

  time(at: number): string {
    return new Intl.DateTimeFormat(this.languageService.locale(), {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(at)
  }

  summary(row: SyncRow): string {
    const title = row['title'] ?? row['name'] ?? row['person']
    if (typeof title === 'string') {
      return title
    }
    // A debt entry: what it is and its amount (debt → Web screens).
    if (isDebtEntry(row)) {
      const what = row['kind'] === 'principal' ? 'debts.principalShort' : 'debts.repaymentShort'
      return summaryLine(
        [this.transloco.translate(what), this.amountOf(row['walletId'], row['amount'])],
        row['note']
      )
    }
    // A transfer (or a transfer recurring rule): its two wallets and amount (and note).
    const fromId = row['kind'] === 'transfer' ? row['walletId'] : row['fromWalletId']
    if (typeof fromId === 'string' && typeof row['toWalletId'] === 'string') {
      const [from, to] = [fromId, row['toWalletId']].map(
        (id) => this.walletService.byId(id)?.name ?? ''
      )
      return summaryLine(
        [
          `${this.transloco.translate('transfers.title')} ${from} → ${to}`,
          this.amountOf(fromId, row['amount']),
        ],
        row['note']
      )
    }
    // A transaction has no name: its category and amount (and note) say which one it is.
    if (typeof row['amount'] === 'number' && typeof row['categoryId'] === 'string') {
      return summaryLine(
        [
          this.categoryService.byId(row['categoryId'])?.name,
          this.amountOf(row['walletId'], row['amount']),
        ],
        row['note']
      )
    }
    return String(row['id'])
  }

  fixRoute(table: string): string | undefined {
    return FIX_ROUTES[table]
  }

  fix(table: string, opId: string): void {
    if (table === WALLET_TABLE) {
      void this.router.navigate([FIX_ROUTES[table]]).then(() => this.walletService.openFix(opId))
      return
    }
    void this.router.navigate([FIX_ROUTES[table]], { queryParams: { fix: opId } })
  }

  /**
   * "Sync now": a round that leaves nothing to look at (no failure, nothing waiting, rejected or
   * noticed) closes the sheet; the list and the pill already show the result, so no toast.
   */
  syncNow(): void {
    void this.syncService.sync().then(() => this.closeIfDone())
  }

  private closeIfDone(): void {
    if (
      this.syncService.status() === 'synced' &&
      this.syncService.rejected().length === 0 &&
      this.syncService.notices().length === 0
    ) {
      this.open.set(false)
    }
  }

  /** A row's amount in its wallet's currency, or '' when it has none. */
  private amountOf(walletId: unknown, amount: unknown): string {
    if (typeof amount !== 'number') {
      return ''
    }
    const wallet = typeof walletId === 'string' ? this.walletService.byId(walletId) : null
    const minorUnit = this.walletService.minorUnit(wallet?.currencyCode ?? '')
    return formatAmount(amount, minorUnit, this.languageService.locale())
  }
}
