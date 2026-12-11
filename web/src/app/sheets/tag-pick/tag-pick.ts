import { Component, computed, inject, input, output, signal } from '@angular/core'
import { NonNullableFormBuilder, Validators } from '@angular/forms'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCheck, lucidePlus } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { TAG_LIMITS, tagNameFree, TagService } from '@/core/tag'
import type { TagOption } from '@/core/transaction'
import { ColorField, FORM_IMPORTS, InputField, withMessage } from '@/shared/components/form'
import { USER_COLORS } from '@/shared/components/icon-badge'
import { SheetFrame } from '@/shared/components/sheet'
import { tagTint } from '@/shared/components/tag-chip'

/**
 * The transaction sheet's tag view (tag → Web screens, A2–A3): the book's tags as chips to turn
 * on and off (at most 5), and "สร้างแท็กใหม่" to add one in place, chosen at once.
 */
@Component({
  selector: 'app-tag-pick',
  imports: [TranslocoPipe, NgIcon, SheetFrame, FORM_IMPORTS, InputField, ColorField, HlmButton],
  providers: [provideIcons({ lucideCheck, lucidePlus })],
  host: { class: 'flex min-h-0 flex-1 flex-col' },
  templateUrl: './tag-pick.html',
})
export class TagPick {
  private nnfb = inject(NonNullableFormBuilder)
  tagService = inject(TagService)

  /** The book's live tags, by name. */
  choices = input.required<TagOption[]>()
  /** The tags the row carries, in the order chosen. */
  chosen = input<string[]>([])
  /** The tags it now carries. */
  changed = output<string[]>()
  back = output()

  colors = USER_COLORS
  tint = tagTint
  max = TAG_LIMITS.PER_ROW
  nameMax = TAG_LIMITS.NAME_MAX
  /** "สร้างแท็กใหม่" is open. */
  creating = signal(false)

  form = this.nnfb.group({
    name: [
      '',
      [
        withMessage(Validators.required, 'tags.nameRequired'),
        withMessage(Validators.pattern(/\S/), 'tags.nameRequired'),
        Validators.maxLength(TAG_LIMITS.NAME_MAX),
        tagNameFree(this.tagService, () => null),
      ],
    ],
    color: [USER_COLORS[0] as string],
  })

  full = computed(() => this.chosen().length >= TAG_LIMITS.PER_ROW)

  isOn(id: string): boolean {
    return this.chosen().includes(id)
  }

  toggle(id: string): void {
    const chosen = this.chosen()
    if (chosen.includes(id)) {
      this.changed.emit(chosen.filter((item) => item !== id))
    } else if (!this.full()) {
      this.changed.emit([...chosen, id])
    }
  }

  startCreate(): void {
    // The next colour of the palette, so tags made one after another differ.
    const color = USER_COLORS[this.choices().length % USER_COLORS.length]
    this.form.reset({ name: '', color })
    this.creating.set(true)
  }

  /** Tag rules 2–3: a new tag of the book, chosen at once when there is room. */
  create(): void {
    if (this.form.invalid || this.tagService.atLimit()) {
      return
    }
    const id = this.tagService.save(null, this.form.getRawValue())
    if (!this.full()) {
      this.changed.emit([...this.chosen(), id])
    }
    this.creating.set(false)
  }
}
