import { Component, inject } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router } from '@angular/router'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronRight, lucidePlus, lucideTag } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { BookService } from '@/core/book'
import { TAG_LIMITS, TagService } from '@/core/tag'
import { TagSheet } from '@/features/account/components/tag-sheet'
import { EmptyState } from '@/shared/components/empty-state'
import { ListToolbar } from '@/shared/components/list-toolbar'

/**
 * ตั้งค่า › แท็ก (docs/features/tag.md → Web screens, C1): the book's tags by name, each with
 * how many rows carry it (never money: a tag's figures are in Reports), and "เพิ่มแท็ก".
 */
@Component({
  selector: 'app-tags-page',
  imports: [TranslocoPipe, NgIcon, HlmButton, EmptyState, ListToolbar, TagSheet],
  providers: [provideIcons({ lucideChevronRight, lucidePlus, lucideTag })],
  templateUrl: './tags-page.html',
})
export class TagsPage {
  tagService = inject(TagService)
  bookService = inject(BookService)
  private activatedRoute = inject(ActivatedRoute)
  private router = inject(Router)

  max = TAG_LIMITS.PER_BOOK

  constructor() {
    this.activatedRoute.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const fix = params.get('fix')
      if (fix) {
        this.tagService.openFix(fix)
        void this.router.navigate([], { queryParams: {}, replaceUrl: true })
      }
    })
  }
}
