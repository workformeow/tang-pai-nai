import { NgTemplateOutlet } from '@angular/common'
import { Component, computed, inject, model, signal } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCheck, lucideChevronDown, lucideWallet } from '@ng-icons/lucide'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { LanguageService } from '@/core/i18n'
import { TransactionService } from '@/core/transaction'
import { WalletService } from '@/core/wallet'
import type { Wallet } from '@/core/wallet'
import { IconBadge, WALLET_DEFAULT_ICON } from '@/shared/components/icon-badge'
import { SheetFrame } from '@/shared/components/sheet'
import { formatMoney } from '@/shared/utils'

/**
 * The Transactions tab's wallet switcher (transaction.md → Web screens): "ทุกกระเป๋า" with the
 * total, the open wallets with their balances, then the archived ones folded. It only switches:
 * wallets are added and edited on Account › กระเป๋า (owner, 2026-12).
 */
@Component({
  selector: 'app-view-wallet-sheet',
  imports: [NgTemplateOutlet, TranslocoPipe, NgIcon, HlmDrawerImports, IconBadge, SheetFrame],
  providers: [provideIcons({ lucideCheck, lucideChevronDown, lucideWallet })],
  templateUrl: './view-wallet-sheet.html',
})
export class ViewWalletSheet {
  walletService = inject(WalletService)
  private transactionService = inject(TransactionService)
  private languageService = inject(LanguageService)

  open = model(false)

  defaultIcon = WALLET_DEFAULT_ICON
  showArchived = signal(false)
  current = computed(() => this.transactionService.viewWallet()?.id ?? null)
  /** Wallet rule 7: the total per currency, joined on one line. */
  totalText = computed(() => {
    const locale = this.languageService.locale()
    const totals = this.walletService.totals()
    const code = this.walletService.defaultCurrency()
    const lines =
      totals.length > 0
        ? totals
        : [{ currencyCode: code, minorUnit: this.walletService.minorUnit(code), amount: 0 }]
    return lines
      .map((line) => formatMoney(line.amount, line.currencyCode, line.minorUnit, locale))
      .join(' · ')
  })

  balanceText(wallet: Wallet): string {
    return formatMoney(
      this.walletService.balance(wallet),
      wallet.currencyCode,
      this.walletService.minorUnit(wallet.currencyCode),
      this.languageService.locale()
    )
  }

  pick(id: string | null): void {
    this.transactionService.selectWallet(id)
    this.open.set(false)
  }
}
