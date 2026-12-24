import { Component, input } from '@angular/core'
import { IconBadge } from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'

/** One day of a shared page, its figures already text. */
export interface DayCard {
  day: string
  number: string
  title: string
  subtitle: string
  /** The day's net, one line per currency. */
  totals: string[]
  rows: {
    icon: string
    color: string
    name: string
    note: string
    amount: string
    positive: boolean
  }[]
}

/** Transactions by day on a page opened by link: to read only, nothing leads anywhere. */
@Component({
  selector: 'app-day-cards',
  imports: [IconBadge],
  host: { class: 'flex flex-col gap-3' },
  templateUrl: './day-cards.html',
})
export class DayCards {
  days = input.required<readonly DayCard[]>()
  /** The badge of an icon this version doesn't know. */
  fallback = input.required<UserIcon>()
}
