import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { ActivatedRoute } from '@angular/router'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideEqual,
  lucideSearchX,
  lucideShare2,
  lucideTrendingDown,
  lucideTrendingUp,
} from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { CATEGORY_DEFAULT_ICON, CategoryService } from '@/core/category'
import { LanguageService } from '@/core/i18n'
import { ReportService } from '@/core/report'
import { REPORT_LINK_ROWS } from '@/core/report-link'
import type { SharedReport } from '@/core/report-link'
import { PageTitleStrategy } from '@/core/routing'
import { FUTURE, periodName, PeriodService, TransactionService } from '@/core/transaction'
import { DEFAULT_CURRENCY } from '@/core/wallet'
import { ReportDayList } from '@/features/reports/components/day-list'
import { ReportShareList } from '@/features/reports/components/share-list'
import { ReportShareSheet } from '@/features/reports/components/share-sheet'
import { reportView, sharePercent } from '@/features/reports/report-view'
import { wholeDays } from '@/features/reports/shared-report'
import { CurrencyFlag } from '@/shared/components/currency-flag'
import { EmptyState } from '@/shared/components/empty-state'
import { HeroCard } from '@/shared/components/hero-card'
import { IconBadge, userColor } from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'
import { PeriodStrip, Swipe } from '@/shared/components/period'
import { RollingNumber } from '@/shared/components/rolling-number'
import { Slide } from '@/shared/components/slide'

/** Which part of a category the page shows (report.md Q4–Q5). */
type Scope = 'whole' | 'direct' | 'child'

/**
 * A category's page in Reports (report.md → Web screens, owner's choices Q4–Q5 in #10), for
 * the tab's period, wallets and currency. A top-level category shows its total, its share of
 * the type, the previous period (E4), its sub-categories with "ไม่ระบุหมวดย่อย" for the money on
 * itself, then every counted transaction of it and its children; a sub-category (or "direct")
 * shows only its own. A row opens the transaction sheet; the card's button shares the report.
 */
