import { Component, computed, effect, inject, signal, untracked } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms'
import type { ValidatorFn } from '@angular/forms'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideCheck,
  lucideChevronRight,
  lucideCopyPlus,
  lucideEye,
  lucideEyeOff,
  lucideFolderInput,
  lucideMerge,
  lucideTrash2,
} from '@ng-icons/lucide'
import { toast } from '@spartan-ng/brain/sonner'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { BookService } from '@/core/book'
import { CATEGORY_DEFAULT_ICON, CATEGORY_LIMITS, CategoryService } from '@/core/category'
import type { Category, CategorySheetState, CategoryType, CategoryValues } from '@/core/category'
import { LanguageService } from '@/core/i18n'
import { WalletService } from '@/core/wallet'
import {
  ColorField,
  FORM_IMPORTS,
  IconField,
  NameIconField,
  SegmentedField,
  ToggleListField,
  withMessage,
} from '@/shared/components/form'
import type { ToggleListItem } from '@/shared/components/form'
import {
  CATEGORY_ICON_GROUPS,
  IconBadge,
  USER_COLORS,
  userColor,
  WALLET_DEFAULT_ICON,
} from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'
import { keepWhileClosing, SheetFrame } from '@/shared/components/sheet'
import { Slide } from '@/shared/components/slide'
import type { SelectOption } from '@/shared/types'
import { CategoryMerge } from '@/sheets/category-merge/category-merge'
import { CategoryMove } from '@/sheets/category-move/category-move'
import type { CategoryFormGroup } from './category-form.type'

type View = 'form' | 'icons' | 'parent' | 'wallets' | 'merge' | 'move' | 'confirmDelete'

type ActionId = 'copy' | 'move' | 'merge' | 'hide' | 'delete'

/** A row of "จัดการหมวดหมู่": what it does in words, and why it can't when it can't. */
interface CategoryAction {
  id: ActionId
  icon: string
  label: string
  note: string | null
  disabled: boolean
  destructive: boolean
}

/**
 * The category form (docs/features/category.md → Web screens), a compact sheet (DESIGN.md §6):
 * icon + name, the type, the parent category (a picker view) and "ใช้ในกระเป๋า"; the icon opens
 * an icon-and-colour view. Create, edit, "fix" a rejected op. In edit mode "จัดการหมวดหมู่" lists
 * the actions as labelled rows: copy to the other type (a create form filled from this one, ‹
 * back to it), move ("ย้ายรายการ", `CategoryMove`), merge (`CategoryMerge`, rule 15), hide or
 * show (rule 7), and delete last (after a confirm view; faded with the reason when it can't). A
 * name held by a hidden category offers to show that one instead (rule 2). Opened through
 * `CategoryService.open()`; the shell loads it on first use.
 */
@Component({
  selector: 'app-category-sheet',
  imports: [
    FORM_IMPORTS,
    ReactiveFormsModule,
    TranslocoPipe,
    NgIcon,
    NameIconField,
    SegmentedField,
    ToggleListField,
    IconField,
    ColorField,
    IconBadge,
    HlmButton,
    HlmDrawerImports,
    SheetFrame,
    Slide,
    CategoryMove,
    CategoryMerge,
  ],
  providers: [
    provideIcons({
      lucideCheck,
      lucideChevronRight,
      lucideCopyPlus,
      lucideEye,
      lucideEyeOff,
      lucideFolderInput,
      lucideMerge,
      lucideTrash2,
    }),
  ],
  templateUrl: './category-sheet.html',
})
export class CategorySheet {
  private nnfb = inject(NonNullableFormBuilder)
  private transloco = inject(TranslocoService)
  private languageService = inject(LanguageService)
  categoryService = inject(CategoryService)
  private walletService = inject(WalletService)
  private bookService = inject(BookService)

  iconGroups = CATEGORY_ICON_GROUPS
  defaultIcon = CATEGORY_DEFAULT_ICON as UserIcon
  colors = USER_COLORS

  // ── The sheet ─────────────────────────────────────────────────────────────

  /** What the sheet is open for; null = closed. Set by `CategoryService.open()`. */
  state = keepWhileClosing(this.categoryService.sheet)
  open = signal(false)
  view = signal<View>('form')
  /** The category a create was copied from (‹ goes back to it), else null. */
  copyOf = computed(() => {
    const state = this.state()
    return state?.mode === 'create' ? (state.copyOf ?? null) : null
  })
  /**
   * How deep the view is: a deeper one slides in from the right, going back from the left. A
   * copy's form sits one step past the category it came from.
   */
  depth = computed(() => (this.copyOf() ? 1 : 0) + (this.view() === 'form' ? 0 : 1))

  // ── Mode: what is being created or edited ─────────────────────────────────

