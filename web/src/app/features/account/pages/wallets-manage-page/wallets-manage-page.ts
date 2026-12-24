import { CdkDrag, CdkDragHandle, CdkDragPlaceholder, CdkDropList } from '@angular/cdk/drag-drop'
import type { CdkDragDrop } from '@angular/cdk/drag-drop'
import { NgTemplateOutlet } from '@angular/common'
import { Component, computed, inject, signal } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronRight, lucideGripVertical, lucidePlus, lucideWallet } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { BookService } from '@/core/book'
import { LanguageService } from '@/core/i18n'
import { DEFAULT_CURRENCY, WalletService } from '@/core/wallet'
import type { CurrencyTotal, Wallet } from '@/core/wallet'
import { BookCard } from '@/features/account/components/book-card'
import { CurrencyFlag } from '@/shared/components/currency-flag'
import { EmptyState } from '@/shared/components/empty-state'
import { IconBadge, WALLET_DEFAULT_ICON } from '@/shared/components/icon-badge'
import { ListToolbar } from '@/shared/components/list-toolbar'
import { LongPress } from '@/shared/components/long-press'
import { formatMoney } from '@/shared/utils'

/**
 * Account › กระเป๋า (docs/features/wallet.md → Web screens): add, edit, order and archive the
 * current book's wallets, laid out like the categories page, each with its balance (a card: what it
 * owes). The book's total and card payments are on the Finance tab.
 */
@Component({
  selector: 'app-wallets-manage-page',
  imports: [
    NgTemplateOutlet,
    TranslocoPipe,
    NgIcon,
    HlmButton,
    BookCard,
    EmptyState,
    IconBadge,
    CurrencyFlag,
    LongPress,
    ListToolbar,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    CdkDragPlaceholder,
  ],
  providers: [provideIcons({ lucideChevronRight, lucideGripVertical, lucidePlus, lucideWallet })],
  templateUrl: './wallets-manage-page.html',
})
export class WalletsManagePage {
  bookService = inject(BookService)
  walletService = inject(WalletService)
  private languageService = inject(LanguageService)

  defaultIcon = WALLET_DEFAULT_ICON
  /** A wallet in another currency shows its flag and code under the name (currency.md). */
  defaultCurrency = DEFAULT_CURRENCY
  /** Order mode: every open wallet, cards too, with a drag handle. */
  ordering = signal(false)

  /**
   * Open wallets without the cards, which have their own section; all of them in order mode,
   * which keeps one order.
   */
  listedWallets = computed(() => {
    const open = this.walletService.openWallets()
    return this.ordering() ? open : open.filter((wallet) => !wallet.isCreditCard)
  })

  /** What the cards owe per currency, joined; null while they owe nothing. */
  owedText = computed(() => this.totalsText(this.walletService.owedTotals()))
  /** What archived wallets add to the total (#27), joined; null while nothing. */
  archivedCounted = computed(() => this.totalsText(this.walletService.archivedTotals()))

  /** The ⇅ button shows with two open wallets or more. */
  canOrder = computed(() => this.walletService.openWallets().length > 1)

  /** Touch: press and hold the handle before dragging, so scrolling the list still works. */
  dragDelay = { touch: 300, mouse: 0 }

  balanceText(wallet: Wallet): string {
    return this.money(this.walletService.balance(wallet), wallet.currencyCode)
  }

  /** What a card owes, in its currency. */
  owedOf(wallet: Wallet): string {
    return this.money(this.walletService.owed(wallet), wallet.currencyCode)
  }

  /** A long press on a row (DESIGN.md §8): the shortcut to the ⇅ button. */
  startOrdering(): void {
    if (this.walletService.canWrite()) {
      this.ordering.set(true)
    }
  }

  /** A drag ended: the wallet moves to where it was dropped. */
  drop(event: CdkDragDrop<unknown>): void {
    const wallet = this.walletService.openWallets().at(event.previousIndex)
    if (wallet) {
      this.walletService.moveTo(wallet.id, event.currentIndex)
    }
  }

  /** The handle's keyboard way (DESIGN.md §8: a drag is never the only way). */
  moveBy(event: Event, id: string, step: -1 | 1): void {
    event.preventDefault()
    // The row's place now, not the rendered one: a second press may come before the re-render.
    const index = this.walletService.openWallets().findIndex((item) => item.id === id)
    this.walletService.moveTo(id, index + step)
    const target = event.target
    // The row re-renders in its new place; keep the focus on its handle.
    queueMicrotask(() => target instanceof HTMLElement && target.focus())
  }

  private totalsText(lines: readonly CurrencyTotal[]): string | null {
    return lines.length > 0
      ? lines.map((line) => this.money(line.amount, line.currencyCode)).join(' · ')
      : null
  }

  private money(amount: number, currencyCode: string): string {
    return formatMoney(
      amount,
      currencyCode,
      this.walletService.minorUnit(currencyCode),
      this.languageService.locale()
    )
  }
}
