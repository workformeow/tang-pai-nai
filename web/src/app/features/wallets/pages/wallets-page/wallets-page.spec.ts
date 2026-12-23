import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { provideRouter, Router } from '@angular/router'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { AuthStore } from '@/core/auth'
import type { AuthUser } from '@/core/auth'
import { BookService } from '@/core/book'
import th from '@/core/i18n/th.json'
import { NetworkStatusService } from '@/core/network'
import { findOp, OfflineService, putRow, SyncService } from '@/core/offline'
import type { LocalDatabase } from '@/core/offline'
import { openTestDatabase } from '@/core/offline/testing-db'
import { TransactionService, TransferService } from '@/core/transaction'
import { WalletService } from '@/core/wallet'
import { WalletsPage } from './wallets-page'

/** Press and hold for the long press (DESIGN.md §8): jsdom has no PointerEvent. */
const holdDown = (element: Element | undefined) => {
  vi.useFakeTimers()
  element?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }))
  vi.advanceTimersByTime(500)
  vi.useRealTimers()
  element?.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }))
  ;(element as HTMLElement | undefined)?.click()
}

describe('WalletsPage', () => {
  let fixture: ComponentFixture<WalletsPage>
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
    // The debts card reaches RecurringService (through DebtService), which waits for a round.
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
    fixture = TestBed.createComponent(WalletsPage)
  })

  afterEach(() => {
    fixture.destroy()
    db.close()
  })

  it('shows the total of what counts, archived wallets too, then the wallets (rules 6, 7, #27)', async () => {
    wallet('Cash', { initialBalance: 150050, sortOrder: 0 })
    wallet('Card', { initialBalance: -1825075, sortOrder: 1 })
    wallet('Gold', { initialBalance: 4500000, sortOrder: 2, excludeFromTotal: true })
    wallet('Old', { initialBalance: 999, sortOrder: 3, isArchived: true })
    await settle()
    expect(text()).toContain(`${th.wallets.total} -฿16,740.26`)
    expect(rows()).toEqual(['Cash', 'Card', 'Gold'])
    expect(text()).toContain('Card -฿18,250.75')
    expect(text()).toContain(`Gold ${th.wallets.excluded} ฿45,000.00`)
    expect(text()).toContain('กระเป๋าที่ใช้อยู่ (3)')
  })

  it('names each total line by flag and code only with several currencies (currency rule 8)', async () => {
    wallet('Cash', { initialBalance: 150050, sortOrder: 1 })
    await settle()
    const total = () => page().querySelector('[aria-labelledby="wallets-total"]')
    expect(total()?.querySelector('app-currency-flag')).toBeNull()
    putRow(db, 'currencies', {
      code: 'JPY',
      minorUnit: 0,
      isActive: true,
      sortOrder: 3,
      createdAt: 1,
      updatedAt: 1,
      changeSeq: 1,
    })
    wallet('Trip', { initialBalance: 38500, currencyCode: 'JPY', sortOrder: 0 })
    await settle()
    // Wallet order: the JPY wallet is first, so is its line (currency rule 6).
    expect(
      [...(total()?.querySelectorAll('p') ?? [])].map((line) =>
        line.textContent.replace(/\s+/g, ' ').trim()
      )
    ).toEqual(['JPY ¥38,500', 'THB ฿1,500.50'])
    expect(total()?.querySelectorAll('app-currency-flag')).toHaveLength(2)
    // Under the name only for a wallet not in THB.
    expect(text()).toContain('Trip JPY ¥38,500')
    expect(text()).toContain('Cash ฿1,500.50')
  })

  it('lists cards in their own section with what they owe, and "ชำระ" opens the pay sheet (credit-card rule 6)', async () => {
    const card = { isCreditCard: true, excludeFromTotal: true }
    wallet('Cash', { initialBalance: 5711300, sortOrder: 0 })
    wallet('Visa', { ...card, initialBalance: -840000, sortOrder: 1 })
    wallet('Amex', { ...card, initialBalance: 0, sortOrder: 2 })
    await settle()
    expect(rows()).toEqual(['Cash'])
    const cards = [...page().querySelectorAll('section[aria-labelledby="wallets-cards"] li')]
    expect(cards).toHaveLength(2)
    expect(text()).toContain('บัตรเครดิต (2)')
    expect(text()).toContain(`${th.wallets.total} ฿57,113.00`)
    expect(text()).toContain('หลังหักหนี้บัตร ฿48,713.00')
    expect(cards[0].textContent).toContain('฿8,400.00')
    expect(cards[1].textContent).toContain(th.wallets.nothingOwed)
    // Only a card that owes has "ชำระ".
    const pay = [...page().querySelectorAll('button')].filter(
      (b) => b.textContent.trim() === th.wallets.pay
    )
    expect(pay).toHaveLength(1)
    pay[0].click()
    expect(TestBed.inject(TransferService).sheet()).toEqual({ mode: 'create', pay: 'Visa' })
  })

  it('has no "after cards" line while no card owes', async () => {
    wallet('Cash', { initialBalance: 100 })
    wallet('Visa', { isCreditCard: true, excludeFromTotal: true, sortOrder: 1 })
    await settle()
    expect(text()).not.toContain('หลังหักหนี้บัตร')
  })

  it('puts the debts under the total, one row to the debts page while nothing is owed', async () => {
    wallet('Cash')
    await settle()
    const all = text()
    expect(all).toContain(`${th.debts.walletsHeading} ${th.debts.walletsNone}`)
    // Above the wallets, so 20 of them never push it out of sight.
    expect(all.indexOf(th.debts.walletsHeading)).toBeLessThan(all.indexOf('กระเป๋าที่ใช้อยู่'))
    expect(all).not.toContain(th.debts.borrowed)
    const link = page().querySelector('section[aria-labelledby="wallets-debts"] a')
    expect(link?.getAttribute('href')).toBe('/wallets/debts')
  })

  it('shows ฿0.00 while nothing counts toward the total', async () => {
    wallet('Gold', { initialBalance: 100, excludeFromTotal: true })
    await settle()
    expect(text()).toContain(`${th.wallets.total} ฿0.00`)
  })

  it('folds the archived wallets away, saying what they add to the total (#27)', async () => {
    wallet('Cash')
    wallet('Old', { initialBalance: 383000, isArchived: true })
    wallet('Off', { initialBalance: 100, isArchived: true, excludeFromTotal: true })
    await settle()
    const toggle = button(/เก็บถาวร \(2\)/)
    expect(toggle?.getAttribute('aria-expanded')).toBe('false')
    expect(toggle?.textContent).toContain('นับในยอดรวม ฿3,830.00')
    expect(text()).not.toContain('Old ฿')
    toggle?.click()
    await settle()
    expect(toggle?.getAttribute('aria-expanded')).toBe('true')
    expect(toggle?.textContent).not.toContain('นับในยอดรวม')
    expect(text()).toContain('Old ฿3,830.00')
    expect(text()).toContain(`Off ${th.wallets.excluded} ฿1.00`)
  })

  it("shows a shared book's balances only, and a wallet opens its transactions", async () => {
    wallet('Cash')
    offline.sharedActive.set(true)
    TestBed.inject(BookService).shared.set({
      book: {
        id: 'p1',
        name: 'Family',
        icon: 'lucideHouse',
        color: '#000',
        sortOrder: 0,
        createdAt: 1,
        updatedAt: 1,
        deletedAt: null,
        changeSeq: null,
      },
      role: 'editor',
      owner: { id: 'z', displayName: 'Dad' },
      status: 'ready',
    })
    await settle()
    expect(text()).toContain('กระเป๋าที่แชร์ให้ฉัน (1)')
    expect(button(/เพิ่มกระเป๋า/)).toBeUndefined()
    expect(text()).not.toContain(th.debts.walletsHeading)
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true)
    button('แก้ไข Cash ยอดเงิน ฿0.00')?.click()
    expect(wallets.sheet()).toBeNull()
    expect(TestBed.inject(TransactionService).viewWalletId()).toBe('Cash')
    expect(navigate).toHaveBeenCalledWith('/transactions')
    offline.sharedActive.set(false)
  })

  it('opens a wallet in the sheet, and the add button in create mode', async () => {
    wallet('Cash')
    await settle()
    button('แก้ไข Cash ยอดเงิน ฿0.00')?.click()
    expect(wallets.sheet()).toEqual({ mode: 'edit', id: 'Cash' })
    button(/เพิ่มกระเป๋า/)?.click()
    expect(wallets.sheet()).toEqual({ mode: 'create' })
  })

  it('enters order mode on a long press of a row, hiding add and transfer', async () => {
    wallet('Cash')
    wallet('Bank', { sortOrder: 1 })
    await settle()
    holdDown(button('แก้ไข Cash ยอดเงิน ฿0.00'))
    await settle()
    expect(wallets.sheet()).toBeNull()
    expect(button(th.listToolbar.orderDone)).toBeDefined()
    expect(button(/เพิ่มกระเป๋า/)).toBeUndefined()
    expect(button(th.transfers.open)).toBeUndefined()
  })

  it('offers a transfer on the total once there are two open wallets, unlike ＋ (#9)', async () => {
    wallet('Cash')
    wallet('Old', { isArchived: true })
    await settle()
    expect(button(th.transfers.open)).toBeUndefined()
    wallet('Bank', { sortOrder: 1 })
    await settle()
    const transfer = button(th.transfers.open)
    // On the total card (mock-up list-add B1), a labelled button; ＋ is an icon in the toolbar.
    expect(transfer?.closest('section')?.getAttribute('aria-labelledby')).toBe('wallets-total')
    expect(button(th.wallets.add)?.textContent.trim()).toBe('')
    transfer?.click()
    expect(TestBed.inject(TransferService).sheet()).toEqual({ mode: 'create' })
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
