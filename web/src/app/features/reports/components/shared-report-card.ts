import { Component, computed, input } from '@angular/core'
import { CATEGORY_DEFAULT_ICON } from '@/core/category'
import type { ReportImage } from '@/features/reports/report-image'
import { CurrencyFlag } from '@/shared/components/currency-flag'
import { HeroCard } from '@/shared/components/hero-card'
import { IconBadge } from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'
import { DayCards, ShareBars } from '@/shared/components/read-rows'
import type { DayCard } from '@/shared/components/read-rows'

/**
 * A shared category report, to read only: what a link opens, and its preview in the share sheet.
 * The same content as the picture (`ReportImageService`); nothing in it leads anywhere.
 * `[reportFooter]` goes under the total, in the same card (the page says there how long it opens).
 */
@Component({
  selector: 'app-shared-report-card',
  imports: [CurrencyFlag, DayCards, HeroCard, IconBadge, ShareBars],
  host: { class: 'flex flex-col gap-3' },
  templateUrl: './shared-report-card.html',
  styleUrl: './hero.css',
})
export class SharedReportCard {
  report = input.required<ReportImage>()
  days = computed<DayCard[]>(() =>
    (this.report().transactions?.days ?? []).map(({ total, rows, ...group }) => ({
      ...group,
      totals: [total],
      rows: rows.map(({ item, amount, positive }) => ({
        icon: item.icon,
        color: item.color,
        name: item.name,
        note: item.note,
        amount,
        positive,
      })),
    }))
  )

  categoryIcon = CATEGORY_DEFAULT_ICON as UserIcon
}
