import { Component, computed, inject } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChartPie, lucideWallet } from '@ng-icons/lucide'
import { LanguageService } from '@/core/i18n'
import { ReportService } from '@/core/report'
import { PERIOD_UNITS, PeriodService } from '@/core/transaction'
import { TagFilter } from '@/features/reports/components/tag-filter'
import { balanceLines, reportView } from '@/features/reports/report-view'
import { CurrencyFlag } from '@/shared/components/currency-flag'
import { EmptyState } from '@/shared/components/empty-state'
import { PeriodStrip, PeriodUnitMenu, Swipe } from '@/shared/components/period'
import { formatAmount, formatMoney } from '@/shared/utils'

/**
 * "ภาพรวม" (#24, P1 of mockups/currency-overview.html): every currency of the Reports
 * period side by side, one row each, over every counted wallet of the book whatever the wallet
 * switcher chose. The period is the one both tabs share (the header's unit menu, the chips, the
 * swipe), so going back keeps it. Rows are not links: ‹ is the way back.
 */
@Component({
  selector: 'app-report-currencies-page',
  imports: [
    TranslocoPipe,
    NgIcon,
    CurrencyFlag,
    EmptyState,
    PeriodStrip,
    PeriodUnitMenu,
    Swipe,
    TagFilter,
  ],
  providers: [provideIcons({ lucideChartPie, lucideWallet })],
  host: { class: 'flex flex-col' },
  templateUrl: './report-currencies-page.html',
})
export class ReportCurrenciesPage {
  reportService = inject(ReportService)
  periodService = inject(PeriodService)
  units = PERIOD_UNITS
  private languageService = inject(LanguageService)
  view = reportView()

  /** One row per currency in currency order (rule 6), each in its own digits. */
  rows = computed(() => {
    const locale = this.languageService.locale()
    const counts = this.reportService.walletCounts()
    return this.reportService.overview().map((line) => ({
      code: line.currencyCode,
      income: formatAmount(line.income, line.minorUnit, locale, true),
      expense: formatAmount(-line.expense, line.minorUnit, locale, true),
      net: formatMoney(line.net, line.currencyCode, line.minorUnit, locale, true),
      balances: balanceLines(line, null).map((row) => ({
        label: row.label,
        end: formatMoney(row.end, line.currencyCode, line.minorUnit, locale),
      })),
      wallets: counts.get(line.currencyCode) ?? 0,
    }))
  })
}
