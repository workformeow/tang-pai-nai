import { Component, computed, inject, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideArrowDownLeft, lucideArrowUpRight, lucideChevronRight } from '@ng-icons/lucide'
import { LanguageService } from '@/core/i18n'
import type { ReportSummary } from '@/core/report'
import type { Wallet } from '@/core/wallet'
import { balanceLines } from '@/features/reports/report-view'
import { CurrencyFlag } from '@/shared/components/currency-flag'
import { RollingNumber } from '@/shared/components/rolling-number'
import { formatAmount } from '@/shared/utils'

/**
 * The Reports tab's summary card for the chosen currency (report.md → Web screens, owner's
 * choice H1 in #10, B in #23): its flag and code in the heading, income and expense as the
 * headline in tinted tiles (figures only: the breakdown card's switch chooses its view), the net
 * on one line under them, the balances a line each, start › end
 * (rule 9, `balanceLines`), and small notes for the average per day (rule 10), the transfers and the rows left
 * out (rule 11), each only when it has something to say.
 */
@Component({
  selector: 'app-report-summary-card',
  imports: [RouterLink, TranslocoPipe, NgIcon, CurrencyFlag, RollingNumber],
  providers: [provideIcons({ lucideArrowDownLeft, lucideArrowUpRight, lucideChevronRight })],
  templateUrl: './summary-card.html',
})
export class ReportSummaryCard {
  private languageService = inject(LanguageService)

  line = input.required<ReportSummary>()
  /** The period by name (`ต.ค. 2026`). */
  period = input.required<string>()
  /** The wallet in view, null on "ทุกกระเป๋า": which balances the card names. */
  wallet = input<Wallet | null>(null)
  /** The wallets' balances (rule 9); off under a tag filter, whose rows aren't a balance (tag.md). */
  balances = input(true)

  balanceRows = computed(() => {
    const line = this.line()
    const locale = this.languageService.locale()
    return balanceLines(line, this.wallet()).map((row) => ({
      ...row,
      start: formatAmount(row.start, line.minorUnit, locale),
      end: formatAmount(row.end, line.minorUnit, locale),
    }))
  })

  money = computed(() => {
    const line = this.line()
    const locale = this.languageService.locale()
    const format = (minor: number, signed = false) =>
      formatAmount(minor, line.minorUnit, locale, signed)
    return {
      net: format(line.net, true),
      income: format(line.income, true),
      expense: format(-line.expense, true),
      perDay: line.perDay !== null && line.expense > 0 ? format(line.perDay) : null,
      transfer: line.transfer ? format(line.transfer, true) : null,
      debt: line.debt ? format(line.debt, true) : null,
      excluded: format(line.excluded, true),
    }
  })
}
