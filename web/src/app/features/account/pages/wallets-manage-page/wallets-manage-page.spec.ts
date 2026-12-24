import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { AuthStore } from '@/core/auth'
import type { AuthUser } from '@/core/auth'
import th from '@/core/i18n/th.json'
import { NetworkStatusService } from '@/core/network'
import { findOp, OfflineService, putRow, SyncService } from '@/core/offline'
import type { LocalDatabase } from '@/core/offline'
import { openTestDatabase } from '@/core/offline/testing-db'
import { WalletService } from '@/core/wallet'
import { WalletsManagePage } from './wallets-manage-page'

/** Press and hold for the long press (DESIGN.md §8): jsdom has no PointerEvent. */
const holdDown = (element: Element | undefined) => {
  vi.useFakeTimers()
  element?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }))
  vi.advanceTimersByTime(500)
  vi.useRealTimers()
  element?.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
  ;(element as HTMLElement | undefined)?.click()
}

describe('WalletsManagePage', () => {
  let fixture: ComponentFixture<WalletsManagePage>
  let db: LocalDatabase
  let wallets: WalletService
  const changes = signal(0)

  const offline = {
    isOpen: signal(true),
    sharedActive: signal(false),
    leaveShared: () => undefined,
    isTrusted: signal(true),
    meta: signal(null),
    changes,
    db: () => db,
    write: <T>(work: (database: LocalDatabase) => T): T => {
      const result = db.transaction(work)
      changes.update((n) => n + 1)
      return result
    },
  }
  const sync = {
    canSync: signal(false),
    isSyncing: signal(false),
    rounds: signal(0),
    lastSyncedAt: signal<number | null>(1),
    rejectedOp: (opId: string) => findOp(db, opId),
  }

  const page = () => fixture.nativeElement as HTMLElement
  const text = () => page().textContent.replace(/\s+/g, ' ')
  const button = (label: string | RegExp) =>
    // A button inside `inert` (the list toolbar's folded ＋) is out of reach.
    [...page().querySelectorAll('button')].find((b) => {
      if (b.closest('[inert]')) {
        return false
      }
      const name = b.getAttribute('aria-label') ?? b.textContent.trim()
      return typeof label === 'string' ? name === label : label.test(name)
    })
  const rows = () =>
    [...page().querySelectorAll('section[aria-labelledby="wallets-open"] li')].map((li) =>
      li.querySelector('span.truncate')?.textContent.trim()
    )
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const wallet = (id: string, extra: object = {}) => {
    putRow(db, 'wallets', {
      id,
      bookId: 'p1',
      name: id,
      currencyCode: 'THB',
      initialBalance: 0,
      icon: 'lucideWallet',
      color: '#16a34a',
      excludeFromTotal: false,
      isArchived: false,
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      changeSeq: 5,
      updatedBy: 'u1',
      ...extra,
    })
    changes.update((n) => n + 1)
  }

  beforeEach(async () => {
    db = await openTestDatabase()
    localStorage.clear()
    putRow(db, 'books', {
      id: 'p1',
      name: 'Home',
      icon: 'lucideHouse',
      color: '#16a34a',
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      changeSeq: 1,
      updatedBy: 'u1',
    })
    putRow(db, 'currencies', {
      code: 'THB',
      minorUnit: 2,
      isActive: true,
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
      changeSeq: 1,
    })
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: OfflineService, useValue: offline },
        { provide: SyncService, useValue: sync },
        {
          provide: NetworkStatusService,
          useValue: { isOnline: signal(true), serverReachable: signal(true) },
        },
      ],
    })
    TestBed.inject(AuthStore).user.set({ id: 'u1' } as AuthUser)
    wallets = TestBed.inject(WalletService)
    fixture = TestBed.createComponent(WalletsManagePage)
  })

  afterEach(() => {
    fixture.destroy()
    db.close()
  })

  it('shows each wallet with its balance, one in another currency with its flag and code', async () => {
    putRow(db, 'currencies', {
      code: 'JPY',
      minorUnit: 0,
      isActive: true,
      sortOrder: 3,
      createdAt: 1,
      updatedAt: 1,
      changeSeq: 1,
    })
    wallet('Cash', { initialBalance: 150050 })
    wallet('Bank', { initialBalance: -1825075, sortOrder: 1 })
    wallet('Gold', { initialBalance: 4500000, sortOrder: 2, excludeFromTotal: true })
    wallet('Trip', { initialBalance: 38500, sortOrder: 3, currencyCode: 'JPY' })
    await settle()
    expect(text()).toContain('กระเป๋าที่ใช้อยู่ (4)')
    expect(rows()).toEqual(['Cash', 'Bank', 'Gold', 'Trip'])
    expect(text()).toContain('Cash ฿1,500.50')
    expect(text()).toContain('Bank -฿18,250.75')
    expect(text()).toContain(`Gold${th.wallets.excluded} ฿45,000.00`)
    expect(text()).toContain('Trip JPY ¥38,500')
  })

  it('lists cards in their own section with what they owe, and no "ชำระ" (that is on Finance)', async () => {
    const card = { isCreditCard: true, excludeFromTotal: true }
    wallet('Cash')
    wallet('Visa', { ...card, initialBalance: -840000, sortOrder: 1 })
    wallet('Amex', { ...card, sortOrder: 2 })
    await settle()
    expect(rows()).toEqual(['Cash'])
    expect(text()).toContain('บัตรเครดิต (2)')
    expect(text()).toContain(`Visa ${th.wallets.owed} ฿8,400.00`)
    expect(text()).toContain(`Amex ${th.wallets.nothingOwed} ฿0.00`)
    expect(button(/^ชำระ/)).toBeUndefined()
  })

  it('lists the archived wallets last, saying what they add to the total (#27)', async () => {
    wallet('Cash')
    wallet('Old', { initialBalance: 383000, isArchived: true })
    wallet('Off', { initialBalance: 100, isArchived: true, excludeFromTotal: true })
    await settle()
    expect(rows()).toEqual(['Cash'])
    expect(text()).toContain('เก็บถาวร (2) นับในยอดรวม ฿3,830.00')
    expect(text()).toContain('Old ฿3,830.00')
    expect(text()).toContain(`Off${th.wallets.excluded} ฿1.00`)
  })

  it('opens a wallet in the sheet, and the add button in create mode', async () => {
    wallet('Cash')
    await settle()
    button('แก้ไข Cash ยอดเงิน ฿0.00')?.click()
    expect(wallets.sheet()).toEqual({ mode: 'edit', id: 'Cash' })
    button(/เพิ่มกระเป๋า/)?.click()
    expect(wallets.sheet()).toEqual({ mode: 'create' })
  })

  it('enters order mode on a long press of a row, hiding add', async () => {
    wallet('Cash')
    wallet('Bank', { sortOrder: 1 })
    await settle()
    holdDown(button('แก้ไข Cash ยอดเงิน ฿0.00'))
    await settle()
    expect(wallets.sheet()).toBeNull()
    expect(button(th.listToolbar.orderDone)).toBeDefined()
    expect(button(/เพิ่มกระเป๋า/)).toBeUndefined()
  })

  it('hides "add" at 20 open wallets and says why (rule 3)', async () => {
    for (let i = 0; i < 20; i++) {
      wallet(`w${i}`, { sortOrder: i })
    }
    await settle()
    expect(button(/เพิ่มกระเป๋า/)).toBeUndefined()
    expect(text()).toContain(th.wallets.limit)
  })

  it('reorders in order mode with the handle’s arrow keys, twice in a row (rule 10)', async () => {
    wallet('a', { sortOrder: 0 })
    wallet('b', { sortOrder: 1 })
    wallet('c', { sortOrder: 2 })
    await settle()
    button(th.listToolbar.order)?.click()
    await settle()
    const handle = button(/ย้าย c/) as HTMLButtonElement
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
    await settle()
    expect(rows()).toEqual(['c', 'a', 'b'])
    button(th.listToolbar.orderDone)?.click()
    await settle()
    expect(button(/ย้าย/)).toBeUndefined()
  })
})