  /** The category being edited (edit and fix), null when creating. */
  editingId = computed(() => {
    const state = this.state()
    return state && state.mode !== 'create' ? state.id : null
  })
  /** The live category behind an edit (a refused create has none). */
  editing = computed(() => {
    const id = this.editingId()
    return id ? this.categoryService.byId(id) : null
  })
  editingName = computed(() => this.editing()?.name ?? '')
  /** The book the name must be unique in (rule 2). */
  private bookId = computed(() => {
    const state = this.state()
    if (state?.mode === 'fix') {
      return this.editing()?.bookId ?? state.bookId
    }
    return this.editing()?.bookId ?? null
  })
  /** Live sub-categories: the row keeps its type and parent, and can't be deleted (rules 3–6). */
  childCount = computed(() => {
    const id = this.editingId()
    return id ? this.categoryService.childrenOf(id).length : 0
  })
  /** Rules 4 and 6 (#8): with transactions it keeps its type and can't be deleted. */
  used = computed(() => this.categoryService.hasTransactions(this.editingId()))
  usedCount = computed(() => this.categoryService.transactionCount(this.editingId()))
  /** Rule 15: there is a category to merge into. */
  canMerge = computed(() => {
    const id = this.editing()?.id
    return id ? this.categoryService.mergeTargets(id).length > 0 : false
  })
  /** "จัดการหมวดหมู่" of the category being edited; rows that can't apply are left out. */
  actions = computed<CategoryAction[]>(() => {
    const category = this.editing()
    if (!category) {
      return []
    }
    this.languageService.language()
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate(key, params)
    const readOnly = !this.categoryService.canWrite()
    const used = this.used()
    const children = this.childCount()
    const transactions = this.usedCount()
    const row = (
      id: ActionId,
      icon: string,
      label: string,
      note: string | null,
      disabled = readOnly
    ): CategoryAction => ({ id, icon, label, note, disabled, destructive: id === 'delete' })
    const actions: CategoryAction[] = []
    if (!category.isHidden) {
      const to = category.type === 'income' ? 'categories.copyToExpense' : 'categories.copyToIncome'
      actions.push(row('copy', 'lucideCopyPlus', t(to), t('categories.copyNote')))
    }
    if (used) {
      const note = transactions > 0 ? t('categories.moveNote', { count: transactions }) : null
      actions.push(row('move', 'lucideFolderInput', t('categories.moveAction'), note))
    }
    if (this.canMerge() && (used || children > 0)) {
      actions.push(
        row('merge', 'lucideMerge', t('categories.mergeAction'), t('categories.mergeNote'))
      )
    }
    const hideNote =
      category.parentId === null && children > 0
        ? t('categories.hideNoteWithChildren', { count: children })
        : t('categories.hideNote')
    actions.push(
      category.isHidden
        ? row('hide', 'lucideEye', t('categories.show'), t('categories.showNote'))
        : row('hide', 'lucideEyeOff', t('categories.hide'), hideNote)
    )
    const blocked =
      children > 0
        ? t('categories.deleteHasChildren', { count: children })
        : used
          ? t('categories.deleteUsed', { count: transactions })
          : null
    actions.push(
      row('delete', 'lucideTrash2', t('categories.delete'), blocked, readOnly || blocked !== null)
    )
    return actions
  })
  heading = computed(() => {
    switch (this.state()?.mode) {
      case 'edit':
        return 'categories.editHeading'
      case 'fix':
        return 'categories.fixHeading'
      default:
        return 'categories.createHeading'
    }
  })

  // ── The form ──────────────────────────────────────────────────────────────

  // Rule 2: a hidden category holds its name too; the message says so (#27).
  private nameFree: ValidatorFn = (control) => {
    const parent = control.parent?.getRawValue() as { type?: string; parentId?: string } | undefined
    const holder =
      typeof control.value === 'string'
        ? this.holderOf(control.value, parent?.type ?? 'expense', parent?.parentId ?? '')
        : null
    if (!holder) {
      return null
    }
    return { nameTaken: holder.isHidden ? 'categories.nameTakenHidden' : 'categories.nameTaken' }
  }

  form: CategoryFormGroup = this.nnfb.group({
    name: [
      '',
      [
        withMessage(Validators.required, 'categories.nameRequired'),
        withMessage(Validators.pattern(/\S/), 'categories.nameRequired'),
        Validators.maxLength(CATEGORY_LIMITS.NAME_MAX),
        this.nameFree,
      ],
    ],
    icon: [CATEGORY_DEFAULT_ICON as string],
    color: [USER_COLORS[0] as string],
    type: ['expense'],
    parentId: [''],
    unusedIn: this.nnfb.control<string[]>([]),
  })

  /**
   * The form fields the computed rows read, raw (the type control can be disabled). Set from the
   * form's own valueChanges and by `start()`.
   */
  private formValue = signal<{
    name: string
    type: string
    parentId: string
    unusedIn: readonly string[]
  }>({ name: '', type: 'expense', parentId: '', unusedIn: [] })

