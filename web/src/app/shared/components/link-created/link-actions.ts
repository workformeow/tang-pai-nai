import { Component, DOCUMENT, inject, input } from '@angular/core'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCopy, lucideShare2 } from '@ng-icons/lucide'
import { toast } from '@spartan-ng/brain/sonner'
import { HlmButton } from '@spartan-ng/helm/button'

/** "คัดลอก" and, where the browser can, "ส่งลิงก์": a sheet's footer once a link is made. */
@Component({
  selector: 'app-link-actions',
  imports: [TranslocoPipe, NgIcon, HlmButton],
  providers: [provideIcons({ lucideCopy, lucideShare2 })],
  host: { class: 'flex flex-1 gap-3' },
  templateUrl: './link-actions.html',
})
export class LinkActions {
  private transloco = inject(TranslocoService)
  url = input.required<string>()

  canSend = 'share' in (inject(DOCUMENT).defaultView?.navigator ?? {})

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.url())
      toast.success(this.transloco.translate('reports.link.copied'))
    } catch {
      toast.error(this.transloco.translate('reports.link.copyFailed'))
    }
  }

  async send(): Promise<void> {
    try {
      await navigator.share({ url: this.url() })
    } catch (error) {
      // Closing the phone's own sheet isn't a failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        await this.copy()
      }
    }
  }
}
