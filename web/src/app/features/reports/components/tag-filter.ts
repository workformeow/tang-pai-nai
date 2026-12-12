import { Component, computed, input, output, signal } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCheck, lucideChevronDown, lucideTag, lucideX } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { TAG_NONE } from '@/core/transaction'
import type { TagOption } from '@/core/transaction'
import { SheetFrame } from '@/shared/components/sheet'
import { tagText, tagTint } from '@/shared/components/tag-chip'

/**
 * The Reports tag filter (tag.md → Reports, R1): a chip in the summary card's header, "ทุกแท็ก ▾",
 * the one chosen tag, or "n แท็ก" for several (owner, 2026-12: a count, not every name), with ×;
 * and its sheet: tick any tags (a row with any of them counts), or "ไม่มีแท็ก" alone.
 */
@Component({
  selector: 'app-report-tag-filter',
  imports: [TranslocoPipe, NgIcon, HlmButton, HlmDrawerImports, SheetFrame],
  providers: [provideIcons({ lucideCheck, lucideChevronDown, lucideTag, lucideX })],
  templateUrl: './tag-filter.html',
})
export class TagFilter {
  /** The book's live tags, by name. */
  options = input.required<TagOption[]>()
  /** Tag ids, `[TAG_NONE]`, or empty for all. */
  active = input<readonly string[]>([])
  /** Tag ids, `[TAG_NONE]`, or empty for all. */
  chosen = output<readonly string[]>()

  none = TAG_NONE
  open = signal(false)
  /** The sheet's ticks until "ดูรายงาน"; closing the sheet any other way drops them. */
  draft = signal<readonly string[]>([])
  tint = tagTint
  text = tagText

  /** The chosen live tags, in the options' order. */
  tags = computed(() => this.options().filter((option) => this.active().includes(option.id)))
  /** Up to three dots for the chip of several tags. */
  dots = computed(() => this.tags().slice(0, 3))
  isNone = computed(() => this.active().includes(TAG_NONE))
  draftCount = computed(() => this.draft().filter((id) => id !== TAG_NONE).length)

  show(): void {
    this.draft.set(this.active())
    this.open.set(true)
  }

  /** Ticks or unticks a tag; "ไม่มีแท็ก" goes alone, so ticking either clears the other. */
  toggle(id: string): void {
    const draft = this.draft()
    if (id === TAG_NONE) {
      this.draft.set(draft.includes(TAG_NONE) ? [] : [TAG_NONE])
      return
    }
    const tags = draft.filter((tag) => tag !== TAG_NONE)
    this.draft.set(tags.includes(id) ? tags.filter((tag) => tag !== id) : [...tags, id])
  }

  isTicked(id: string): boolean {
    return this.draft().includes(id)
  }

  apply(): void {
    this.chosen.emit(this.draft())
    this.open.set(false)
  }
}
