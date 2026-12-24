import {
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import type { FormControl, FormGroup } from '@angular/forms'
import { NonNullableFormBuilder } from '@angular/forms'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideLink } from '@ng-icons/lucide'
import { toast } from '@spartan-ng/brain/sonner'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { HlmSpinner } from '@spartan-ng/helm/spinner'
import { HlmSwitch } from '@spartan-ng/helm/switch'
import { toApiError } from '@/core/api'
import { BOOK_LINK_DAYS, BookLinkService } from '@/core/book-link'
import type { BookLink, BookLinkView } from '@/core/book-link'
import { LanguageService } from '@/core/i18n'
import { WalletService } from '@/core/wallet'
import { daysOf, isBackwards, rangeOf, viewKey } from '@/features/account/book-link-view'
import type { LinkRange } from '@/features/account/book-link-view'
import { BookLinkRange } from '@/features/account/components/book-link-range'
import { FORM_IMPORTS, SegmentedField, ToggleListField } from '@/shared/components/form'
import type { ToggleListItem } from '@/shared/components/form'
import { WALLET_DEFAULT_ICON } from '@/shared/components/icon-badge'
import { LinkActions, LinkCard } from '@/shared/components/link-created'
import { keepWhileClosing, SheetFrame } from '@/shared/components/sheet'
import { Slide } from '@/shared/components/slide'
import { toDay } from '@/shared/utils'

/** What the sheet is for (mock-ups book-link.html S2, S4 and book-link-4.html B). */
export type BookLinkSheetState =
  { view: 'create'; book: { id: string; name: string } } | { view: 'edit'; link: BookLink }

type BookLinkFormGroup = FormGroup<{
  /** The wallets switched **off** (`app-toggle-list-field` keeps those). */
  offWalletIds: FormControl<string[]>
  showTransactions: FormControl<boolean>
  showNotes: FormControl<boolean>
  range: FormControl<LinkRange>
  /** A new link's life, or how long to renew one for. */
  days: FormControl<string>
}>

const DAY_MS = 24 * 60 * 60_000
const DEFAULT_DAYS = String(BOOK_LINK_DAYS[1])

/**
 * "ลิงก์ดูสมุด": makes a link to a book, or renews, changes and cancels one. Its address is known
 * only as it is made; changing what it shows keeps the address people already have.
 */
