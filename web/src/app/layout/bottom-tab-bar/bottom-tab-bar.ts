import { Component, computed, DOCUMENT, effect, inject, input, viewChild } from '@angular/core'
import type { ElementRef } from '@angular/core'
import { Router, RouterLink } from '@angular/router'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideChartPie,
  lucideCircleUser,
  lucidePlus,
  lucideReceiptText,
  lucideWallet,
} from '@ng-icons/lucide'
import { BookService } from '@/core/book'
import { NavHistory } from '@/core/routing'
import { ThemeService } from '@/core/theme'
import { TransactionService } from '@/core/transaction'
import { WalletService } from '@/core/wallet'

interface Tab {
  path: string
  /** Translation key. */
  label: string
  icon: string
}

/**
 * Classic: Money Lover style bar, two tabs, a raised ➕ (add transaction), two tabs.
 * Liquid Glass (owner, 2026-12, option E): a floating glass capsule of four icon-only tabs with a
 * lens that slides to the lit one, and ➕ as a lightly tinted glass disc on the right.
 */
@Component({
  selector: 'app-bottom-tab-bar',
  imports: [TranslocoPipe, RouterLink, NgIcon],
  providers: [
    provideIcons({ lucideChartPie, lucideCircleUser, lucidePlus, lucideReceiptText, lucideWallet }),
  ],
  templateUrl: './bottom-tab-bar.html',
})
export class BottomTabBar {
  /** Invitations to me are waiting (sharing.md → Web screens). */
  accountDot = input(false)
  /**
   * ➕ opens the transaction form over the current tab; with no book or no wallet yet it
   * leads to the create step or the first-wallet step on the Transactions tab (book rule 5,
   * wallet rule 12).
   */
  private walletService = inject(WalletService)
  private bookService = inject(BookService)
  private transactionService = inject(TransactionService)
  private router = inject(Router)
  private window = inject(DOCUMENT).defaultView
  private themeService = inject(ThemeService)
  /** The lit tab: a page opened from another tab keeps that one lit (NavHistory). */
  navHistory = inject(NavHistory)

  /** The Liquid Glass lens, squeezed as it slides (`squish`). */
  private lens = viewChild<ElementRef<HTMLElement>>('lens')

  glass = computed(() => this.themeService.style() === 'liquid-glass')
  /** The lit tab's place, for the lens; -1 when no tab is lit. */
  litIndex = computed(() => this.tabs.findIndex((tab) => tab.path === '/' + this.navHistory.tab()))

  /** A shared book I can't write now: a viewer, offline, still loading (sharing rule 10). */
  sharedReadOnly = computed(() => this.bookService.isShared() && !this.bookService.canWrite())

  constructor() {
    // The lens stretches sideways while it moves and settles, like a drop (iOS 26). The move
    // itself is a CSS transition; this only adds the squeeze, and only when the tab changes.
    let previous = -1
    effect(() => {
      const index = this.litIndex()
      const lens = this.lens()?.nativeElement
      if (previous >= 0 && index >= 0 && index !== previous) {
        this.squish(lens)
      }
      previous = index
    })
  }

  add(): void {
    if (this.bookService.current() && this.walletService.hasWallet()) {
      this.transactionService.open({ mode: 'create' })
      return
    }
    void this.router.navigate(['/transactions'])
  }

  /**
   * Tapping the tab already showing scrolls it back to the top, as native tab bars do (the
   * router ignores a link to the same URL). Any other tab is a new page, which starts at the
   * top by itself (`withInMemoryScrolling` in app.config).
   */
  toTop(path: string): void {
    if (this.router.url.split(/[?#]/)[0] !== path) {
      return
    }
    const view = this.window
    // `matchMedia` may be missing (the test DOM): no motion then.
    const smooth =
      typeof view?.matchMedia === 'function' &&
      !view.matchMedia('(prefers-reduced-motion: reduce)').matches
    view?.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' })
  }

  private squish(lens: HTMLElement | undefined): void {
    const view = this.window
    const still =
      typeof view?.matchMedia !== 'function' ||
      view.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!lens || still || typeof lens.animate !== 'function') {
      return
    }
    lens.animate(
      [
        { scale: '1 1' },
        { scale: '1.25 0.88', offset: 0.35 },
        { scale: '0.97 1.03', offset: 0.7 },
        { scale: '1 1' },
      ],
      { duration: 450, easing: 'ease-out' }
    )
  }

  /** Classic puts the ➕ between the 2nd and 3rd tab; Liquid Glass after the 4th. */
  tabs: readonly Tab[] = [
    { path: '/transactions', label: 'nav.transactions', icon: 'lucideReceiptText' },
    { path: '/wallets', label: 'nav.wallets', icon: 'lucideWallet' },
    { path: '/reports', label: 'nav.reports', icon: 'lucideChartPie' },
    { path: '/account', label: 'nav.account', icon: 'lucideCircleUser' },
  ]
}