  /** The hidden category holding the typed name (rule 2): the form offers to show it instead. */
  hiddenHolder = computed(() => {
    const { name, type, parentId } = this.formValue()
    const holder = this.holderOf(name, type, parentId)
    return holder?.isHidden ? holder : null
  })

  // ── Type and parent ───────────────────────────────────────────────────────

  typeOptions = computed<SelectOption[]>(() => {
    this.languageService.language()
    return [
      { value: 'expense', label: this.transloco.translate('categories.expense') },
      { value: 'income', label: this.transloco.translate('categories.income') },
    ]
  })
  /** Why the type can't change, if it can't. */
  typeNote = computed(() => {
    if (this.childCount() > 0) {
      return 'categories.typeLocked'
    }
    if (this.used()) {
      return 'categories.typeUsed'
    }
    return this.formValue().parentId ? 'categories.typeFollowsParent' : null
  })
  /** The type's top-level shown categories, without this one (rule 3). */
  parentOptions = computed(() =>
    this.categoryService.parents(this.formValue().type as CategoryType, this.editingId())
  )
  parentName = computed(() => {
    const id = this.formValue().parentId
    return id ? (this.categoryService.byId(id)?.name ?? null) : null
  })

  // ── "ใช้ในกระเป๋า" (rule 13) ─────────────────────────────────────────────────

