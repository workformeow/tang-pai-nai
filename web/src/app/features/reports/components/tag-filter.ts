import { Component, input, output, signal } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCheck, lucideChevronDown, lucideTag, lucideX } from '@ng-icons/lucide'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { TAG_NONE } from '@/core/transaction'
import type { TagOption } from '@/core/transaction'
import { SheetFrame } from '@/shared/components/sheet'
import { tagText, tagTint } from '@/shared/components/tag-chip'

/**
 * The Reports tag filter (tag.md → Reports, R1): a chip under the period strip, "ทุกแท็ก ▾"
 * or the chosen tag with ×, and its sheet: all, one tag, or "ไม่มีแท็ก".
 */
@Component({
  selector: 'app-report-tag-filter',
  imports: [TranslocoPipe, NgIcon, HlmDrawerImports, SheetFrame],
  providers: [provideIcons({ lucideCheck, lucideChevronDown, lucideTag, lucideX })],
  templateUrl: './tag-filter.html',
})
export class TagFilter {
  /** The book's live tags, by name. */
  options = input.required<TagOption[]>()
  /** A tag id, `TAG_NONE`, or null for all. */
  active = input<string | null>(null)
  /** A tag id, `TAG_NONE`, or null for all. */
  chosen = output<string | null>()

  none = TAG_NONE
  open = signal(false)
  tint = tagTint
  text = tagText

  /** The chosen live tag; null for all or "ไม่มีแท็ก". */
  tag(): TagOption | null {
    return this.options().find((option) => option.id === this.active()) ?? null
  }

  choose(value: string | null): void {
    this.chosen.emit(value)
    this.open.set(false)
  }
}
