import { Component, computed, DOCUMENT, effect, inject, linkedSignal, signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { ActivatedRoute } from '@angular/router'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCloudOff, lucideReceiptText, lucideUnlink } from '@ng-icons/lucide'
import { toast } from '@spartan-ng/brain/sonner'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmSpinner } from '@spartan-ng/helm/spinner'
import { toApiError } from '@/core/api'
import { BookLinkService } from '@/core/book-link'
import type { OpenedBook } from '@/core/book-link'
import { CATEGORY_DEFAULT_ICON } from '@/core/category'
import { LanguageService } from '@/core/i18n'
import { PERIOD_UNITS, periodLabel, periodRange, sameRange } from '@/core/transaction'
import type { DayRange, PeriodUnit } from '@/core/transaction'
import { LanguageSwitch } from '@/features/auth'
import { categoryBars, currencyLines, dayCards, linkTabs } from '@/features/book-link/book-view'
import { EmptyState } from '@/shared/components/empty-state'
import { HeroCard } from '@/shared/components/hero-card'
import { IconBadge } from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'
import { CustomRangeSheet, PeriodStrip, PeriodUnitMenu, Swipe } from '@/shared/components/period'
import { DayCards, ShareBars } from '@/shared/components/read-rows'
import { TabRow } from '@/shared/components/tab-row'
import { addDays, fromDay, timeLeft, toDay } from '@/shared/utils'

type View = 'transactions' | 'categories'

const ALL_DAYS: DayRange = { from: null, to: null }

/**
 * `/b/:token` (mock-up book-link-3.html A): a book someone shared by link, for anyone, outside
 * the shell and without signing in. Read from the server each time it opens and kept nowhere, so
 * the figures are the latest. The whole page follows the period chosen on top, this month at
 * first (all of a short book, or of a link with a last day). An expired, cancelled or wrong link all say the same.
 */
