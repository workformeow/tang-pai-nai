import { Component, inject, input } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronDown } from '@ng-icons/lucide'
import { BookService } from '@/core/book'
import { IconBadge } from '@/shared/components/icon-badge'

/** The book a page is about, on top of the page; a tap opens the switch sheet. */
@Component({
  selector: 'app-book-card',
  imports: [TranslocoPipe, NgIcon, IconBadge],
  providers: [provideIcons({ lucideChevronDown })],
  host: { class: 'flex flex-col' },
  templateUrl: './book-card.html',
})
export class BookCard {
  bookService = inject(BookService)

  /** The small line over the book's name. e.g. "หมวดหมู่ของสมุด" */
  label = input.required<string>()
}
