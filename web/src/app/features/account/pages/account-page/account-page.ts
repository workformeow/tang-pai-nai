import { Component, computed, effect, inject, signal, untracked } from '@angular/core'
import { Router, RouterLink } from '@angular/router'
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideChevronRight,
  lucideFileSpreadsheet,
  lucideHousePlus,
  lucideLogOut,
  lucidePalette,
  lucidePencil,
  lucideRepeat,
  lucideScrollText,
  lucideShapes,
  lucideTag,
  lucideShare2,
  lucideShieldCheck,
  lucideSmartphone,
  lucideUsers,
  lucideWallet,
} from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { HlmSpinner } from '@spartan-ng/helm/spinner'
import { AuthService, AuthStore, SIGN_IN_URL } from '@/core/auth'
import { BookService } from '@/core/book'
import { CategoryService } from '@/core/category'
import { LanguageService } from '@/core/i18n'
import { OfflineService, SyncService } from '@/core/offline'
import { DeviceStorageService } from '@/core/pwa'
import { SharingService } from '@/core/sharing'
import { TagService } from '@/core/tag'
import { ThemeService } from '@/core/theme'
import { WalletService } from '@/core/wallet'
import { ProfileSheet } from '@/features/account/components/profile-sheet'
import { IconBadge } from '@/shared/components/icon-badge'
import { SheetFrame } from '@/shared/components/sheet'

/** A row of the account page: a page to go to, with a short line on what's there. */
interface AccountItem {
  link: string
  icon: string
  label: string
  hint: string
  /** A count on the row (invitations to me, sharing.md). */
  badge?: number
  /** Demo rule 9: shown, but turned off, with "ใช้ไม่ได้ในโหมด Demo" as its hint. */
  disabled?: boolean
  /** User data shown instead of `label` (the current book's name); `label` stays its a11y name. */
  name?: string
  /** The book's own icon and colour in place of the grey square. */
  book?: { icon: string; color: string }
}

/** A card of rows under its title, `account.group.<key>`. */
interface AccountGroup {
  key: string
  items: AccountItem[]
}

@Component({
  selector: 'app-account-page',
  imports: [
    TranslocoPipe,
    RouterLink,
    NgIcon,
    HlmButton,
    HlmDrawerImports,
    HlmSpinner,
    IconBadge,
    ProfileSheet,
    SheetFrame,
  ],
  providers: [
    provideIcons({
      lucideChevronRight,
      lucideFileSpreadsheet,
      lucideHousePlus,
      lucideLogOut,
      lucidePalette,
      lucidePencil,
      lucideRepeat,
      lucideScrollText,
      lucideShapes,
      lucideTag,
      lucideShare2,
      lucideShieldCheck,
      lucideSmartphone,
      lucideUsers,
      lucideWallet,
    }),
  ],
  templateUrl: './account-page.html',
})
/**
 * The Account tab (owner's choice A1 in #7): who is signed in, then grouped rows that each open a
 * page (my data, account and security, settings), and sign-out.
 */
export class AccountPage {
  bookService = inject(BookService)
  private transloco = inject(TranslocoService)
  private themeService = inject(ThemeService)
  private languageService = inject(LanguageService)
  private deviceStorageService = inject(DeviceStorageService)
  private router = inject(Router)
  private authService = inject(AuthService)
  private offlineService = inject(OfflineService)
  syncService = inject(SyncService)
  authStore = inject(AuthStore)
  private sharingService = inject(SharingService)
  private walletService = inject(WalletService)
  private categoryService = inject(CategoryService)
  private tagService = inject(TagService)

  /** Sign-out asks first: it ends the session and wipes this device's copy of the data. */
  confirming = signal(false)
  /** The "แก้ไขโปรไฟล์" sheet (design A). */
  editingProfile = signal(false)
  isSigningOut = signal(false)
  signOutFailed = signal(false)
  /** Ops that would be lost by signing out now (still pending or rejected after a push). */
  unsynced = signal(0)
  /** Demo rules 9 and 12: sharing is off, and ออกจากระบบ becomes จบ Demo. */
  isDemo = computed(() => this.authStore.user()?.isDemo === true)

