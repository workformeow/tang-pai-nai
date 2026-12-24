import { Component, computed, inject, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronRight } from '@ng-icons/lucide'
import { CATEGORY_DEFAULT_ICON } from '@/core/category'
import { LanguageService } from '@/core/i18n'
import type { CategoryShare } from '@/core/report'
import { shareRows } from '@/features/reports/report-rows'
import { IconBadge } from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'

/**
 * A breakdown by category (report.md rules 4–6, owner's choice Q1-B in #10): a thin bar split
 * by category, then one row per category, largest first, each with a bar of its size in the
 * category's colour. The badge and the name carry identity (user colours may repeat). A row
 * opens the category's page.
 */
@Component({
  selector: 'app-report-share-list',
  imports: [RouterLink, NgIcon, IconBadge],
  providers: [provideIcons({ lucideChevronRight })],
  templateUrl: './share-list.html',
})
export class ReportShareList {
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)

  shares = input.required<readonly CategoryShare[]>()
  /** The whole the shares are of (the type's total, or the parent's). */
  total = input.required<number>()
  minorUnit = input.required<number>()
  /** Where a row leads: `<base>/<id>`, or `<base>/direct` for money on the parent itself. */
  base = input.required<string>()

  categoryIcon = CATEGORY_DEFAULT_ICON as UserIcon

  rows = computed(() => {
    this.languageService.language()
    const locale = this.languageService.locale()
    return shareRows(this.shares(), this.total(), this.minorUnit(), locale).map((row) => {
      const share = row.source
      const notes = [
        share.childCount > 0
          ? this.transloco.translate('reports.childCount', { count: share.childCount })
          : null,
        share.isHidden ? this.transloco.translate('reports.hidden') : null,
      ].filter((note) => note !== null)
      return {
        ...row,
        key: share.direct ? `${share.id}:direct` : share.id,
        link: `${this.base()}/${share.direct ? 'direct' : share.id}`,
        note: notes.join(' · '),
      }
    })
  })
}
