import { Component, inject, input, output } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronRight, lucideLink } from '@ng-icons/lucide'
import type { BookLink } from '@/core/book-link'
import { LanguageService } from '@/core/i18n'
import { viewKey } from '@/features/account/book-link-view'

/** A book link in a list: on แชร์กระเป๋า told apart by its days, on ลิงก์ที่แชร์ by its book. */
@Component({
  selector: 'app-book-link-row',
  imports: [TranslocoPipe, NgIcon],
  providers: [provideIcons({ lucideChevronRight, lucideLink })],
  templateUrl: './book-link-row.html',
})
export class BookLinkRow {
  private languageService = inject(LanguageService)
  link = input.required<BookLink>()
  named = input<'days' | 'book'>('days')
  choose = output()

  shown = viewKey

  date(at: number): string {
    return new Intl.DateTimeFormat(this.languageService.locale(), { dateStyle: 'medium' }).format(
      at
    )
  }

  /** The day without its year, short enough to sit beside the end date. */
  day(at: number): string {
    return new Intl.DateTimeFormat(this.languageService.locale(), {
      day: 'numeric',
      month: 'short',
    }).format(at)
  }
}
