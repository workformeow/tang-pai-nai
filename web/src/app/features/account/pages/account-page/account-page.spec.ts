import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { AuthService, AuthStore } from '@/core/auth'
import type { AuthUser } from '@/core/auth'
import { BookService } from '@/core/book'
import { CategoryService } from '@/core/category'
import th from '@/core/i18n/th.json'
import { provideNoLive } from '@/core/live/live-testing'
import { OfflineService, SyncService } from '@/core/offline'
import { DeviceStorageService } from '@/core/pwa'
import { TagService } from '@/core/tag'
import { PALETTES, ThemeService } from '@/core/theme'
import { TransactionService } from '@/core/transaction'
import { WalletService } from '@/core/wallet'
import { AccountPage } from './account-page'

describe('AccountPage', () => {
  let fixture: ComponentFixture<AccountPage>
  const authService = {
    loadMe: vi.fn(async () => Promise.resolve()),
    signOut: vi.fn(async () => Promise.resolve()),
    endDemo: vi.fn(async () => Promise.resolve()),
  }
  const offlineService = {
    wipe: vi.fn(async () => Promise.resolve()),
    changes: signal(0),
    sharedActive: signal(false),
  }
  /** The current book's wallets: three open, then archived ones as a test sets them. */
  const archived = signal<unknown[]>([])
  const syncService = {
    flush: vi.fn(async () => Promise.resolve(0)),
    serverTables: signal<readonly string[]>([]),
  }

  const page = () => fixture.nativeElement as HTMLElement
  const button = (label: string) =>
    [...page().querySelectorAll('button')].find((b) => b.textContent.trim() === label)
  /** The sign-out sheet renders into `document.body` (a drawer). */
  const sheet = () => document.body.querySelector('hlm-drawer-content')
  const sheetButton = (label: string) =>
    [...(sheet()?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === label)
  const settle = async () => {
    await fixture.whenStable()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    syncService.serverTables.set([])
    archived.set([])
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideNoLive(),
        provideRouter([]),
        { provide: AuthService, useValue: authService },
        { provide: OfflineService, useValue: offlineService },
        { provide: SyncService, useValue: syncService },
        { provide: TransactionService, useValue: { addPeople: vi.fn() } },
        {
          provide: BookService,
          useValue: {
            current: signal({ id: 'p1', name: 'ส่วนตัว', icon: 'lucideHouse', color: '#b45309' }),
            currentId: signal('p1'),
            isShared: signal(false),
            shared: signal(null),
            books: signal([{}, {}]),
          },
        },
        {
          provide: WalletService,
          useValue: { openWallets: signal([{}, {}, {}]), archived },
        },
        {
          provide: CategoryService,
          useValue: { count: (type: string) => (type === 'expense' ? 18 : 5) },
        },
        { provide: TagService, useValue: { items: signal([{}, {}]) } },
        {
          provide: DeviceStorageService,
          useValue: { isInstalled: signal(false), isPersisted: signal(null) },
        },
        {
          provide: ThemeService,
          useValue: {
            preference: signal('system'),
            palette: signal(PALETTES[0]),
            setPreference: vi.fn(),
            setPalette: vi.fn(),
          },
        },
      ],
    })
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true)
    fixture = TestBed.createComponent(AccountPage)
    fixture.detectChanges()
  })

  it('shows the current book on its own row, by its name, opening the books page', () => {
    const link = page().querySelector('a[href="/account/books"]')
    // "สมุด" stays the link's name for a screen reader, before the book's own name.
    expect(link?.querySelector('.sr-only')?.textContent).toBe(th.account.books)
    expect(link?.textContent).toContain('ส่วนตัว')
    expect(link?.textContent).toContain('ทั้งหมด 2 สมุด')
    expect(link?.querySelector('app-icon-badge')).toBeTruthy()
  })

  it('lists wallets first in "ข้อมูลในสมุดนี้", opening the page that manages them', () => {
    const link = page().querySelector('a[href="/account/wallets"]')
    expect(link?.closest('section')?.querySelector('h2')?.textContent.trim()).toBe(
      th.account.group.inBook
    )
    expect(link?.textContent).toContain(th.account.wallets)
    expect(link?.textContent).toContain('ใช้อยู่ 3 ใบ')
    expect(link?.textContent).not.toContain('เก็บถาวร')
    archived.set([{}])
    fixture.detectChanges()
    expect(link?.textContent).toContain('ใช้อยู่ 3 ใบ · เก็บถาวร 1')
  })

  it('opens "แก้ไขโปรไฟล์" from the name card on top (design A)', async () => {
    TestBed.inject(AuthStore).user.set({ displayName: 'mom', email: 'm@example.com' } as AuthUser)
    fixture.detectChanges()
    // Its name is its text: who is signed in, then the action (hidden beside the pencil).
    const card = [...page().querySelectorAll('button')].find((b) =>
      b.textContent.includes(th.profile.edit)
    ) as HTMLElement
    expect(card.hasAttribute('aria-label')).toBe(false)
    expect(card.textContent).toContain('mom')
    expect(card.textContent).toContain('m@example.com')
    card.click()
    await settle()
    expect(document.body.querySelector('hlm-drawer-content input')).toBeTruthy()
    expect(document.body.textContent).toContain(th.profile.name)
  })

  it('groups rows that each open a page, with a line on what is there (A1)', () => {
    const headings = [...page().querySelectorAll('h2')].map((h) => h.textContent.trim())
    expect(headings).toEqual([
      th.account.group.book,
      th.account.group.inBook,
      th.account.group.security,
      th.account.group.settings,
      th.account.group.about,
    ])
    const links = [...page().querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(links).toEqual([
      '/account/books',
      '/account/wallets',
      '/account/categories',
      '/account/tags',
      '/account/sharing',
      '/account/export',
      '/account/security',
      '/account/links',
      '/account/appearance',
      '/account/install',
      '/account/device',
      '/account/privacy',
    ])
    const text = page().textContent
    // Each row counts what the book holds; the heading already names the book.
    expect(text).toContain('รายจ่าย 18 · รายรับ 5')
    expect(text).toContain('ทั้งหมด 2 แท็ก')
    expect(text).toContain(th.account.sharingHint)
    expect(text).toContain(th.account.exportHint)
    // Data to look at, not settings (owner, 2026-12): on the Finance tab.
    expect(text).not.toContain(th.title.debts)
    expect(text).not.toContain(th.title.recurring)
    expect(text).not.toContain(th.title.events)
    expect(text).toContain('TH · ตามระบบ · Midnight Gold')
    // Install (install.md): not installed yet.
    expect(text).toContain(th.account.installHintNo)
    expect(text).toContain('เปิดในเบราว์เซอร์ · เบราว์เซอร์นี้ไม่รองรับ')
  })

  /** Opens the sheet from the page's button. */
  const openSheet = async () => {
    button(th.account.signOut)?.click()
    await settle()
  }
  /** Opens the sheet, then taps its own "ออกจากระบบ". */
  const confirmSignOut = async () => {
    await openSheet()
    sheetButton(th.account.signOut)?.click()
    await settle()
  }

  afterEach(() => {
    document.body.querySelectorAll('hlm-drawer-content').forEach((el) => el.remove())
  })

  it('asks in a sheet before signing out, and can cancel', async () => {
    await openSheet()
    expect(sheet()?.textContent).toContain(th.account.signOutConfirmText)
    expect(syncService.flush).not.toHaveBeenCalled()
    sheetButton(th.account.cancel)?.click()
    await settle()
    expect(authService.signOut).not.toHaveBeenCalled()
  })

  it('once confirmed, pushes first, then signs out and wipes (rule 7)', async () => {
    await confirmSignOut()
    expect(syncService.flush).toHaveBeenCalledOnce()
    expect(authService.signOut).toHaveBeenCalledOnce()
    expect(offlineService.wipe).toHaveBeenCalledOnce()
  })

  it('warns in the sheet before losing ops that could not be pushed; cancel resets it', async () => {
    syncService.flush.mockResolvedValue(2)
    await confirmSignOut()
    expect(sheet()?.textContent).toContain('ยังมี 2 รายการที่ยังไม่ได้ sync')
    expect(authService.signOut).not.toHaveBeenCalled()
    sheetButton(th.account.cancel)?.click()
    await settle()
    await openSheet()
    expect(sheet()?.textContent).toContain(th.account.signOutConfirmText)
    expect(sheet()?.textContent).not.toContain('ยังมี 2 รายการ')
  })

  it('signs out anyway once the loss is confirmed', async () => {
    syncService.flush.mockResolvedValue(1)
    await confirmSignOut()
    sheetButton(th.account.signOutUnsyncedConfirm)?.click()
    await settle()
    expect(authService.signOut).toHaveBeenCalledOnce()
    expect(offlineService.wipe).toHaveBeenCalledOnce()
  })

  describe('in a demo (docs/features/demo.md rules 9, 12)', () => {
    beforeEach(() => {
      TestBed.inject(AuthStore).user.set({
        displayName: 'ผู้ทดลองใช้',
        email: 'demo-1@demo.invalid',
        isDemo: true,
      } as AuthUser)
      fixture.detectChanges()
    })

    it('shows a demo line instead of the placeholder address', () => {
      expect(page().textContent).toContain(th.demo.profileLine)
      expect(page().textContent).not.toContain('demo.invalid')
    })

    it('shows sharing and shared links turned off, with the note and no link', () => {
      expect(page().querySelector('a[href="/account/sharing"]')).toBeNull()
      expect(page().querySelector('a[href="/account/links"]')).toBeNull()
      const rows = [...page().querySelectorAll('[aria-disabled="true"]')]
      expect(rows).toHaveLength(2)
      expect(rows[0].textContent).toContain(th.account.sharing)
      expect(rows[1].textContent).toContain(th.account.links)
      for (const row of rows) {
        expect(row.textContent).toContain(th.demo.notAllowed)
      }
    })

    it('ends the demo after asking once: deleted at once, the device wiped, no push first', async () => {
      button(th.demo.end)?.click()
      await settle()
      expect(sheet()?.textContent).toContain(th.demo.endConfirm)

      sheetButton(th.demo.end)?.click()
      await settle()

      expect(authService.endDemo).toHaveBeenCalledOnce()
      expect(authService.signOut).not.toHaveBeenCalled()
      expect(syncService.flush).not.toHaveBeenCalled()
      expect(offlineService.wipe).toHaveBeenCalledOnce()
    })
  })
})
