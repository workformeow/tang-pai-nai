import type { ElementRef, WritableSignal } from '@angular/core'
import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  signal,
  viewChild,
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCopy, lucideDownload, lucideLink, lucideShare2 } from '@ng-icons/lucide'
import { toast } from '@spartan-ng/brain/sonner'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { HlmSpinner } from '@spartan-ng/helm/spinner'
import { HlmSwitch } from '@spartan-ng/helm/switch'
import { isUnreachable, toApiError } from '@/core/api'
import { AuthStore } from '@/core/auth'
import { LanguageService } from '@/core/i18n'
import { REPORT_LINK_DAYS, REPORT_LINK_ROWS, ReportLinkService } from '@/core/report-link'
import type { CreatedReportLink, SharedReport } from '@/core/report-link'
import { SharedReportCard } from '@/features/reports/components/shared-report-card'
import { imageFileName, IMAGE_ROWS, IMAGE_WIDTH } from '@/features/reports/report-image'
import type { ReportImage } from '@/features/reports/report-image'
import { ReportImageService } from '@/features/reports/report-image.service'
import { reportTexts } from '@/features/reports/shared-report'
import { FadeIn } from '@/shared/components/fade'
import { SegmentedField } from '@/shared/components/form'
import { SheetFrame, SheetSwitch } from '@/shared/components/sheet'
import { Slide } from '@/shared/components/slide'
import { canShareFile, deliverFile, toDay } from '@/shared/utils'

/** The picture on show: the file that is sent, and its address for the preview. */
interface Preview {
  file: File
  url: string
  transactionsTop: number | null
}

/** A link just made: the only time its address is known. */
interface Created extends CreatedReportLink {
  url: string
  report: SharedReport
}

const DAY_MS = 24 * 60 * 60_000
const DEFAULT_DAYS = String(REPORT_LINK_DAYS[1])

/**
 * A choice that starts over each time the sheet opens, not as it closes: the sheet slides down
 * showing what it showed.
 */
const freshOnOpen = <T>(open: () => boolean, start: T): WritableSignal<T> =>
  linkedSignal<boolean, T>({
    source: open,
    computation: (isOpen, previous) => (isOpen || !previous ? start : previous.value),
  })

/**
 * "แชร์รายงาน" (mock-ups report-share.html A2, C1 and report-share-2.html): a category report as a
 * picture, or as a link anyone can open for some days. A picture's preview is the very file that
 * is sent. It opens on the picture, with transactions off, every time; while they are off they
 * aren't in what is sent at all.
 */
@Component({
  selector: 'app-report-share-sheet',
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    NgIcon,
    HlmButton,
    HlmDrawerImports,
    HlmSpinner,
    HlmSwitch,
    SegmentedField,
    SharedReportCard,
    SheetFrame,
    SheetSwitch,
    FadeIn,
    Slide,
  ],
  providers: [provideIcons({ lucideCopy, lucideDownload, lucideLink, lucideShare2 })],
  templateUrl: './share-sheet.html',
})
export class ReportShareSheet {
  private document = inject(DOCUMENT)
  private transloco = inject(TranslocoService)
  private languageService = inject(LanguageService)
  private authStore = inject(AuthStore)
  private reportImageService = inject(ReportImageService)
  private reportLinkService = inject(ReportLinkService)

  open = model(false)
  report = input.required<SharedReport>()

  /** Demo rule 9: nothing of a demo is put online, so a link can be looked at but not made. */
  isDemo = computed(() => this.authStore.user()?.isDemo === true)
  mode = freshOnOpen<'image' | 'link'>(this.open, 'image')
  modes = computed(() => {
    this.languageService.language()
    return (['image', 'link'] as const).map((id) => ({
      id,
      label: this.transloco.translate(`reports.share.${id}`),
    }))
  })
  showTransactions = freshOnOpen(this.open, false)
  count = computed(() => this.report().transactions?.count ?? 0)
  /** The most transactions that go out: a picture's, or a link's. */
  limit = computed(() => (this.mode() === 'image' ? IMAGE_ROWS : REPORT_LINK_ROWS))
  /** What goes out: without the transactions unless the person turned them on. */
  private chosen = computed<SharedReport>(() => {
    const report = this.report()
    return this.showTransactions() ? report : { ...report, transactions: null }
  })
  texts = computed(() => {
    this.languageService.language()
    return reportTexts(this.chosen(), {
      limit: this.limit(),
      asOf: Date.now(),
      locale: this.languageService.locale(),
      t: (key, params) => this.transloco.translate(key, params),
    })
  })

  preview = signal<Preview | null>(null)
  /** Until the picture matches the choices, nothing can be sent. */
  isDrawing = signal(false)
  failed = signal(false)
  isReady = computed(() => this.preview() !== null && !this.isDrawing() && !this.failed())
  canShare = computed(() => {
    const preview = this.preview()
    return preview !== null && canShareFile(this.document, preview.file)
  })
  canCopy =
    'ClipboardItem' in (this.document.defaultView ?? {}) &&
    'clipboard' in (this.document.defaultView?.navigator ?? {})
  private frame = viewChild<ElementRef<HTMLElement>>('frame')

