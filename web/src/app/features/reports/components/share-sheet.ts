import type { ElementRef } from '@angular/core'
import {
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
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCopy, lucideDownload, lucideShare2 } from '@ng-icons/lucide'
import { toast } from '@spartan-ng/brain/sonner'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { HlmSwitch } from '@spartan-ng/helm/switch'
import { imageFileName, IMAGE_ROWS, IMAGE_WIDTH } from '@/features/reports/report-image'
import type { ReportImage } from '@/features/reports/report-image'
import { ReportImageService } from '@/features/reports/report-image.service'
import { SheetFrame } from '@/shared/components/sheet'
import { canShareFile, deliverFile, toDay } from '@/shared/utils'

/** The picture on show: the file that is sent, and its address for the preview. */
interface Preview {
  file: File
  url: string
  transactionsTop: number | null
}

/**
 * "แชร์รายงาน" (mock-ups report-share.html A2 and report-share-2.html): a category report as a
 * picture. The preview is the very file that is sent; transactions are off each time it opens.
 */
@Component({
  selector: 'app-report-share-sheet',
  imports: [TranslocoPipe, NgIcon, HlmButton, HlmDrawerImports, HlmSwitch, SheetFrame],
  providers: [provideIcons({ lucideCopy, lucideDownload, lucideShare2 })],
  templateUrl: './share-sheet.html',
})
export class ReportShareSheet {
  private document = inject(DOCUMENT)
  private transloco = inject(TranslocoService)
  private reportImageService = inject(ReportImageService)

  open = model(false)
  report = input.required<ReportImage>()
  /** How many transactions the report has (the picture lists the newest `IMAGE_ROWS`). */
  count = input.required<number>()

  limit = IMAGE_ROWS
  showTransactions = linkedSignal({ source: this.open, computation: () => false })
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

  constructor() {
    effect((onCleanup) => {
      if (!this.open()) {
        return
      }
      const report = this.report()
      const withTransactions = this.showTransactions()
      let isStale = false
      onCleanup(() => (isStale = true))
      void this.draw(report, withTransactions, () => isStale)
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

  private async draw(
    report: ReportImage,
    withTransactions: boolean,
    isStale: () => boolean
  ): Promise<void> {
    this.isDrawing.set(true)
    this.failed.set(false)
    try {
      const { blob, transactionsTop } = await this.reportImageService.draw(report, withTransactions)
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
