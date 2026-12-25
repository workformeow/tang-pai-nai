import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronLeft } from '@ng-icons/lucide'
import { BookService } from '@/core/book'
import { NavHistory, PageTitleStrategy, parentOf } from '@/core/routing'
import { WalletService } from '@/core/wallet'
import { currentUrl, isBookTab, isReportsTab, isTransactionsTab } from '@/layout/book-routes'
import { BookSwitcher } from '@/layout/book-switcher/book-switcher'
import { SyncStatus } from '@/layout/sync-status/sync-status'
import { TransactionsHeader } from '@/layout/transactions-header/transactions-header'
import { UpdateBanner } from '@/layout/update-banner/update-banner'

@Component({
  selector: 'app-header',
  imports: [TranslocoPipe, NgIcon, SyncStatus, UpdateBanner, BookSwitcher, TransactionsHeader],
  providers: [provideIcons({ lucideChevronLeft })],
  host: {
    class:
      'sticky top-0 z-10 block border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur',
    '[class.tpn-scrolled]': 'scrolled()',
  },
  templateUrl: './app-header.html',
})
export class AppHeader {
  pageTitleStrategy = inject(PageTitleStrategy)
  navHistory = inject(NavHistory)
  private bookService = inject(BookService)
  private walletService = inject(WalletService)
  private url = currentUrl()

  /** The book tabs show the current book instead of the title (book.md → Web screens). */
  /** A page inside a tab has a ‹: back where it was opened from, else up (`NavHistory`). */
  parent = computed(() => parentOf(this.url()))
  /** The header the Transactions and Reports tabs share (report.md Q2–Q3), once its first-wallet step is done (wallet rule 12). */
  transactionsHeader = computed(
    () =>
      (isTransactionsTab(this.url()) || isReportsTab(this.url())) &&
      this.bookService.current() !== null &&
      this.walletService.hasWallet()
  )
  /** A page inside a tab (‹) shows its title instead of the book. */
  showSwitcher = computed(
    () =>
      isBookTab(this.url()) &&
      this.parent() === null &&
      (this.bookService.current() !== null || this.bookService.ready())
  )

  /** Content is under the header: Liquid Glass frosts it (Classic's header is always solid). */
  scrolled = signal(false)

  constructor() {
    // A list toolbar sticks right under the header (`app-list-toolbar`): its height, banners
    // and the safe area included, goes to `--tpn-header-h` whenever it changes.
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    const destroyRef = inject(DestroyRef)
    afterNextRender(() => {
      // The page's own position, not `scrollY`: an open sheet pins the page, which zeroes that.
      const measure = () =>
        this.scrolled.set(document.documentElement.getBoundingClientRect().top < -4)
      window.addEventListener('scroll', measure, { passive: true })
      destroyRef.onDestroy(() => window.removeEventListener('scroll', measure))
      measure()
    })
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return // jsdom
      const root = document.documentElement
      const observer = new ResizeObserver(() => {
        root.style.setProperty('--tpn-header-h', `${host.offsetHeight}px`)
      })
      observer.observe(host)
      destroyRef.onDestroy(() => observer.disconnect())
    })
  }
}
