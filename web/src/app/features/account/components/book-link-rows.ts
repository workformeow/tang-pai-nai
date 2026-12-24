import { Component, inject, input, output } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronRight, lucideLink } from '@ng-icons/lucide'
import type { BookLink } from '@/core/book-link'
import { LanguageService } from '@/core/i18n'
import { viewKey } from '@/features/account/book-link-view'

/** Book links as rows: on แชร์กระเป๋า by the day each was made, on ลิงก์ที่แชร์ by book. */
@Component({
  selector: 'app-book-link-rows',
  imports: [TranslocoPipe, NgIcon],
  providers: [provideIcons({ lucideChevronRight, lucideLink })],
  templateUrl: './book-link-rows.html',
})
export class BookLinkRows {
  private languageService = inject(LanguageService)
  links = input.required<readonly BookLink[]>()
  named = input<'day' | 'book'>('day')
  choose = output<BookLink>()

  shown = viewKey

  date(at: number): string {
    return new Intl.DateTimeFormat(this.languageService.locale(), { dateStyle: 'medium' }).format(
      at
    )
  }
}
