import { Component, computed, DOCUMENT, effect, inject, signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { ActivatedRoute } from '@angular/router'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideClock, lucideCloudOff, lucideHourglass, lucideUnlink } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmSpinner } from '@spartan-ng/helm/spinner'
import { toApiError } from '@/core/api'
import { LanguageService } from '@/core/i18n'
import { REPORT_LINK_ROWS, ReportLinkService } from '@/core/report-link'
import type { OpenedReport } from '@/core/report-link'
import { LanguageSwitch } from '@/features/auth'
import { SharedReportCard } from '@/features/reports/components/shared-report-card'
import { reportTexts } from '@/features/reports/shared-report'
import { EmptyState } from '@/shared/components/empty-state'

const HOUR_MS = 60 * 60_000
const DAY_MS = 24 * HOUR_MS

/**
 * How long a link still opens: whole days, or hours on its last day; null under an hour.
 * e.g. `timeLeft(7 * DAY_MS - 5_000, 'th-TH')` → "7 วัน"
 */
const timeLeft = (ms: number, locale: string): string | null => {
  if (ms < HOUR_MS) {
    return null
  }
  const [unit, size] = ms < DAY_MS ? (['hour', HOUR_MS] as const) : (['day', DAY_MS] as const)
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(
    Math.round(ms / size)
  )
}

/**
 * `/s/:token` (mock-up report-share.html C2–C3): a report someone shared by link, for anyone,
 * outside the shell and without signing in. An expired, cancelled or wrong link all say the same.
 */
@Component({
  selector: 'app-shared-report-page',
  imports: [
    TranslocoPipe,
    NgIcon,
    HlmButton,
    HlmSpinner,
    LanguageSwitch,
    SharedReportCard,
    EmptyState,
  ],
  providers: [provideIcons({ lucideClock, lucideCloudOff, lucideHourglass, lucideUnlink })],
  templateUrl: './shared-report-page.html',
})
export class SharedReportPage {
  private reportLinkService = inject(ReportLinkService)
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)
  private document = inject(DOCUMENT)
  private params = toSignal(inject(ActivatedRoute).paramMap)

  private token = computed(() => this.params()?.get('token') ?? '')
  private opened = signal<OpenedReport | null>(null)
  state = signal<'loading' | 'ready' | 'gone' | 'failed'>('loading')

  report = computed(() => {
    this.languageService.language()
    const opened = this.opened()
    return (
      opened &&
      reportTexts(opened.report, {
        limit: REPORT_LINK_ROWS,
        asOf: opened.createdAt,
        locale: this.languageService.locale(),
        t: (key, params) => this.transloco.translate(key, params),
      })
    )
  })
  dates = computed(() => {
    const opened = this.opened()
    if (!opened) {
      return null
    }
    const locale = this.languageService.locale()
    return {
      shared: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(opened.createdAt),
      left: timeLeft(opened.expiresAt - Date.now(), locale),
    }
  })

  constructor() {
    effect(() => void this.load(this.token()))
  }

  retry(): void {
    void this.load(this.token())
  }

  private async load(token: string): Promise<void> {
    this.opened.set(null)
    this.state.set('loading')
    try {
      const opened = await this.reportLinkService.open(token)
      if (token === this.token()) {
        this.opened.set(opened)
        this.state.set('ready')
      }
    } catch (error) {
      if (token === this.token()) {
        // 422: not even shaped like a token.
        this.state.set([404, 422].includes(toApiError(error).status) ? 'gone' : 'failed')
      }
    } finally {
      this.document.defaultView?.scrollTo({ top: 0 })
    }
  }
}
