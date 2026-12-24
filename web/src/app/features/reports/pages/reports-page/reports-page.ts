import { Component, computed, inject } from '@angular/core'
import { RouterLink } from '@angular/router'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChartPie, lucideChevronRight } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { ReportService } from '@/core/report'
import { PERIOD_UNITS, PeriodService, TransactionService } from '@/core/transaction'
import { ReportNetList } from '@/features/reports/components/net-list'
import { ReportShareList } from '@/features/reports/components/share-list'
import { ReportSummaryCard } from '@/features/reports/components/summary-card'
import { TagFilter } from '@/features/reports/components/tag-filter'
import { ReportTrend } from '@/features/reports/components/trend-chart'
import { ReportViewSwitch } from '@/features/reports/components/view-switch'
import { reportView } from '@/features/reports/report-view'
import { CurrencyFlag } from '@/shared/components/currency-flag'
import { EmptyState } from '@/shared/components/empty-state'
import { PeriodStrip, PeriodUnitMenu, Swipe } from '@/shared/components/period'
import { Slide } from '@/shared/components/slide'

/**
 * The Reports tab (docs/features/report.md → Web screens, owner's choices in #10). The header
 * (layout/transactions-header) holds the wallet switcher; this page shows the period chips with
 * "ดูตาม" at their end, the summary card per currency (H1), the breakdown by top-level
 * category (Q1-B), then the trend for a period longer than a month (rule 7), in the order a
 * report is read: how much came in and went out, what it went on, how it moved. Everything is
 * read from the local database.
 */
@Component({
  selector: 'app-reports-page',
  imports: [
    TranslocoPipe,
    RouterLink,
    NgIcon,
    HlmButton,
    CurrencyFlag,
    EmptyState,
    PeriodStrip,
    PeriodUnitMenu,
    Swipe,
    Slide,
    ReportSummaryCard,
    ReportTrend,
    ReportShareList,
    ReportNetList,
    ReportViewSwitch,
    TagFilter,
  ],
  providers: [provideIcons({ lucideChartPie, lucideChevronRight })],
  host: { class: 'flex flex-col overflow-x-clip' },
  templateUrl: './reports-page.html',
})
export class ReportsPage {
  reportService = inject(ReportService)
  periodService = inject(PeriodService)
  units = PERIOD_UNITS
  transactionService = inject(TransactionService)
  view = reportView()

  /** The chosen currency's summary: the one card the page shows (B in #23). */
  summary = computed(() =>
    this.reportService
      .summaries()
      .find((item) => item.currencyCode === this.reportService.currencyCode())
  )

  /** The chosen type's total in the chosen currency: the base of every share. */
  typeTotal = computed(() => {
    const line = this.summary()
    if (!line) {
      return 0
    }
    return this.reportService.view() === 'income' ? line.income : line.expense
  })
}
