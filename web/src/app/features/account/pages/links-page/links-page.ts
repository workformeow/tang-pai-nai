import { Component, computed, effect, inject, signal, untracked } from '@angular/core'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideLink } from '@ng-icons/lucide'
import { toast } from '@spartan-ng/brain/sonner'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmSpinner } from '@spartan-ng/helm/spinner'
import { toApiError } from '@/core/api'
import { BookLinkService } from '@/core/book-link'
import type { BookLink } from '@/core/book-link'
import { LanguageService } from '@/core/i18n'
import { ReportLinkService, sharedPeriodName } from '@/core/report-link'
import type { ReportLink } from '@/core/report-link'
import { BookLinkRows } from '@/features/account/components/book-link-rows'
import { BookLinkSheet } from '@/features/account/components/book-link-sheet'
import type { BookLinkSheetState } from '@/features/account/components/book-link-sheet'
import { EmptyState } from '@/shared/components/empty-state'

/**
 * Account › ลิงก์ที่แชร์ (mock-up report-share.html C4): the links of mine that still open,
 * to a book (its sheet renews, changes or cancels it) or a report ("ยกเลิกลิงก์"). Read online each time; an address can't be shown again (only its hash is kept).
 */
@Component({
  selector: 'app-links-page',
  imports: [TranslocoPipe, NgIcon, HlmButton, HlmSpinner, BookLinkRows, BookLinkSheet, EmptyState],
  providers: [provideIcons({ lucideLink })],
  templateUrl: './links-page.html',
})
export class LinksPage {
  reportLinkService = inject(ReportLinkService)
  private bookLinkService = inject(BookLinkService)
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)

  private links = signal<ReportLink[] | null>(null)
  /** Every book's. */
  bookLinks = signal<BookLink[]>([])
  sheet = signal<BookLinkSheetState | null>(null)
  loadFailed = signal(false)
  /** The link being cancelled. */
  cancelling = signal<string | null>(null)

  rows = computed(() => {
    this.languageService.language()
    const locale = this.languageService.locale()
    const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
    return (
      this.links()?.map((link) => ({
        id: link.id,
        name: `${link.name} · ${sharedPeriodName(link.period, locale, (key) => this.transloco.translate(key))}`,
        withTransactions: link.withTransactions,
        until: date.format(link.expiresAt),
      })) ?? null
    )
  })

  constructor() {
    effect(() => {
      if (this.reportLinkService.canCall()) {
        untracked(() => void this.load())
      }
    })
  }

  async load(): Promise<void> {
    this.loadFailed.set(false)
    try {
      const [links, bookLinks] = await Promise.all([
        this.reportLinkService.list(),
        this.bookLinkService.list(),
      ])
      this.links.set(links)
      this.bookLinks.set(bookLinks)
    } catch {
      this.loadFailed.set(true)
    }
  }

  async cancel(id: string): Promise<void> {
    this.cancelling.set(id)
    try {
      await this.reportLinkService.cancel(id)
      this.remove(id)
    } catch (error) {
      // Already gone (expired, or cancelled on another device): what was asked for.
      if (toApiError(error).status === 404) {
        this.remove(id)
      } else {
        toast.error(this.transloco.translate('reportLinks.cancelFailed'))
      }
    } finally {
      this.cancelling.set(null)
    }
  }

  private remove(id: string): void {
    this.links.update((links) => links?.filter((link) => link.id !== id) ?? null)
    toast.success(this.transloco.translate('reportLinks.cancelled'))
  }
}