  groups = computed<AccountGroup[]>(() => {
    this.languageService.language() // re-translate on a language switch
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate(key, params)
    const book = this.bookService.current()
    const count = this.bookService.books().length
    const persisted = this.deviceStorageService.isPersisted()
    const none = t('account.booksNone')
    return [
      // The current book on its own, then what it holds: wallets and categories side by side, so
      // a category doesn't read as part of a wallet (owner's choice A1, account-wallets mock-up).
      {
        key: 'book',
        items: [
          book
            ? {
                link: '/account/books',
                icon: 'lucideUsers',
                label: 'account.books',
                name: book.name,
                book: { icon: book.icon, color: book.color },
                hint: t('account.bookHint', { count }),
              }
            : { link: '/account/books', icon: 'lucideUsers', label: 'account.books', hint: none },
        ],
      },
      {
        key: book ? 'inBook' : 'data',
        items: [
          {
            // The Wallets tab itself: one page for wallets, opened from here too.
            link: '/wallets',
            icon: 'lucideWallet',
            label: 'account.wallets',
            hint: book ? this.walletsHint(t) : none,
          },
          {
            link: '/account/categories',
            icon: 'lucideShapes',
            label: 'account.categories',
            hint: book
              ? t('account.categoriesHint', {
                  expense: this.categoryService.count('expense'),
                  income: this.categoryService.count('income'),
                })
              : none,
          },
          {
            link: '/account/tags',
            icon: 'lucideTag',
            label: 'account.tags',
            hint: book ? t('account.tagsHint', { count: this.tagService.items().length }) : none,
          },
          {
            link: '/account/sharing',
            icon: 'lucideShare2',
            label: 'account.sharing',
            hint: this.isDemo() ? t('demo.notAllowed') : book ? this.sharingHint(book.id, t) : none,
            badge: this.sharingService.inviteCount(),
            disabled: this.isDemo(),
          },
          {
            link: '/account/recurring',
            icon: 'lucideRepeat',
            label: 'account.recurring',
            hint: book
              ? t('account.recurringHint', { count: this.bookService.ruleCount(book.id) })
              : none,
          },
          {
            link: '/account/export',
            icon: 'lucideFileSpreadsheet',
            label: 'account.export',
            hint: book ? t('account.exportHint') : none,
          },
        ],
      },
      {
        key: 'security',
        items: [
          {
            link: '/account/security',
            icon: 'lucideShieldCheck',
            label: 'account.security',
            hint: t('account.securityHint'),
          },
        ],
      },
      {
        key: 'settings',
        items: [
          {
            link: '/account/appearance',
            icon: 'lucidePalette',
            label: 'account.appearance',
            hint: [
              this.languageService.language().label,
              t(`account.mode${capitalize(this.themeService.preference())}`),
              this.themeService.palette().label,
            ].join(' · '),
          },
          {
            link: '/account/install',
            icon: 'lucideHousePlus',
            label: 'account.install',
            hint: t(
              this.deviceStorageService.isInstalled()
                ? 'account.installedYes'
                : 'account.installHintNo'
            ),
          },
          {
            link: '/account/device',
            icon: 'lucideSmartphone',
            label: 'account.device',
            hint: [
              t(
                this.deviceStorageService.isInstalled()
                  ? 'account.installedYes'
                  : 'account.installedNo'
              ),
              t(
                persisted === true
                  ? 'account.persistentOnHint'
                  : persisted === false
                    ? 'account.persistentOffHint'
                    : 'account.persistentUnknownHint'
              ),
            ].join(' · '),
          },
        ],
      },
      {
        key: 'about',
        items: [
          {
            link: '/account/privacy',
            icon: 'lucideScrollText',
            label: 'account.privacy',
            hint: t('account.privacyHint'),
          },
        ],
      },
    ]
  })

  constructor() {
    // Fresh profile; the one from sign-in is shown meanwhile, and offline it simply stays.
    this.authService.loadMe().catch(() => undefined)
    // "แชร์กับ n คน" on the sharing row (sharing.md → Web screens): read online, kept in memory.
    effect(() => {
      const id = this.bookService.current()?.id
      // A shared book is the owner's to share (sharing rule 1).
      if (id && !this.bookService.isShared() && this.sharingService.canCall()) {
        untracked(() => void this.sharingService.loadOwner(id).catch(() => undefined))
      }
    })
  }

  private sharingHint(
    bookId: string,
    t: (key: string, params?: Record<string, unknown>) => string
  ): string {
    if (this.bookService.isShared()) {
      return t('account.sharingHintShared')
    }
    const count = this.sharingService.owner(bookId)?.members.length ?? 0
    if (count === 0) {
      return t('account.sharingHint')
    }
    return t(`account.sharingHintCount${count === 1 ? 'One' : ''}`, { count })
  }

  /** "ใช้อยู่ 3 ใบ · เก็บถาวร 1": the current book's open wallets, then archived ones if any. */
  private walletsHint(t: (key: string, params?: Record<string, unknown>) => string): string {
    const open = t('account.walletsHint', { count: this.walletService.openWallets().length })
    const archived = this.walletService.archived().length
    return archived > 0 ? `${open} · ${t('account.walletsArchived', { count: archived })}` : open
  }

  /** The avatar's letter: the name's first character (Thai or Latin). */
  initial(name: string): string {
    return [...name.trim()].at(0)?.toUpperCase() ?? ''
  }

  cancelSignOut(): void {
    this.confirming.set(false)
    this.unsynced.set(0)
    this.signOutFailed.set(false)
  }

  /** Demo rule 12: the account is deleted at once (no push first: it all goes), then the device. */
  async endDemo(): Promise<void> {
    this.isSigningOut.set(true)
    this.signOutFailed.set(false)
    try {
      await this.authService.endDemo()
      await this.offlineService.wipe()
      await this.router.navigateByUrl(SIGN_IN_URL, { replaceUrl: true })
    } catch {
      this.signOutFailed.set(true)
    } finally {
      this.isSigningOut.set(false)
    }
  }

  /** `confirmed`: the user already agreed to lose the ops that couldn't be pushed. */
  async signOut(confirmed: boolean): Promise<void> {
    this.isSigningOut.set(true)
    this.signOutFailed.set(false)
    try {
      // Rule 7: push the outbox first, and ask before losing what couldn't be pushed.
      const unsynced = await this.syncService.flush()
      if (unsynced > 0 && !confirmed) {
        this.unsynced.set(unsynced)
        return
      }
      this.unsynced.set(0)
      await this.authService.signOut()
      // Rule 7: this device forgets the signed-out user's data.
      await this.offlineService.wipe()
      await this.router.navigateByUrl(SIGN_IN_URL, { replaceUrl: true })
    } catch {
      this.signOutFailed.set(true)
    } finally {
      this.isSigningOut.set(false)
    }
  }
}

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
