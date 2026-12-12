import { Component, computed, effect, inject, signal, untracked } from '@angular/core'
import { NonNullableFormBuilder, Validators } from '@angular/forms'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideTrash2 } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { TAG_LIMITS, tagNameFree, TagService } from '@/core/tag'
import { ColorField, FORM_IMPORTS, InputField, withMessage } from '@/shared/components/form'
import { USER_COLORS } from '@/shared/components/icon-badge'
import { keepWhileClosing, SheetFrame } from '@/shared/components/sheet'
import { Slide } from '@/shared/components/slide'

/**
 * The tag sheet of ตั้งค่า › แท็ก (tag.md → Web screens, C2–C3): name and colour; on edit
 * "ลบแท็ก", which asks first and writes only the tag's tombstone (tag rule 7).
 */
@Component({
  selector: 'app-tag-sheet',
  imports: [
    Slide,
    TranslocoPipe,
    NgIcon,
    HlmButton,
    HlmDrawerImports,
    SheetFrame,
    FORM_IMPORTS,
    InputField,
    ColorField,
  ],
  providers: [provideIcons({ lucideTrash2 })],
  templateUrl: './tag-sheet.html',
})
export class TagSheet {
  private nnfb = inject(NonNullableFormBuilder)
  tagService = inject(TagService)

  state = keepWhileClosing(this.tagService.sheet)
  open = computed(() => this.tagService.sheet() !== null)
  view = signal<'form' | 'confirmDelete'>('form')
  /** 0 = the form, 1 = the delete confirm: the drawer slides between them. */
  depth = computed(() => (this.view() === 'form' ? 0 : 1))
  colors = USER_COLORS
  nameMax = TAG_LIMITS.NAME_MAX

  /** The tag being edited; null when adding. */
  editingId = computed(() => {
    const state = this.state()
    return state && state.mode !== 'create' ? state.id : null
  })
  editing = computed(() => this.editingId() !== null && this.state()?.mode === 'edit')
  heading = computed(() => (this.editingId() ? 'tags.edit' : 'tags.add'))
  /** Live rows carrying it (the delete confirm). */
  count = computed(() => {
    const id = this.editingId()
    return this.tagService.items().find((item) => item.tag.id === id)?.count ?? 0
  })

  form = this.nnfb.group({
    name: [
      '',
      [
        withMessage(Validators.required, 'tags.nameRequired'),
        withMessage(Validators.pattern(/\S/), 'tags.nameRequired'),
        Validators.maxLength(TAG_LIMITS.NAME_MAX),
        tagNameFree(this.tagService, () => this.editingId()),
      ],
    ],
    color: [USER_COLORS[0] as string],
  })

  constructor() {
    effect(() => {
      const state = this.tagService.sheet()
      if (state) {
        untracked(() => this.start())
      }
    })
  }

  save(): void {
    const state = this.state()
    if (!state || this.form.invalid || !this.tagService.canWrite()) {
      return
    }
    this.tagService.save(
      this.editingId(),
      this.form.getRawValue(),
      state.mode === 'fix' ? state.opId : null
    )
    this.finish()
  }

  remove(): void {
    const id = this.editingId()
    if (id) {
      this.tagService.remove(id)
    }
    this.finish()
  }

  finish(): void {
    this.form.markAsPristine()
    this.tagService.sheet.set(null)
  }

  private start(): void {
    const state = this.tagService.sheet()
    this.view.set('form')
    if (!state || state.mode === 'create') {
      const color = USER_COLORS[this.tagService.items().length % USER_COLORS.length]
      this.form.reset({ name: '', color })
      return
    }
    const source =
      state.mode === 'fix' ? this.tagService.refused(state.opId) : this.tagService.byId(state.id)
    this.form.reset({
      name: typeof source?.['name'] === 'string' ? source['name'] : '',
      color: typeof source?.['color'] === 'string' ? source['color'] : USER_COLORS[0],
    })
    if (state.mode === 'fix') {
      this.form.markAllAsTouched()
      this.form.markAsDirty()
    }
  }
}