  days = inject(NonNullableFormBuilder).control(DEFAULT_DAYS)
  dayOptions = computed(() => {
    this.languageService.language()
    return REPORT_LINK_DAYS.map((count) => ({
      value: String(count),
      label: this.transloco.translate(`reports.link.day${count === 1 ? 'One' : ''}`, { count }),
    }))
  })
  private daysValue = toSignal(this.days.valueChanges, { initialValue: DEFAULT_DAYS })
  /** The day the link would stop working. */
  until = computed(() => this.date(Date.now() + Number(this.daysValue()) * DAY_MS, false))
  isCreating = signal(false)
  canCreate = computed(
    () => !this.isDemo() && !this.isCreating() && this.reportLinkService.canCall()
  )
  /** Under the days: why no link can be made, or until when it would work. */
  linkNote = computed(() =>
    this.isDemo()
      ? 'demo.notAllowed'
      : this.reportLinkService.canCall()
        ? 'reports.link.note'
        : 'reports.link.needsOnline'
  )
  createError = freshOnOpen<string | null>(this.open, null)
  created = freshOnOpen<Created | null>(this.open, null)
  canSendLink = 'share' in (this.document.defaultView?.navigator ?? {})

  constructor() {
    effect((onCleanup) => {
      if (!this.open() || this.mode() !== 'image') {
        return
      }
      const texts = this.texts()
      let isStale = false
      onCleanup(() => (isStale = true))
      void this.draw(texts, () => isStale)
    })
    effect(() => {
      if (this.open()) {
        this.days.setValue(DEFAULT_DAYS)
      }
    })
    // Turning transactions on brings them into a link's preview (a picture's: `imageLoaded`).
    afterRenderEffect(() => {
      const frame = this.frame()?.nativeElement
      if (frame && this.mode() === 'link' && this.showTransactions()) {
        const heading = frame.querySelector('.shared-transactions')
        if (heading) {
          const top = heading.getBoundingClientRect().top - frame.getBoundingClientRect().top
          frame.scrollTo({ top: frame.scrollTop + top - 12 })
        }
      }
    })
    inject(DestroyRef).onDestroy(() => this.show(null))
  }

  /** Turning transactions on brings them into the preview. */
  imageLoaded(image: HTMLImageElement): void {
    const top = this.preview()?.transactionsTop ?? null
    if (top !== null) {
      this.frame()?.nativeElement.scrollTo({ top: (top * image.clientWidth) / IMAGE_WIDTH })
    }
  }

  async send(): Promise<void> {
    const preview = this.preview()
    if (!preview || !this.isReady()) {
      return
    }
    if ((await deliverFile(this.document, preview.file)) === 'saved') {
      toast.success(this.transloco.translate('reports.share.saved'))
    }
  }

  async copy(): Promise<void> {
    const preview = this.preview()
    if (!preview || !this.isReady()) {
      return
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': preview.file })])
      toast.success(this.transloco.translate('reports.share.copied'))
    } catch {
      toast.error(this.transloco.translate('reports.share.copyFailed'))
    }
  }

  async createLink(): Promise<void> {
    if (!this.canCreate()) {
      return
    }
    const report = this.chosen()
    this.isCreating.set(true)
    this.createError.set(null)
    try {
      const link = await this.reportLinkService.create(report, Number(this.days.value))
      const url = `${this.document.location.origin}/s/${link.token}`
      this.created.set({ ...link, url, report })
    } catch (error) {
      const apiError = toApiError(error)
      this.createError.set(
        isUnreachable(apiError)
          ? 'reports.link.needsOnline'
          : apiError.code === 'REPORT_LINK_LIMIT'
            ? 'reports.link.limit'
            : 'reports.link.createFailed'
      )
    } finally {
      this.isCreating.set(false)
    }
  }

  async copyLink(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url)
      toast.success(this.transloco.translate('reports.link.copied'))
    } catch {
      toast.error(this.transloco.translate('reports.link.copyFailed'))
    }
  }

  async sendLink(url: string): Promise<void> {
    try {
      await navigator.share({ url })
    } catch (error) {
      // Closing the phone's own sheet isn't a failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        await this.copyLink(url)
      }
    }
  }

  date(at: number, withTime = true): string {
    return new Intl.DateTimeFormat(this.languageService.locale(), {
      dateStyle: 'medium',
      ...(withTime ? { timeStyle: 'short' } : {}),
    }).format(at)
  }

  private async draw(texts: ReportImage, isStale: () => boolean): Promise<void> {
    this.isDrawing.set(true)
    this.failed.set(false)
    try {
      const { blob, transactionsTop } = await this.reportImageService.draw(texts)
      if (!isStale()) {
        const file = new File([blob], imageFileName(toDay()), { type: 'image/png' })
        this.show({ file, url: URL.createObjectURL(file), transactionsTop })
      }
    } catch (error) {
      if (!isStale()) {
        console.error('Drawing the report failed', error)
        this.failed.set(true)
      }
    } finally {
      if (!isStale()) {
        this.isDrawing.set(false)
      }
    }
  }

  private show(next: Preview | null): void {
    const previous = this.preview()
    this.preview.set(next)
    if (previous) {
      URL.revokeObjectURL(previous.url)
    }
  }
}
