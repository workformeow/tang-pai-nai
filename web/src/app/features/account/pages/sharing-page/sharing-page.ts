import { Component, computed, effect, inject, signal, untracked } from '@angular/core'
import { Router } from '@angular/router'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideChevronRight,
  lucideEllipsisVertical,
  lucideLink,
  lucideMail,
  lucideUserPlus,
} from '@ng-icons/lucide'
import { toast } from '@spartan-ng/brain/sonner'
import { HlmButton } from '@spartan-ng/helm/button'
import { BookService } from '@/core/book'
import { BookLinkService } from '@/core/book-link'
import type { BookLink } from '@/core/book-link'
import { LanguageService } from '@/core/i18n'
import { SharingService } from '@/core/sharing'
import type { InviteToMe, ShareGroup } from '@/core/sharing'
import { WalletService } from '@/core/wallet'
import { BookLinkRow } from '@/features/account/components/book-link-row'
import { BookLinkSheet } from '@/features/account/components/book-link-sheet'
import type { BookLinkSheetState } from '@/features/account/components/book-link-sheet'
import { ShareSheet } from '@/features/account/pages/sharing-page/share-sheet'
import type { ShareSheetState } from '@/features/account/pages/sharing-page/share-sheet'
import { IconBadge, WALLET_DEFAULT_ICON } from '@/shared/components/icon-badge'

/**
 * Account › แชร์กระเป๋า (docs/features/sharing.md → Web screens): invites to me, the two ways to share
 * the current book, everyone who can open it in one list (members, pending invites, links),
 * wallets shared with nobody, and what others share with me. Online only; offline it shows what was read this session.
 */
@Component({
  selector: 'app-sharing-page',
  imports: [TranslocoPipe, NgIcon, HlmButton, BookLinkRow, BookLinkSheet, IconBadge, ShareSheet],
  providers: [
    provideIcons({
      lucideChevronRight,
      lucideEllipsisVertical,
      lucideLink,
      lucideMail,
      lucideUserPlus,
    }),
  ],
  templateUrl: './sharing-page.html',
})
export class SharingPage {
  sharingService = inject(SharingService)
  private bookLinkService = inject(BookLinkService)
  private bookService = inject(BookService)
  private walletService = inject(WalletService)
  private languageService = inject(LanguageService)
  private transloco = inject(TranslocoService)
  private router = inject(Router)

  walletIcon = WALLET_DEFAULT_ICON
  sheet = signal<ShareSheetState | null>(null)
  linkSheet = signal<BookLinkSheetState | null>(null)
  busy = signal(false)
  loadError = signal<string | null>(null)

  book = this.bookService.current
  private owner = computed(() => {
    const id = this.book()?.id
    return id ? this.sharingService.owner(id) : null
  })
  members = computed(() => this.owner()?.members ?? [])
  pending = computed(() => this.owner()?.invites ?? [])
  unshared = computed(() =>
    (this.owner()?.unsharedWalletIds ?? [])
      .map((id) => this.walletService.byId(id))
      .filter((wallet) => wallet !== null)
  )
  /** `null` until read once. */
  private allLinks = signal<BookLink[] | null>(null)
  links = computed(() => (this.allLinks() ?? []).filter((link) => link.bookId === this.book()?.id))
  accessCount = computed(() => this.members().length + this.pending().length + this.links().length)
  /** Both lists are read, so an empty one really means nobody. */
  isLoaded = computed(() => this.owner() !== null && this.allLinks() !== null)
  invites = computed(() => this.sharingService.withMe()?.invites ?? [])
  groups = computed(() => this.sharingService.withMe()?.shares ?? [])

  constructor() {
    // Read again whenever the book changes or the network comes back.
    effect(() => {
      const id = this.book()?.id
      const online = this.sharingService.canCall()
      if (id && online) {
        untracked(() => void this.load(id))
      }
    })
  }

  initial(name: string): string {
    return [...name.trim()].at(0)?.toUpperCase() ?? '?'
  }

  date(at: number): string {
    return new Intl.DateTimeFormat(this.languageService.locale(), { dateStyle: 'medium' }).format(
      at
    )
  }

  walletCount(count: number): string {
    return this.transloco.translate(`sharing.walletCount${count === 1 ? 'One' : ''}`, { count })
  }

  names(invite: InviteToMe): string {
    return invite.wallets.map((wallet) => wallet.name).join(', ')
  }

  walletList(group: ShareGroup): string {
    return group.wallets.map((wallet) => wallet.name).join(', ')
  }

  async answer(invite: InviteToMe, accept: boolean): Promise<void> {
    this.busy.set(true)
    try {
      if (accept) {
        await this.sharingService.accept(invite.id)
        this.tellAccepted(invite)
      } else {
        await this.sharingService.decline(invite.id)
        toast.success(this.transloco.translate('sharing.declined'))
      }
    } catch (error) {
      toast.error(this.transloco.translate(this.sharingService.failure(error)))
    } finally {
      this.busy.set(false)
    }
  }

  /** Accepted: "เปิดสมุด" opens the book at once, a first book or not (sharing rule 6). */
  private tellAccepted(invite: InviteToMe): void {
    const group = this.sharingService.withMe()?.shares.find((g) => g.bookId === invite.book.id)
    toast.success(this.transloco.translate('sharing.accepted', { book: invite.book.name }), {
      action: group
        ? {
            label: this.transloco.translate('sharing.openBook'),
            onClick: () => {
              void this.sharingService.openShared(group)
              void this.router.navigateByUrl('/transactions')
            },
          }
        : undefined,
    })
  }

  async loadLinks(): Promise<void> {
    try {
      this.allLinks.set(await this.bookLinkService.list())
    } catch (error) {
      this.loadError.set(this.sharingService.failure(error))
    }
  }

  private async load(bookId: string): Promise<void> {
    try {
      await Promise.all([this.sharingService.loadOwner(bookId), this.sharingService.loadWithMe()])
      this.loadError.set(null)
    } catch (error) {
      this.loadError.set(this.sharingService.failure(error))
      return
    }
    await this.loadLinks()
  }
}
