import { Component, computed, inject, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronRight } from '@ng-icons/lucide'
import { CATEGORY_DEFAULT_ICON } from '@/core/category'
import { LanguageService } from '@/core/i18n'
import type { NetShare } from '@/core/report'
import { IconBadge, userColor } from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'
import { formatAmount } from '@/shared/utils'

/**
 * The สุทธิ breakdown (net view, option A of round 1): every category in one list, income and
 * expense of the same name netted, furthest from 0 first. Each bar grows from the middle: left
 * in the expense colour for money spent, right in the income colour for money received. A row
 * that pairs two categories says both sides ("จ่าย ฿3,000 · รับ ฿1,000"); a row opens the
 * category page of its larger side.
 */
@Component({
  selector: 'app-report-net-list',
  imports: [RouterLink, TranslocoPipe, NgIcon, IconBadge],
  providers: [provideIcons({ lucideChevronRight })],
  templateUrl: './net-list.html',
})
export class ReportNetList {
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)

  shares = input.required<readonly NetShare[]>()
  minorUnit = input.required<number>()

  categoryIcon = CATEGORY_DEFAULT_ICON as UserIcon

  rows = computed(() => {
    this.languageService.language()
    const locale = this.languageService.locale()
    const shares = this.shares()
    const format = (minor: number, signed = false) =>
      formatAmount(minor, this.minorUnit(), locale, signed)
    const largest = Math.max(1, ...shares.map((share) => Math.abs(share.net)))
    return shares.map((share) => ({
      key: share.key,
      link: `/reports/category/${share.categoryId}`,
      name: share.name,
      icon: share.icon,
      color: userColor(share.color),
      net: share.net,
      money: format(share.net, true),
      // Half the track at most: the bar starts at the middle.
      size: (Math.abs(share.net) / largest) * 50,
      note:
        share.income > 0 && share.expense > 0
          ? this.transloco.translate('reports.netPair', {
              expense: format(share.expense),
              income: format(share.income),
            })
          : '',
    }))
  })
}