  /**
   * The book's open wallets with a switch each; a wallet that doesn't use the chosen parent shows
   * this one off, locked.
   */
  walletItems = computed<ToggleListItem[]>(() => {
    const bookId = this.bookId() ?? this.bookService.current()?.id
    if (!bookId) {
      return []
    }
    const parentId = this.formValue().parentId
    this.languageService.language()
    const note = this.transloco.translate('categories.unusedWithParent')
    return this.walletService.openOf(bookId).map((wallet) => ({
      id: wallet.id,
      label: wallet.name,
      icon: wallet.icon,
      color: userColor(wallet.color),
      fallback: WALLET_DEFAULT_ICON,
      lockedNote: parentId && wallet.unusedCategoryIds.includes(parentId) ? note : null,
    }))
  })
  /** "ทุกกระเป๋า" or "3 จาก 5 กระเป๋า". */
  usedIn = computed(() => {
    const items = this.walletItems()
    const off = this.formValue().unusedIn
    return {
      used: items.filter((item) => !item.lockedNote && !off.includes(item.id)).length,
      total: items.length,
    }
  })

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const { name, type, parentId, unusedIn } = this.form.getRawValue()
      this.formValue.set({ name, type, parentId, unusedIn })
    })
    // A parent belongs to one type: another type starts at the top level (rule 4).
    this.form.controls.type.valueChanges.pipe(takeUntilDestroyed()).subscribe((type) => {
      const parentId = this.form.controls.parentId.value
      if (parentId && this.categoryService.byId(parentId)?.type !== type) {
        this.form.controls.parentId.setValue('')
      }
      this.form.controls.name.updateValueAndValidity()
    })
    this.form.controls.parentId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.syncTypeLock()
      this.form.controls.name.updateValueAndValidity()
    })
    effect(() => {
      const state = this.categoryService.sheet()
      untracked(() => {
        if (state) {
          this.start(state)
        }
        this.open.set(state !== null)
      })
    })
  }

  // ── Template actions ──────────────────────────────────────────────────────

  /** A row of "จัดการหมวดหมู่". */
  run(action: ActionId): void {
    const id = this.editingId()
    switch (action) {
      case 'copy':
        if (id) {
          this.categoryService.openCopy(id)
        }
        return
      case 'hide':
        this.toggleHidden()
        return
      case 'delete':
        this.view.set('confirmDelete')
        return
      default:
        this.view.set(action)
    }
  }

  /** ✕ closes; ‹ on a copy goes back to the category it came from (unsaved input goes). */
  leading(): void {
    const copyOf = this.copyOf()
    if (copyOf && this.categoryService.byId(copyOf)) {
      this.categoryService.open({ mode: 'edit', id: copyOf })
    } else {
      this.finish()
    }
  }

  pickParent(id: string): void {
    this.form.controls.parentId.setValue(id)
    this.form.controls.parentId.markAsDirty()
    this.view.set('form')
  }

  save(): void {
    const state = this.state()
    if (!state || this.form.invalid || !this.categoryService.canWrite()) {
      return
    }
    const value = this.form.getRawValue()
    const values: CategoryValues = {
      name: value.name,
      icon: value.icon,
      color: value.color,
      type: value.type === 'income' ? 'income' : 'expense',
      parentId: value.parentId || null,
    }
    if (state.mode === 'fix') {
      this.categoryService.save(state.id, values, state.opId, state.bookId, value.unusedIn)
    } else {
      const id = this.categoryService.save(
        this.editingId(),
        values,
        null,
        undefined,
        value.unusedIn
      )
      if (state.mode === 'create') {
        this.categoryService.created.set({ id, type: values.type })
      }
    }
    toast.success(
      this.transloco.translate(state.mode === 'create' ? 'categories.created' : 'categories.saved')
    )
    this.finish()
  }

  /**
   * Rule 7: hide in every wallet (or show again) at once, with "undo" in the toast. The form stays
   * open, its "ใช้ในกระเป๋า" saying "ซ่อนอยู่" (mock-up 1b).
   */
  toggleHidden(): void {
    const category = this.editing()
    if (!category) {
      return
    }
    const hidden = !category.isHidden
    const children = category.parentId === null ? this.childCount() : 0
    this.categoryService.setHidden(category.id, hidden)
    const key = !hidden
      ? 'categories.shownToast'
      : children > 0
        ? 'categories.hiddenWithChildrenToast'
        : 'categories.hiddenToast'
    toast(this.transloco.translate(key, { name: category.name, count: children }), {
      action: {
        label: this.transloco.translate('categories.undo'),
        onClick: () => this.categoryService.setHidden(category.id, !hidden),
      },
    })
  }

  /** Rule 2: the typed name is a hidden category's; show that one and open it instead. */
  showHolder(holder: Category): void {
    this.categoryService.setHidden(holder.id, false)
    toast(this.transloco.translate('categories.shownToast', { name: holder.name }))
    this.categoryService.open({ mode: 'edit', id: holder.id })
  }

  remove(): void {
    const id = this.editingId()
    if (id) {
      const name = this.editingName()
      this.categoryService.remove(id)
      toast(this.transloco.translate('categories.deleted', { name }))
    }
    this.finish()
  }

  /** Saved, deleted, ✕, a swipe down, the backdrop or Escape: unsaved input goes (DESIGN.md §6). */
  finish(): void {
    this.form.markAsPristine()
    this.categoryService.sheet.set(null)
  }

  // ── Opening the sheet: the form starts from the state ─────────────────────

  private start(state: CategorySheetState): void {
    this.view.set('form')
    if (state.mode === 'create') {
      // A copy takes the source's name, icon and colour; the type and parent come in the state.
      const source = state.copyOf ? this.categoryService.byId(state.copyOf) : null
      this.form.reset({
        name: source?.name ?? '',
        icon: source?.icon ?? CATEGORY_DEFAULT_ICON,
        color: source ? userColor(source.color) : USER_COLORS[USER_COLORS.length - 1],
        type: state.type,
        parentId: state.parentId ?? '',
        unusedIn: [],
      })
    } else if (state.mode === 'fix') {
      this.form.reset({
        ...this.toForm(state.values),
        unusedIn: this.categoryService.unusedIn(state.id, state.bookId),
      })
      this.form.markAllAsTouched()
      this.form.markAsDirty()
    } else {
      const category = this.categoryService.byId(state.id)
      if (!category) {
        this.categoryService.sheet.set(null)
        return
      }
      this.form.reset({
        ...this.toForm(category),
        unusedIn: this.categoryService.unusedIn(category.id, category.bookId),
      })
    }
    const { name, type, parentId, unusedIn } = this.form.getRawValue()
    this.formValue.set({ name, type, parentId, unusedIn })
    this.syncTypeLock()
  }

  private toForm(values: CategoryValues) {
    return {
      name: values.name,
      icon: values.icon,
      color: userColor(values.color),
      type: values.type,
      parentId: values.parentId ?? '',
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /** The other category holding `name` among the siblings the form points at (rule 2), or null. */
  private holderOf(name: string, type: string, parentId: string): Category | null {
    if (!name.trim()) {
      return null
    }
    return this.categoryService.nameHolder(
      name,
      type as CategoryType,
      parentId || null,
      this.editingId(),
      this.bookId() ?? undefined
    )
  }

  /** A child's type is its parent's, and a parent with children keeps its type (rule 4). */
  private syncTypeLock(): void {
    const type = this.form.controls.type
    const parentId = this.form.controls.parentId.value
    const parent = parentId ? this.categoryService.byId(parentId) : null
    if (parent && type.value !== parent.type) {
      type.setValue(parent.type, { emitEvent: false })
    }
    // Recurring rule 15: a live rule on it fixes its type too.
    const locked =
      parent !== null ||
      this.childCount() > 0 ||
      this.used() ||
      this.categoryService.ruleCount(this.editingId()) > 0
    if (locked && type.enabled) {
      type.disable({ emitEvent: false })
    } else if (!locked && type.disabled) {
      type.enable({ emitEvent: false })
    }
  }
}
