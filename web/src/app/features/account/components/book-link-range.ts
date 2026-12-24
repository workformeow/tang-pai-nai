import { Component, computed, DOCUMENT, inject, input, output, signal } from '@angular/core'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideCalendar,
  lucideCalendarRange,
  lucideCheck,
  lucideChevronDown,
  lucideX,
} from '@ng-icons/lucide'
import { LanguageService } from '@/core/i18n'
import { TransactionService } from '@/core/transaction'
import { daysOf, isBackwards, RANGE_CHOICES } from '@/features/account/book-link-view'
import type { LinkRange, RangeChoice } from '@/features/account/book-link-view'
import { fromDay } from '@/shared/utils'

/**
 * "ช่วงที่ให้ดู" (mock-up book-link-4.html B): the days a book link shows, as one row that folds
 * open to the ready-made ranges. "กำหนดเอง" adds two dates; the last one may be left at "ล่าสุด".
 */
@Component({
  selector: 'app-book-link-range',
  imports: [TranslocoPipe, NgIcon],
  providers: [
    provideIcons({
      lucideCalendar,
      lucideCalendarRange,
      lucideCheck,
      lucideChevronDown,
      lucideX,
    }),
  ],
  host: { class: 'block' },
  templateUrl: './book-link-range.html',
})
export class BookLinkRange {
  private languageService = inject(LanguageService)
  private transactionService = inject(TransactionService)
  private transloco = inject(TranslocoService)
  private window = inject(DOCUMENT).defaultView

  value = input.required<LinkRange>()
  today = input.required<string>()
  bookId = input.required<string>()
  /** The wallets the link shows: only their transactions are counted. */
  walletIds = input.required<readonly string[]>()
  changed = output<LinkRange>()

  isOpen = signal(false)
  isBackwards = computed(() => isBackwards(this.value()))

  private format = computed(() => {
    this.languageService.language()
    return new Intl.DateTimeFormat(this.languageService.locale(), { dateStyle: 'medium' })
  })
  /** Each choice with the day it starts on, so it can be told before it is chosen. */
  choices = computed(() =>
    RANGE_CHOICES.map((id) => {
      const { from } = daysOf({ choice: id, from: '', to: '' }, this.today())
      return { id, since: from ? this.since(from) : '' }
    })
  )
  ends = computed(() => {
    const { from, to } = this.value()
    const text = (day: string) => (day ? this.format().format(fromDay(day)) : '')
    return [
      { id: 'from' as const, day: from, text: text(from) },
      { id: 'to' as const, day: to, text: text(to) },
    ]
  })
  /** "ตั้งแต่ 1 ต.ค. 2026 · 18 รายการ". */
  summary = computed(() => {
    const { from, to } = daysOf(this.value(), this.today())
    const days =
      from && to
        ? `${this.format().format(fromDay(from))} – ${this.format().format(fromDay(to))}`
        : from
          ? this.since(from)
          : this.transloco.translate('bookLinks.rangeEvery')
    if (this.isBackwards()) {
      return days
    }
    const count = this.transactionService.count(this.bookId(), this.walletIds(), { from, to })
    const rows = this.transloco.translate(`bookLinks.rangeCount${count === 1 ? 'One' : ''}`, {
      count: count.toLocaleString(this.languageService.locale()),
    })
    return `${days} · ${rows}`
  })

  choose(choice: RangeChoice): void {
    this.isOpen.set(false)
    this.changed.emit({ ...this.value(), choice })
  }

  pick(end: 'from' | 'to', event: Event): void {
    const field = event.target as HTMLInputElement
    if (end === 'from' && !field.value) {
      // A range has to start somewhere: a cleared picker changes nothing.
      field.value = this.value().from
      return
    }
    this.changed.emit({ ...this.value(), choice: 'custom', [end]: field.value })
  }

  /** With a mouse, a click on a date field only focuses it; a phone opens its picker by itself. */
  openPicker(event: Event): void {
    if (this.window?.matchMedia('(pointer: fine)').matches) {
      try {
        ;(event.target as HTMLInputElement).showPicker()
      } catch {
        // An old browser: the date can still be typed.
      }
    }
  }

  private since(day: string): string {
    return this.transloco.translate('bookLinks.rangeSince', {
      date: this.format().format(fromDay(day)),
    })
  }
}