@Component({
  selector: 'app-report-category-page',
  imports: [
    TranslocoPipe,
    NgIcon,
    CurrencyFlag,
    EmptyState,
    HeroCard,
    IconBadge,
    PeriodStrip,
    Swipe,
    Slide,
    ReportShareList,
    ReportDayList,
    ReportShareSheet,
    HlmButton,
    RollingNumber,
  ],
  providers: [
    provideIcons({
      lucideSearchX,
      lucideEqual,
      lucideShare2,
      lucideTrendingDown,
      lucideTrendingUp,
    }),
  ],
  host: { class: 'flex flex-col overflow-x-clip' },
  templateUrl: './report-category-page.html',
  styleUrl: '../../components/hero.css',
})
export class ReportCategoryPage {
  reportService = inject(ReportService)
  periodService = inject(PeriodService)
  private categoryService = inject(CategoryService)
  private transactionService = inject(TransactionService)
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)
  private pageTitleStrategy = inject(PageTitleStrategy)
  private params = toSignal(inject(ActivatedRoute).paramMap)

  view = reportView()
  categoryIcon = CATEGORY_DEFAULT_ICON as UserIcon

  id = computed(() => this.params()?.get('id') ?? '')
  private sub = computed(() => this.params()?.get('sub') ?? null)
  /** The category of the URL's first id (top-level from the breakdown). */
  private category = computed(() => this.categoryService.byId(this.id()))
  private scope = computed<Scope>(() => {
    const sub = this.sub()
    return sub === null ? 'whole' : sub === 'direct' ? 'direct' : 'child'
  })
  /** The category the page is about (a sub-category must be the first id's child). */
  target = computed(() => {
    const category = this.category()
    const sub = this.sub()
    if (!category || sub === null || sub === 'direct') {
      return category
    }
    const child = this.categoryService.byId(sub)
    return child?.parentId === category.id ? child : null
  })
  /** The rows this page counts and lists. */
  private categoryIds = computed<string[]>(() => {
    const category = this.category()
    const target = this.target()
    if (!category || !target) {
      return []
    }
    switch (this.scope()) {
      case 'whole':
        return [category.id, ...this.categoryService.childrenOf(category.id).map((c) => c.id)]
      case 'direct':
        return [category.id]
      default:
        return [target.id]
    }
  })

  total = computed(() => this.totalOf(this.reportService.range()))
  /** The total of the period before (E4). */
  private earlier = computed(() => {
    const range = this.reportService.previousRange()
    return range ? this.totalOf(range) : 0
  })
  /** The share's whole: the type's total, or the parent's for a sub-category. */
  private whole = computed(() => {
    const category = this.category()
    const code = this.reportService.currencyCode()
    if (!category || !code) {
      return 0
    }
    if (this.scope() === 'whole') {
      const line = this.reportService.summaries().find((item) => item.currencyCode === code)
      return category.type === 'income' ? (line?.income ?? 0) : (line?.expense ?? 0)
    }
    return this.reportService.categoryTotal(
      this.reportService.range(),
      this.reportService.walletIds(),
      [category.id, ...this.categoryService.childrenOf(category.id).map((c) => c.id)],
      code
    )
  })

  children = computed(() => {
    const category = this.category()
    const code = this.reportService.currencyCode()
    if (!category || !code || this.scope() !== 'whole') {
      return []
    }
    return this.reportService.byCategory(
      this.reportService.range(),
      this.reportService.walletIds(),
      category.type,
      code,
      category.id
    )
  })
  /** Only when it splits into sub-categories (money only on the parent isn't a breakdown). */
  showChildren = computed(() => this.children().some((share) => !share.direct))

  items = computed(() => {
    const code = this.reportService.currencyCode()
    const ids = this.categoryIds()
    if (!code || ids.length === 0) {
      return []
    }
    return this.transactionService.list(
      this.reportService.range(),
      this.reportService.walletIds(),
      {
        categoryIds: ids,
        report: 'counted',
        currencyCode: code,
        tags: this.reportService.activeTags(),
      }
    )
  })
  showWallet = computed(() => this.transactionService.viewWallet() === null)

  /**
   * The line under the icon: the category's name on a top-level page (owner, 2026-11-17: the
   * same line as a sub-category's), `อาหาร › กาแฟ` for a sub-category; the parent's own money
   * goes by the parent's name too, with `directOnly` saying it leaves the sub-categories out
   * (owner, 2026-12, option C).
   */
  path = computed(() => {
    const category = this.category()
    const target = this.target()
    if (!category || !target) {
      return null
    }
    return this.scope() === 'child' ? `${category.name} › ${target.name}` : category.name
  })
  /** The parent's own money only: the hero says so under the name. */
  directOnly = computed(() => this.scope() === 'direct')

  /** The share of the type's total, or of the parent's for a sub-category. */
  private shareFact = computed(() => {
    this.languageService.language()
    const category = this.category()
    const whole =
      this.scope() === 'whole'
        ? this.transloco.translate(
            category?.type === 'income' ? 'reports.wholeIncome' : 'reports.wholeExpense'
          )
        : (category?.name ?? '')
    return {
      icon: null,
      text: sharePercent(this.total(), this.whole(), this.languageService.locale()),
      label: this.transloco.translate('reports.ofWhole', { whole }),
    }
  })

  /** The hero's tint: the category's own colour (a user colour, arriving as data). */
  color = computed(() => {
    const target = this.target()
    return target ? userColor(target.color) : null
  })
  /** The page's currency when it isn't baht, said beside the name. */
  foreignCurrency = computed(() => {
    const code = this.reportService.currencyCode()
    return code === DEFAULT_CURRENCY ? null : code
  })
  /** The hero's big figure, signed by the category's type. */
  amountText = computed(() => {
    const category = this.category()
    return this.view.amount(category?.type === 'income' ? this.total() : -this.total())
  })

  /**
   * E4: the change from the period before (up, down or the same); none when that one had
   * nothing, for "ทั้งหมด" or a period to come.
   */
  private changeFact = computed(() => {
    this.languageService.language()
    const range = this.reportService.previousRange()
    const earlier = this.earlier()
    if (!range || earlier === 0) {
      return null
    }
    const period = periodName(this.periodService.unit(), range, this.languageService.locale())
    const diff = this.total() - earlier
    const amount = this.view.amount(Math.abs(diff), false)
    if (diff === 0) {
      return {
        icon: 'lucideEqual',
        text: this.transloco.translate('reports.changeSame'),
        label: this.transloco.translate('reports.sameAs', { period }),
      }
    }
    return {
      icon: diff > 0 ? 'lucideTrendingUp' : 'lucideTrendingDown',
      text: this.transloco.translate(diff > 0 ? 'reports.changeMore' : 'reports.changeLess', {
        amount,
      }),
      label: this.transloco.translate('reports.changeFrom', { period }),
    }
  })
  /** The figures under the hero's amount, one or two. */
  facts = computed(() => {
    const change = this.changeFact()
    return change ? [this.shareFact(), change] : [this.shareFact()]
  })

  shareOpen = signal(false)
  /**
   * The figures a picture or a link gives out: never the share of all spending or the change,
   * from which the whole could be worked out (owner, 2026-12).
   */
  shareReport = computed((): SharedReport | null => {
    const target = this.target()
    const code = this.reportService.currencyCode()
    if (!target || !code) {
      return null
    }
    const { from, to } = this.reportService.range()
    const unit = this.periodService.unit()
    const items = this.items()
    return {
      name: this.path() ?? target.name,
      icon: target.icon,
      color: userColor(target.color),
      type: target.type,
      directOnly: this.directOnly(),
      period: { unit: this.periodService.tab() === FUTURE ? FUTURE : unit, from, to },
      currencyCode: code,
      minorUnit: this.reportService.minorUnit(),
      total: this.total(),
      shares: this.showChildren()
        ? this.children().map(({ name, icon, color, amount }) => ({
            name,
            icon,
            color: userColor(color),
            amount,
          }))
        : null,
      transactions: {
        count: items.length,
        rows: wholeDays(items, REPORT_LINK_ROWS).map((item) => ({
          name: item.categoryName,
          icon: item.categoryIcon,
          color: userColor(item.categoryColor),
          occurredOn: item.occurredOn,
          amount: item.amount,
          note: item.note,
        })),
      },
    }
  })

  constructor() {
    // The header shows the category's name (the route's title is only "รายงาน").
    effect(() => {
      this.languageService.language()
      const category = this.category()
      const target = this.target()
      let title: string | null = null
      if (category && target) {
        title = target.name
      }
      this.pageTitleStrategy.setOverride(title)
    })
    inject(DestroyRef).onDestroy(() => this.pageTitleStrategy.setOverride(null))
  }

  private totalOf(range: { from: string; to: string }): number {
    const code = this.reportService.currencyCode()
    const ids = this.categoryIds()
    if (!code || ids.length === 0) {
      return 0
    }
    return this.reportService.categoryTotal(range, this.reportService.walletIds(), ids, code)
  }
}