@Component({
  selector: 'app-book-link-sheet',
  imports: [
    TranslocoPipe,
    NgIcon,
    HlmButton,
    HlmDrawerImports,
    HlmSpinner,
    HlmSwitch,
    FORM_IMPORTS,
    BookLinkRange,
    SegmentedField,
    ToggleListField,
    LinkActions,
    LinkCard,
    SheetFrame,
    Slide,
  ],
  providers: [provideIcons({ lucideLink })],
  templateUrl: './book-link-sheet.html',
})
export class BookLinkSheet {
  bookLinkService = inject(BookLinkService)
  private walletService = inject(WalletService)
  languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)
  private document = inject(DOCUMENT)
  private nnfb = inject(NonNullableFormBuilder)

  state = input<BookLinkSheetState | null>(null)
  closed = output()
  /** The links changed on the server: whoever lists them reads them again. */
  changed = output()

  current = keepWhileClosing(this.state)
  view = signal<'form' | 'created' | 'confirm'>('form')
  url = signal('')
  /** The link's last day: a new one's once made, moved by renewing. */
  expiresAt = signal(0)
  busy = signal(false)
  error = signal<string | null>(null)

  today = signal(toDay())

  form: BookLinkFormGroup = this.nnfb.group({
    offWalletIds: this.nnfb.control<string[]>([]),
    showTransactions: this.nnfb.control(true),
    showNotes: this.nnfb.control(true),
    range: this.nnfb.control<LinkRange>(rangeOf(null, toDay())),
    days: this.nnfb.control(DEFAULT_DAYS),
  })
  private changes = toSignal(this.form.valueChanges)
  value = computed(() => {
    this.changes()
    return this.form.getRawValue()
  })

  book = computed(() => {
    const state = this.current()
    return state?.view === 'edit'
      ? { id: state.link.bookId, name: state.link.bookName }
      : (state?.book ?? { id: '', name: '' })
  })
  /** The book's open wallets (archived ones aren't offered). */
  private wallets = computed(() => this.walletService.openOf(this.book().id))
  walletItems = computed<ToggleListItem[]>(() =>
    this.wallets().map((wallet) => ({
      id: wallet.id,
      label: wallet.name,
      icon: wallet.icon,
      color: wallet.color,
      fallback: WALLET_DEFAULT_ICON,
    }))
  )
  picked = computed(() => {
    const off = new Set(this.value().offWalletIds)
    return this.walletItems().filter(({ id }) => !off.has(id))
  })
  pickedIds = computed(() => this.picked().map(({ id }) => id))
  dayOptions = computed(() => {
    this.languageService.language()
    return BOOK_LINK_DAYS.map((count) => ({
      value: String(count),
      label: this.transloco.translate(`reports.link.day${count === 1 ? 'One' : ''}`, { count }),
    }))
  })
  /** The last day of a link made or renewed now. */
  until = computed(() => this.date(Date.now() + Number(this.value().days) * DAY_MS, false))
  shown = computed(() => viewKey(this.value()))
  canSubmit = computed(
    () =>
      !this.busy() &&
      this.bookLinkService.canCall() &&
      this.picked().length > 0 &&
      !isBackwards(this.value().range)
  )

  constructor() {
    effect(() => {
      const state = this.state()
      if (state) {
        untracked(() => this.reset(state))
      }
    })
  }

  date(at: number, withTime = true): string {
    return new Intl.DateTimeFormat(this.languageService.locale(), {
      dateStyle: 'medium',
      ...(withTime ? { timeStyle: 'short' } : {}),
    }).format(at)
  }

  async submit(): Promise<void> {
    const state = this.current()
    if (!state || !this.canSubmit()) {
      return
    }
    const { showTransactions, showNotes, range, days } = this.form.getRawValue()
    const { from, to } = daysOf(range, this.today())
    const view: BookLinkView = {
      walletIds: this.pickedIds(),
      showTransactions,
      showNotes,
      showFrom: from,
      showTo: to,
    }
    if (state.view === 'edit') {
      await this.guard('bookLinks.saveFailed', async () => {
        await this.bookLinkService.update(state.link.id, view)
        toast.success(this.transloco.translate('bookLinks.saved'))
        this.closed.emit()
      })
      return
    }
    await this.guard('bookLinks.createFailed', async () => {
      const link = await this.bookLinkService.create({
        ...view,
        bookId: state.book.id,
        days: Number(days),
      })
      this.url.set(`${this.document.location.origin}/b/${link.token}`)
      this.expiresAt.set(link.expiresAt)
      this.view.set('created')
    })
  }

  /** At once, apart from "บันทึก": what the link shows stays as it was saved. */
  async renew(): Promise<void> {
    const state = this.current()
    if (state?.view === 'edit') {
      await this.guard('bookLinks.saveFailed', async () => {
        const link = await this.bookLinkService.renew(state.link.id, Number(this.value().days))
        this.expiresAt.set(link.expiresAt)
        toast.success(this.transloco.translate('bookLinks.renewed'))
      })
    }
  }

  async cancel(): Promise<void> {
    const state = this.current()
    if (state?.view === 'edit') {
      await this.guard('reportLinks.cancelFailed', async () => {
        await this.bookLinkService.cancel(state.link.id)
        this.tellGone('reportLinks.cancelled')
      })
    }
  }

  /** One call at a time; a link that is already gone closes the sheet and leaves the list. */
  private async guard(fallback: string, work: () => Promise<void>): Promise<void> {
    this.busy.set(true)
    this.error.set(null)
    try {
      await work()
      this.changed.emit()
    } catch (error) {
      if (this.current()?.view === 'edit' && toApiError(error).status === 404) {
        this.tellGone('bookLinks.gone')
        this.changed.emit()
      } else {
        this.error.set(this.bookLinkService.failure(error, fallback))
      }
    } finally {
      this.busy.set(false)
    }
  }

  private tellGone(key: string): void {
    toast.success(this.transloco.translate(key))
    this.closed.emit()
  }

  private reset(state: BookLinkSheetState): void {
    this.view.set('form')
    this.error.set(null)
    this.url.set('')
    const link = state.view === 'edit' ? state.link : null
    this.expiresAt.set(link?.expiresAt ?? 0)
    this.today.set(toDay())
    this.form.reset({
      offWalletIds: link
        ? this.wallets()
            .map(({ id }) => id)
            .filter((id) => !link.walletIds.includes(id))
        : [],
      showTransactions: link?.showTransactions ?? true,
      showNotes: link?.showNotes ?? true,
      range: rangeOf(link, this.today()),
      days: DEFAULT_DAYS,
    })
  }
}
