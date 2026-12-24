import { computed, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { Router } from '@angular/router'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { AuthStore } from '@/core/auth'
import { BookService } from '@/core/book'
import { CategoryService } from '@/core/category'
import th from '@/core/i18n/th.json'
import { LiveService } from '@/core/live'
import type { LiveProvider } from '@/core/live'
import { NetworkStatusService } from '@/core/network'
import { SyncService } from '@/core/offline'
import type { OutboxOp, SyncNotice, SyncStatus } from '@/core/offline'
import { WalletService } from '@/core/wallet'
import { SyncSheet, summaryLine } from './sync-sheet'

const rejectedOp: OutboxOp = {
  seq: 1,
  opId: 'op-1',
  table: 'books',
  rowId: 'p1',
  op: 'upsert',
  row: { id: 'p1', name: 'ชา' },
  baseSeq: null,
  createdAt: 1,
  status: 'rejected',
  code: 'CONFLICT',
  error: 'A book with this name already exists',
}

const notice: SyncNotice = {
  id: 'h1',
  table: 'books',
  rowId: 'p2',
  previous: { id: 'p2', name: 'กาแฟเย็น' },
  createdAt: 1,
}

describe('SyncSheet', () => {
  let fixture: ComponentFixture<SyncSheet>
  const sync = {
    lastSyncedAt: signal<number | null>(null),
    pendingCount: signal(0),
    rejected: signal<OutboxOp[]>([]),
    notices: signal<SyncNotice[]>([]),
    canSync: signal(true),
    isSyncing: signal(false),
    failed: signal(false),
    status: signal<SyncStatus>('synced'),
    sync: vi.fn(async () => Promise.resolve()),
    discard: vi.fn(),
    dismissNotice: vi.fn(),
  }
  const wallets = {
    openFix: vi.fn(),
    byId: (id: string) => ({ w1: { name: 'Bank', currencyCode: 'THB' }, w2: { name: 'Cash' } })[id],
    minorUnit: () => 2,
  }
  /** Child ops grouped under a refused book create, by the book op's id. */
  const children = signal<Record<string, OutboxOp[]>>({})
  const books = {
    rejectedItems: computed(() => {
      const grouped = new Set(
        Object.values(children())
          .flat()
          .map((op) => op.opId)
      )
      return sync
        .rejected()
        .filter((op) => !grouped.has(op.opId))
        .map((op) => ({ op, children: children()[op.opId] ?? [] }))
    }),
    discardRefused: vi.fn(),
  }

  const live = { provider: signal<LiveProvider | null>(null), connected: signal(false) }

  const text = () => document.body.textContent
  const button = (label: string) =>
    [...document.body.querySelectorAll('button')].find((b) => b.textContent.trim() === label)

  const open = async () => {
    fixture = TestBed.createComponent(SyncSheet)
    fixture.componentRef.setInput('open', true)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    sync.rejected.set([])
    children.set({})
    sync.notices.set([])
    sync.pendingCount.set(0)
    sync.lastSyncedAt.set(null)
    sync.status.set('synced')
    sync.failed.set(false)
    live.provider.set(null)
    live.connected.set(false)
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: SyncService, useValue: sync },
        { provide: WalletService, useValue: wallets },
        { provide: BookService, useValue: books },
        {
          provide: CategoryService,
          useValue: { byId: (id: string) => (id === 'c1' ? { name: 'อาหาร' } : null) },
        },
        { provide: LiveService, useValue: live },
      ],
    })
    TestBed.inject(AuthStore).status.set('signedIn')
  })

  afterEach(() => fixture.destroy())

  it('shows that nothing is waiting, and syncs on demand', async () => {
    sync.lastSyncedAt.set(Date.now())
    await open()
    expect(text()).toContain(th.sync.allSynced)
    button(th.sync.syncNow)?.click()
    expect(sync.sync).toHaveBeenCalledOnce()
  })

  it('closes itself after "sync now" leaves nothing to look at', async () => {
    await open()
    button(th.sync.syncNow)?.click()
    await fixture.whenStable()
    expect(fixture.componentInstance.open()).toBe(false)
  })

  it.each<[string, () => void]>([
    ['the round failed', () => sync.status.set('failed')],
    ['ops still wait', () => sync.status.set('pending')],
    ['an op was rejected', () => sync.rejected.set([rejectedOp])],
    ['a conflict notice came in', () => sync.notices.set([notice])],
  ])('stays open after "sync now" when %s', async (_case, after) => {
    sync.sync.mockImplementationOnce(async () => {
      after()
      return Promise.resolve()
    })
    await open()
    button(th.sync.syncNow)?.click()
    await fixture.whenStable()
    expect(fixture.componentInstance.open()).toBe(true)
  })

  it('says whether live updates are connected, and nothing when they are off (live-sync)', async () => {
    live.provider.set('ably')
    live.connected.set(true)
    await open()
    expect(text()).toContain(th.sync.liveConnected)
    live.connected.set(false)
    fixture.detectChanges()
    expect(text()).toContain(th.sync.liveDisconnected)
    live.provider.set('disabled')
    fixture.detectChanges()
    expect(text()).not.toContain(th.sync.liveDisconnected)
    expect(text()).not.toContain(th.sync.liveConnected)
  })

  it('never says "all synced" before a round got through, or while it fails', async () => {
    await open()
    expect(text()).toContain(th.sync.neverSynced)
    expect(text()).toContain(th.sync.nothingPending)
    expect(text()).not.toContain(th.sync.allSynced)
    fixture.destroy()

    sync.lastSyncedAt.set(Date.now())
    sync.status.set('failed')
    sync.failed.set(true)
    await open()
    expect(text()).toContain(th.sync.failedText)
    expect(text()).toContain(th.sync.nothingPending)
    expect(text()).not.toContain(th.sync.allSynced)
  })

  it("lists a rejected op by its translated reason, not the server's English", async () => {
    sync.rejected.set([rejectedOp])
    await open()
    expect(text()).toContain(th.sync.rejectedHeading)
    expect(text()).toContain('ชา')
    expect(text()).toContain(th.sync.codeCONFLICT)
    expect(text()).not.toContain('already exists')
    button(th.sync.discard)?.click()
    // A book op is discarded with any child rows refused with it (category rule 12).
    expect(books.discardRefused).toHaveBeenCalledWith('op-1')
  })

  it('discards any other rejected op on its own', async () => {
    sync.rejected.set([{ ...rejectedOp, table: 'categories', row: { id: 'c1', name: 'กาแฟ' } }])
    await open()
    expect(text()).toContain(th.sync.tablecategories)
    button(th.sync.discard)?.click()
    expect(sync.discard).toHaveBeenCalledWith('op-1')
  })

  it("lists a refused book's refused categories and wallet under it, once (category rule 12)", async () => {
    const child = (opId: string, table: string): OutboxOp => ({
      ...rejectedOp,
      opId,
      table,
      rowId: opId,
      row: { id: opId, name: opId, bookId: 'p1' },
    })
    const kids = [child('c1', 'categories'), child('c2', 'categories'), child('w1', 'wallets')]
    sync.rejected.set([rejectedOp, ...kids])
    children.set({ 'op-1': kids })
    await open()
    expect(text()).toContain('พร้อมหมวดหมู่ 2 รายการ และกระเป๋า 1 ใบที่บันทึกไม่สำเร็จด้วย')
    expect(text()).not.toContain('c1')
    expect(
      [...document.body.querySelectorAll('button')].filter(
        (b) => b.textContent.trim() === th.sync.fix
      )
    ).toHaveLength(1)
  })

  it('lists a refused transfer by its wallets and amount, and fixes it on the Transactions tab', async () => {
    sync.rejected.set([
      {
        ...rejectedOp,
        table: 'transfers',
        row: { id: 'r1', fromWalletId: 'w1', toWalletId: 'w2', amount: 100000, note: 'ATM' },
      },
    ])
    await open()
    expect(text()).toContain(th.sync.tabletransfers)
    expect(text()).toContain('โอนเงิน Bank → Cash · 1,000.00 · ATM')
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true)
    button(th.sync.fix)?.click()
    expect(navigate).toHaveBeenCalledWith(['/transactions'], { queryParams: { fix: 'op-1' } })
  })

  it.each<[string, Record<string, unknown>, string]>([
    ['a named row by its name', { id: 'b1', name: 'ชา' }, 'ชา'],
    ['a debt by its person', { id: 'd1', person: 'แม่' }, 'แม่'],
    [
      'a debt entry by what it is, its amount and note',
      { id: 'e1', debtId: 'd1', kind: 'principal', walletId: 'w1', amount: 50000, note: 'ค่าห้อง' },
      `${th.debts.principalShort} · 500.00 · ค่าห้อง`,
    ],
    [
      'a repayment without an amount by what it is',
      { id: 'e2', debtId: 'd1', kind: 'repayment' },
      th.debts.repaymentShort,
    ],
    [
      'a transfer rule by its wallets, amount and note',
      { id: 'r1', kind: 'transfer', walletId: 'w1', toWalletId: 'w2', amount: 12345, note: 'n' },
      'โอนเงิน Bank → Cash · 123.45 · n',
    ],
    [
      'a transaction by its category and amount',
      { id: 't1', categoryId: 'c1', walletId: 'w1', amount: 2000, note: '' },
      'อาหาร · 20.00',
    ],
    [
      'a transaction of an unknown category by its amount and note',
      { id: 't2', categoryId: 'gone', walletId: 'w1', amount: 2000, note: 'x' },
      '20.00 · x',
    ],
    ['anything else by its id', { id: 'x1', amount: 5 }, 'x1'],
  ])('summarises %s', async (_case, row, expected) => {
    await open()
    expect(fixture.componentInstance.summary(row)).toBe(expected)
  })

  it('joins a summary line as its doc shows', () => {
    expect(summaryLine(['อาหาร', '20.00'], 'ข้าว')).toBe('อาหาร · 20.00 · ข้าว')
    expect(summaryLine([undefined, '20.00'], null)).toBe('20.00')
  })

  it('opens the fix form for a rejected op', async () => {
    sync.rejected.set([rejectedOp])
    await open()
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true)
    button(th.sync.fix)?.click()
    expect(navigate).toHaveBeenCalledWith(['/account/books'], { queryParams: { fix: 'op-1' } })
  })

  it('opens the wallet sheet on the page that manages wallets to fix a rejected wallet', async () => {
    sync.rejected.set([{ ...rejectedOp, table: 'wallets', row: { id: 'w1', name: 'บัตร' } }])
    await open()
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true)
    expect(text()).toContain(th.sync.tablewallets)
    button(th.sync.fix)?.click()
    expect(navigate).toHaveBeenCalledWith(['/account/wallets'])
    await fixture.whenStable()
    expect(wallets.openFix).toHaveBeenCalledWith('op-1')
  })

  it('lists a conflict notice with the replaced values, and dismisses it', async () => {
    sync.notices.set([notice])
    await open()
    expect(text()).toContain(th.sync.noticesHeading)
    expect(text()).toContain('กาแฟเย็น')
    button(th.sync.dismiss)?.click()
    expect(sync.dismissNotice).toHaveBeenCalledWith('h1')
  })

  it('says why it cannot sync offline, and disables the button', async () => {
    TestBed.inject(NetworkStatusService).isOnline.set(false)
    sync.canSync.set(false)
    await open()
    expect(text()).toContain(th.sync.needsOnline)
    expect(button(th.sync.syncNow)?.disabled).toBe(true)
    sync.canSync.set(true)
    TestBed.inject(NetworkStatusService).isOnline.set(true)
  })

  it('says the server is not answering and retries by itself, leaving sync now on', async () => {
    TestBed.inject(NetworkStatusService).serverReachable.set(false)
    await open()
    expect(text()).toContain(th.sync.unreachableText)
    expect(button(th.sync.syncNow)?.disabled).toBe(false)
    TestBed.inject(NetworkStatusService).serverReachable.set(true)
  })
})