@Component({
  selector: 'app-shared-book-page',
  imports: [
    TranslocoPipe,
    NgIcon,
    HlmButton,
    HlmSpinner,
    CustomRangeSheet,
    PeriodStrip,
    PeriodUnitMenu,
    Swipe,
    LanguageSwitch,
    EmptyState,
    HeroCard,
    IconBadge,
    DayCards,
    ShareBars,
    TabRow,
  ],
  providers: [provideIcons({ lucideCloudOff, lucideReceiptText, lucideUnlink })],
  templateUrl: './shared-book-page.html',
})
export class SharedBookPage {
  private bookLinkService = inject(BookLinkService)
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)
  private document = inject(DOCUMENT)
  private params = toSignal(inject(ActivatedRoute).paramMap)

  categoryIcon = CATEGORY_DEFAULT_ICON as UserIcon
  private token = computed(() => this.params()?.get('token') ?? '')
  opened = signal<OpenedBook | null>(null)
  state = signal<'loading' | 'ready' | 'gone' | 'failed'>('loading')

  units = PERIOD_UNITS
  /** The chosen period; the chips follow it at once, the figures when they arrive. */
  unit = signal<PeriodUnit>('month')
  private range = signal<DayRange>(ALL_DAYS)
  /** The device's date when the figures were last read. */
  private today = signal(toDay())
  customSheet = signal(false)
  /** Another period is being read; the figures on show stay, dimmed. */
  isTurning = signal(false)
  /** The latest reading: an older answer that comes late is dropped. */
  private reading = 0
  /** The period whose figures are on show while another is being read. */
  private shown: { unit: PeriodUnit; range: DayRange } = { unit: 'month', range: ALL_DAYS }

  /** Read by every text below, so switching the language redraws them. */
  locale = computed(() => {
    this.languageService.language()
    return this.languageService.locale()
  })
  lines = computed(() => currencyLines(this.opened()?.currencies ?? [], this.locale()))
  dates = computed(() => {
    const opened = this.opened()
    return (
      opened && {
        updated: this.moment(opened.updatedAt),
        left: timeLeft(opened.expiresAt - Date.now(), this.locale()),
      }
    )
  })

  /** "คงเหลือ", with the day it was left on when the period is over. */
  left = computed(() => {
    const opened = this.opened()
    const until = opened?.showTo ?? null
    const asked = opened?.range.to ?? null
    const to = asked && until ? (asked < until ? asked : until) : (asked ?? until)
    const locale = this.locale()
    if (!to || to >= this.today()) {
      return this.t('bookLinks.left')
    }
    const date = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      // The year only when it isn't this one, so the line stays short.
      ...(to.slice(0, 4) === this.today().slice(0, 4) ? {} : { year: 'numeric' }),
    }).format(fromDay(to))
    return this.transloco.translate('bookLinks.leftOn', { date })
  })

  private tabs = computed(() => this.tabsOf(this.unit()))
  /** The chip of the chosen period. */
  tab = computed(() => {
    const range = this.range()
    return (
      this.tabs().find((tab) =>
        sameRange(periodRange(this.unit(), tab, this.today(), range), range)
      ) ?? null
    )
  })
  chips = computed(() => {
    this.locale()
    return this.tabs().map((tab) => {
      const label = periodLabel(this.unit(), tab, this.today(), this.range())
      return { id: tab, label: 'key' in label ? this.t(label.key) : label.text }
    })
  })
  custom = computed(() => (this.unit() === 'custom' ? this.range() : ALL_DAYS))

  private chosenView = linkedSignal<string, View>({
    source: this.token,
    computation: () => 'transactions',
  })
  /** Without transactions there is only one view, and no tabs. */
  view = computed<View>(() => (this.opened()?.transactions ? this.chosenView() : 'categories'))
  views = computed(() => {
    this.locale()
    return [
      { id: 'transactions' as const, label: this.t('bookLinks.tabTransactions') },
      { id: 'categories' as const, label: this.t('bookLinks.tabCategories') },
    ]
  })
  days = computed(() => {
    const opened = this.opened()
    const today = toDay()
    const words = new Map([
      [today, this.t('transactions.today')],
      [addDays(today, -1), this.t('transactions.yesterday')],
    ])
    return dayCards(
      opened?.transactions?.rows ?? [],
      opened?.currencies ?? [],
      this.locale(),
      (day) => words.get(day) ?? null
    )
  })
  /** How many older transactions aren't on the page. */
  more = computed(() => {
    const transactions = this.opened()?.transactions
    return transactions ? transactions.count - transactions.rows.length : 0
  })

  currencyTabs = computed(() => this.lines().map(({ code }) => ({ id: code, label: code })))
  currency = linkedSignal<string[], string>({
    source: () => this.lines().map(({ code }) => code),
    computation: (codes, previous) =>
      previous && codes.includes(previous.value) ? previous.value : (codes.at(0) ?? ''),
  })
  breakdowns = computed(() => {
    const figures = this.opened()?.currencies.find(({ code }) => code === this.currency())
    return figures
      ? [
          { key: 'bookLinks.expenseBy', ...categoryBars(figures, 'expense', this.locale()) },
          { key: 'bookLinks.incomeBy', ...categoryBars(figures, 'income', this.locale()) },
        ].filter(({ rows }) => rows.length > 0)
      : []
  })

  constructor() {
    effect(() => void this.load(this.token()))
  }

  choose(view: View): void {
    this.chosenView.set(view)
  }

  retry(): void {
    void this.load(this.token())
  }

  /** A chip of the current unit. */
  select(id: number | string): void {
    const tab = this.tabs().find((item) => item === id)
    if (tab !== undefined && tab !== this.tab()) {
      void this.show(this.unit(), periodRange(this.unit(), tab, this.today(), this.range()))
    }
  }

  /** A sideways swipe: the next (1) or previous (−1) period. */
  move(step: 1 | -1): void {
    const tab = this.tab()
    const next = tab === null ? undefined : this.tabs()[this.tabs().indexOf(tab) + step]
    if (next !== undefined) {
      this.select(next)
    }
  }

  /** A choice in the "ดูตาม" menu: "กำหนดเอง" asks for its range first. */
  chooseUnit(unit: PeriodUnit): void {
    if (unit === 'custom') {
      this.customSheet.set(true)
      return
    }
    // The current period, or the last one the link shows.
    const tabs = this.tabsOf(unit)
    const tab = tabs.includes(0) ? 0 : (tabs.at(-1) ?? 0)
    void this.show(unit, periodRange(unit, tab, this.today(), ALL_DAYS))
  }

  private tabsOf(unit: PeriodUnit) {
    const opened = this.opened()
    return linkTabs(unit, this.today(), opened?.span ?? null, opened?.showTo ?? null)
  }

  /** Reads another period; when that fails, the chips go back to the one on show. */
  async show(unit: PeriodUnit, range: DayRange): Promise<void> {
    const reading = ++this.reading
    if (!this.isTurning()) {
      this.shown = { unit: this.unit(), range: this.range() }
    }
    this.unit.set(unit)
    this.range.set(range)
    this.isTurning.set(true)
    try {
      const opened = await this.bookLinkService.open(this.token(), range)
      if (reading === this.reading) {
        this.opened.set(opened)
      }
    } catch (error) {
      if (reading !== this.reading) {
        return
      }
      if (toApiError(error).status === 404) {
        this.state.set('gone')
      } else {
        this.unit.set(this.shown.unit)
        this.range.set(this.shown.range)
        toast.error(this.t('reports.link.failedText'))
      }
    } finally {
      if (reading === this.reading) {
        this.isTurning.set(false)
      }
    }
  }

  /** e.g. "วันนี้ 15:49", "เมื่อวาน 09:12", then the date. */
  private moment(at: number): string {
    const day = toDay(new Date(at))
    const today = toDay()
    const locale = this.locale()
    const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(at)
    if (day === today) {
      return `${this.t('transactions.today')} ${time}`
    }
    return day === addDays(today, -1)
      ? `${this.t('transactions.yesterday')} ${time}`
      : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(at)
  }

  private t(key: string): string {
    return this.transloco.translate(key)
  }

  private async load(token: string): Promise<void> {
    const reading = ++this.reading
    const today = toDay()
    const month = periodRange('month', 0, today, ALL_DAYS)
    this.today.set(today)
    this.opened.set(null)
    this.isTurning.set(false)
    this.state.set('loading')
    try {
      const opened = await this.bookLinkService.open(token, month, true)
      if (reading === this.reading) {
        // A short book is answered whole.
        this.unit.set(sameRange(opened.range, month) ? 'month' : 'all')
        this.range.set(opened.range)
        this.opened.set(opened)
        this.state.set('ready')
      }
    } catch (error) {
      if (reading === this.reading) {
        // 422: not even shaped like a token.
        this.state.set([404, 422].includes(toApiError(error).status) ? 'gone' : 'failed')
      }
    } finally {
      this.document.defaultView?.scrollTo({ top: 0 })
    }
  }
}
