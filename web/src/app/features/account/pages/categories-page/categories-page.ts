import { CdkDrag, CdkDragHandle, CdkDragPlaceholder, CdkDropList } from '@angular/cdk/drag-drop'
import type { CdkDragDrop } from '@angular/cdk/drag-drop'
import { NgTemplateOutlet } from '@angular/common'
import { Component, computed, effect, inject, signal, untracked } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router } from '@angular/router'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronRight, lucideGripVertical, lucidePlus, lucideShapes } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { BookService } from '@/core/book'
import { CATEGORY_DEFAULT_ICON, CategoryService } from '@/core/category'
import type { Category, CategoryType } from '@/core/category'
import { LanguageService } from '@/core/i18n'
import { BookCard } from '@/features/account/components/book-card'
import { EmptyState } from '@/shared/components/empty-state'
import { IconBadge, userColor } from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'
import { ListToolbar } from '@/shared/components/list-toolbar'
import { LongPress } from '@/shared/components/long-press'
import { TabRow } from '@/shared/components/tab-row'
import type { TabRowOption } from '@/shared/components/tab-row'

/**
 * Account › หมวดหมู่ (docs/features/category.md → Web screens): the current book's categories
 * (the book shown on top opens the switch sheet), รายจ่าย / รายรับ tabs, parents with their
 * sub-categories, hidden ones in place and faded (rule 7, #27's L1), and an order mode (rule 10).
 */
@Component({
  selector: 'app-categories-page',
  imports: [
    NgTemplateOutlet,
    TranslocoPipe,
    NgIcon,
    HlmButton,
    BookCard,
    EmptyState,
    IconBadge,
    TabRow,
    ListToolbar,
    LongPress,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    CdkDragPlaceholder,
  ],
  providers: [
    provideIcons({
      lucideChevronRight,
      lucideGripVertical,
      lucidePlus,
      lucideShapes,
    }),
  ],
  templateUrl: './categories-page.html',
})
export class CategoriesPage {
  private route = inject(ActivatedRoute)
  private router = inject(Router)
  bookService = inject(BookService)
  categoryService = inject(CategoryService)
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)

  private types: readonly CategoryType[] = ['expense', 'income']
  defaultIcon = CATEGORY_DEFAULT_ICON as UserIcon
  /** The parent's colour as drawn, for its children's panel. */
  treeColor = userColor
  type = signal<CategoryType>('expense')
  ordering = signal(false)

  /** รายจ่าย (12) | รายรับ (5): each type with its categories. */
  typeTabs = computed((): TabRowOption<CategoryType>[] => {
    this.languageService.language()
    return this.types.map((type) => ({
      id: type,
      label: this.transloco.translate('categories.tabCount', {
        label: this.transloco.translate<string>('categories.' + type),
        count: this.categoryService.count(type),
      }),
    }))
  })
  /** Every category of the tab, hidden ones too. */
  tree = computed(() => this.categoryService.fullTree(this.type()))
  /**
   * The tab's hidden categories (rule 7): `self` when hidden on its own, `parent` for a child of
   * a hidden parent.
   */
  hidden = computed(() => {
    const hidden = new Map<string, 'self' | 'parent'>()
    for (const node of this.tree()) {
      const parentHidden = node.category.isHidden
      if (parentHidden) {
        hidden.set(node.category.id, 'self')
      }
      for (const child of node.children) {
        if (child.isHidden) {
          hidden.set(child.id, 'self')
        } else if (parentHidden) {
          hidden.set(child.id, 'parent')
        }
      }
    }
    return hidden
  })

  /** Touch: press and hold the handle before dragging, so scrolling the list still works. */
  dragDelay = { touch: 300, mouse: 0 }

  constructor() {
    // "Fix" in the sync sheet opens this page with the rejected op's id.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const fix = params.get('fix')
      if (fix) {
        this.categoryService.openFix(fix)
        void this.router.navigate([], { queryParams: {}, replaceUrl: true })
      }
    })
    // A category made in the other type (a copy, #26) shows its tab; one made before this page
    // opened doesn't move it.
    const before = untracked(this.categoryService.created)
    effect(() => {
      const created = this.categoryService.created()
      if (created && created !== before) {
        untracked(() => this.type.set(created.type))
      }
    })
  }

  /** A long press on a row (DESIGN.md §8): the shortcut to the ⇅ button. */
  startOrdering(): void {
    if (this.categoryService.canWrite()) {
      this.ordering.set(true)
    }
  }

  /** ＋ (the list toolbar or the empty state): a new top-level category of the tab. */
  add(): void {
    this.categoryService.open({ mode: 'create', type: this.type(), parentId: null })
  }

  selectType(type: CategoryType): void {
    this.type.set(type)
  }

  dropParent(event: CdkDragDrop<unknown>): void {
    const parent = this.tree().at(event.previousIndex)?.category
    if (parent) {
      this.categoryService.moveTo(parent.id, event.currentIndex)
    }
  }

  dropChild(parentId: string, event: CdkDragDrop<unknown>): void {
    const node = this.tree().find((item) => item.category.id === parentId)
    const child = node?.children.at(event.previousIndex)
    if (child) {
      this.categoryService.moveTo(child.id, event.currentIndex)
    }
  }

  /** The handle's keyboard way (DESIGN.md §8: a drag is never the only way). */
  moveBy(event: Event, category: Category, step: -1 | 1): void {
    event.preventDefault()
    // The row's place now among its siblings, not the rendered one.
    const siblings =
      category.parentId === null
        ? this.tree().map((node) => node.category)
        : (this.tree().find((node) => node.category.id === category.parentId)?.children ?? [])
    const index = siblings.findIndex((item) => item.id === category.id)
    this.categoryService.moveTo(category.id, index + step)
    const target = event.target
    queueMicrotask(() => target instanceof HTMLElement && target.focus())
  }
}
