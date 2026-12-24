import { Component, computed, inject } from '@angular/core'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronDown, lucideWallet } from '@ng-icons/lucide'
import { LanguageService } from '@/core/i18n'
import { TransactionService } from '@/core/transaction'
import { BookSwitcher } from '@/layout/book-switcher/book-switcher'
import { SyncStatus } from '@/layout/sync-status/sync-status'
import { IconBadge } from '@/shared/components/icon-badge'

/**
 * The header of the Transactions and Reports tabs (transaction.md → Web screens, report.md Q2–Q3):
 * the book switcher on the left, the wallet switcher in the very centre, the sync icon on the
 * right; both sides are the same width so the switcher stays centred.
 */
@Component({
  selector: 'app-transactions-header',
  imports: [TranslocoPipe, NgIcon, IconBadge, BookSwitcher, SyncStatus],
  providers: [provideIcons({ lucideChevronDown, lucideWallet })],
  host: { class: 'grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-1 pr-1 pl-2' },
  templateUrl: './transactions-header.html',
})
export class TransactionsHeader {
  transactionService = inject(TransactionService)
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)

  walletName = computed(() => {
    this.languageService.language()
    return (
      this.transactionService.viewWallet()?.name ??
      this.transloco.translate('transactions.allWallets')
    )
  })
}
