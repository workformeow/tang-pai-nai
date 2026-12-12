import { HttpErrorResponse } from '@angular/common/http'
import { TestBed } from '@angular/core/testing'
import { toastState } from '@spartan-ng/brain/sonner'
import { AuthStore } from '@/core/auth'
import type { AuthUser } from '@/core/auth'
import { BookService } from '@/core/book'
import { TransactionService, ActivityService } from '@/core/transaction'
import { envelope, NO_ONE, NOTHING, setUpSharing } from './sharing-testing'
import { SharingService } from './sharing.service'
import type { ShareGroup, SharedBookRows, SharedWithMe } from './sharing.type'

const withInvite: SharedWithMe = {
  invites: [
    {
      id: 'i1',
      book: { id: 'b1', name: 'Home', icon: 'house', color: '#22c55e' },
      role: 'viewer',
      owner: { displayName: 'Alice', email: 'a@example.com' },
      wallets: [{ id: 'w1', name: 'Home' }],
      expiresAt: 1,
    },
  ],
  shares: [],
}

/** Lets resolved HTTP calls reach the service. */
const settle = async () => new Promise((resolve) => setTimeout(resolve))

describe('SharingService', () => {
  let setup: Awaited<ReturnType<typeof setUpSharing>>
  let service: SharingService

  beforeEach(async () => {
    setup = await setUpSharing()
    service = TestBed.inject(SharingService)
  })

  afterEach(() => {
    setup.http.verify()
  })

  it('reads what is shared with me once signed in and online, and counts invites', async () => {
    TestBed.tick()
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(withInvite))
    await settle()
    TestBed.tick()
    expect(service.inviteCount()).toBe(1)
    TestBed.tick()
    setup.http.expectNone('/api/sharing/with-me')
  })

  it('waits for the network, then reads (rule 10)', () => {
    setup.network.isOnline.set(false)
    TestBed.tick()
    setup.http.expectNone('/api/sharing/with-me')
    expect(service.canCall()).toBe(false)
    setup.network.isOnline.set(true)
    TestBed.tick()
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(NOTHING))
  })

  it('forgets everything when the signed-in user changes (memory only, rule 15)', async () => {
    TestBed.tick()
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(withInvite))
    await settle()
    const owner = service.loadOwner('p1')
    setup.http.expectOne('/api/sharing/books/p1').flush(envelope(NO_ONE))
    await owner
    TestBed.inject(AuthStore).user.set({ id: 'u2' } as AuthUser)
    TestBed.tick()
    expect(service.owner('p1')).toBeNull()
    expect(service.inviteCount()).toBe(0)
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(NOTHING))
  })

  it('sends the UI language with an invite and reads the book again', async () => {
    TestBed.tick()
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(NOTHING))
    const sent = service.invite(
      'p1',
      { email: 'b@example.com', role: 'editor', walletIds: ['home'] },
      'en'
    )
    const req = setup.http.expectOne('/api/sharing/books/p1/invites')
    expect(req.request.body).toEqual({
      email: 'b@example.com',
      role: 'editor',
      walletIds: ['home'],
      lang: 'en',
    })
    req.flush(envelope({ id: 'i1' }))
    await settle()
    setup.http.expectOne('/api/sharing/books/p1').flush(envelope(NO_ONE))
    await sent
    expect(service.owner('p1')).toEqual(NO_ONE)
  })

  it('turns a failure into a translation key', () => {
    TestBed.tick()
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(NOTHING))
    const answered = (status: number, code?: string) =>
      new HttpErrorResponse({ status, error: code ? { message: 'x', code } : null })
    expect(service.failure(answered(409, 'SHARE_INVITE_PENDING'))).toBe(
      'sharing.error.SHARE_INVITE_PENDING'
    )
    expect(service.failure(answered(409, 'SOMETHING_ELSE'))).toBe('sharing.error.generic')
    expect(service.failure(answered(0))).toBe('sharing.needsOnline')
  })

  it("adds the members' names for the owner's rows (sharing rule 15)", async () => {
    TestBed.tick()
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(NOTHING))
    const owner = service.loadOwner('p1')
    setup.http.expectOne('/api/sharing/books/p1').flush(
      envelope({
        ...NO_ONE,
        members: [
          {
            userId: 'm1',
            displayName: 'Mom',
            email: 'm@x',
            role: 'editor',
            walletIds: [],
            addedAt: 1,
          },
        ],
      })
    )
    await owner
    expect(TestBed.inject(ActivityService).people().get('m1')).toBe('Mom')
  })
})

describe('SharingService › a shared book in use (sharing rules 9–16)', () => {
  let setup: Awaited<ReturnType<typeof setUpSharing>>
  let service: SharingService
  let bookService: BookService

  const group: ShareGroup = {
    bookId: 'pz',
    book: { id: 'pz', name: 'Family', icon: 'lucideHouse', color: '#b45309' },
    role: 'editor',
    owner: { id: 'z', displayName: 'Dad', email: 'd@x' },
    wallets: [],
  }
  const tx = (id: string, changeSeq: number, extra: Record<string, unknown> = {}) => ({
    id,
    bookId: 'pz',
    walletId: 'zh',
    categoryId: 'zc',
    amount: 100,
    occurredOn: '2026-11-09',
    note: id,
    excludeFromReport: false,
    recurringId: null,
    debtId: null,
    eventId: null,
    addedBy: null,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    changeSeq,
    updatedBy: 'z',
    ...extra,
  })
  const page = (
    rows: Record<string, unknown>[],
    cursor: number,
    hasMore = false
  ): SharedBookRows => {
    const columns = Object.keys(rows.at(0) ?? {})
    return {
      book: group.book,
      role: 'editor',
      owner: group.owner,
      people: [
        { id: 'z', displayName: 'Dad' },
        { id: 'u1', displayName: 'Mom' },
      ],
      wallets: [
        {
          id: 'zh',
          bookId: 'pz',
          name: 'Home',
          currencyCode: 'THB',
          initialBalance: 5000,
          icon: 'lucideHouse',
          color: '#1d4ed8',
          excludeFromTotal: false,
          isArchived: false,
          sortOrder: 0,
          unusedCategoryIds: [],
          createdAt: 1,
          updatedAt: 1,
          deletedAt: null,
          changeSeq: 1,
          updatedBy: 'z',
        },
      ],
      categories: [
        {
          id: 'zc',
          bookId: 'pz',
          type: 'expense',
          parentId: null,
          name: 'Food',
          icon: 'lucideUtensils',
          color: '#c2410c',
          isHidden: false,
          sortOrder: 0,
          mergedIntoId: null,
          createdAt: 1,
          updatedAt: 1,
          deletedAt: null,
          changeSeq: 1,
          updatedBy: 'z',
        },
      ],
      transactions: { columns, rows: rows.map((row) => columns.map((column) => row[column])) },
      cursor,
      hasMore,
    }
  }
  const rowsUrl = (since: number) => `/api/sharing/with-me/pz/rows?since=${since}&limit=5000`
  const count = (sql: string) => Number(setup.db.selectValue(sql))

  /** Opens `pz` with two pages of rows. */
  const openIt = async () => {
    const opened = service.openShared(group)
    expect(bookService.shared()?.status).toBe('loading')
    setup.http.expectOne(rowsUrl(0)).flush(envelope(page([tx('t1', 2)], 2, true)))
    await settle()
    setup.http.expectOne(rowsUrl(2)).flush(envelope(page([tx('t2', 3, { addedBy: 'u1' })], 3)))
    await opened
    TestBed.tick()
    // Back online with it in use: what changed meanwhile is read once more.
    setup.http.match(rowsUrl(3)).forEach((req) => req.flush(envelope(page([], 3))))
    await settle()
  }

  /** The service's timed read (its `setInterval` callback). */
  let timedRead: () => void

  beforeEach(async () => {
    toastState.dismiss()
    setup = await setUpSharing()
    const setInterval = vi.spyOn(window, 'setInterval')
    service = TestBed.inject(SharingService)
    // The last one: services it injects (the period's minute tick) start theirs first.
    const minutely = setInterval.mock.calls.filter((call) => call[1] === 60_000)
    timedRead = minutely.at(-1)?.[0] as () => void
    setInterval.mockRestore()
    bookService = TestBed.inject(BookService)
    TestBed.tick()
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(NOTHING))
  })

  afterEach(() => {
    toastState.dismiss()
    setup.http.verify()
  })

  it('puts its rows in the TEMP tables and makes it the current book', async () => {
    await openIt()
    expect(bookService.shared()).toMatchObject({ role: 'editor', status: 'ready' })
    expect(bookService.current()?.name).toBe('Family')
    expect(setup.sharedActive()).toBe(true)
    expect(setup.db.selectObjects('SELECT id FROM transactions ORDER BY id')).toEqual([
      { id: 't1' },
      { id: 't2' },
    ])
    expect(count('SELECT count(*) FROM wallets')).toBe(1)
    expect(TestBed.inject(ActivityService).people().get('u1')).toBe('Mom')
    // Own rows stay where they were (main), out of sight.
    expect(count(`SELECT count(*) FROM main.wallets WHERE book_id = 'p1'`)).toBe(3)

    bookService.select('p1')
    expect(bookService.shared()).toBeNull()
    expect(setup.sharedActive()).toBe(false)
    expect(count('SELECT count(*) FROM wallets')).toBe(3)
  })

  it("pushes an editor's write at once (rule 11)", async () => {
    await openIt()
    TestBed.inject(TransactionService).save(null, {
      walletId: 'zh',
      categoryId: 'zc',
      amount: 250,
      occurredOn: '2026-11-09',
      note: 'noodles',
      excludeFromReport: false,
    })
    TestBed.tick()
    await settle()
    expect(setup.sync.pushes).toBe(1)
    expect(count('SELECT count(*) FROM outbox')).toBe(0)
    expect(count(`SELECT count(*) FROM transactions WHERE note = 'noodles'`)).toBe(1)
  })

  it('reloads with a toast when the server answers STALE (rule 13)', async () => {
    await openIt()
    setup.sync.answer = (db) =>
      db.exec(`UPDATE outbox SET status = 'rejected', code = 'STALE' WHERE status = 'pending'`)
    const transactions = TestBed.inject(TransactionService)
    transactions.save('t1', {
      walletId: 'zh',
      categoryId: 'zc',
      amount: 999,
      occurredOn: '2026-11-09',
      note: 't1',
      excludeFromReport: false,
    })
    TestBed.tick()
    await settle()
    setup.http.expectOne(rowsUrl(3)).flush(envelope(page([tx('t1', 4, { amount: 700 })], 4)))
    await settle()
    expect(toastState.toasts().map((item) => item.title)).toContain(
      'รายการนี้เพิ่งถูกแก้ไข โหลดข้อมูลใหม่แล้ว'
    )
    expect(count('SELECT count(*) FROM outbox')).toBe(0)
    expect(count(`SELECT amount FROM transactions WHERE id = 't1'`)).toBe(700)
  })

  it('tells a removed member and goes back to an own book (rule 16)', async () => {
    await openIt()
    setup.sync.answer = (db) =>
      db.exec(`UPDATE outbox SET status = 'rejected', code = 'NOT_SHARED' WHERE status = 'pending'`)
    TestBed.inject(TransactionService).remove('t1')
    TestBed.tick()
    await settle()
    expect(toastState.toasts().map((item) => item.title)).toContain('คุณไม่ได้เป็นสมาชิกของกระเป๋านี้แล้ว')
    expect(bookService.shared()).toBeNull()
    expect(setup.sharedActive()).toBe(false)
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(NOTHING))
  })

  it('listens to the shared book in use from its read cursor, and reads on a poke (live-sync)', async () => {
    expect(setup.live.has('book:pz')).toBe(false)
    await openIt()
    const listener = setup.live.get('book:pz')
    expect(listener?.cursor()).toBe(3)
    expect(listener?.deviceId()).toBe('d1')
    listener?.onPoke()
    // A poke during the read runs one more read after it.
    listener?.onPoke()
    setup.http.expectOne(rowsUrl(3)).flush(envelope(page([tx('t3', 4)], 4)))
    await settle()
    setup.http.expectOne(rowsUrl(4)).flush(envelope(page([], 4)))
    await settle()
    expect(listener?.cursor()).toBe(4)
    bookService.leaveShared()
    TestBed.tick()
    expect(setup.live.has('book:pz')).toBe(false)
  })

  it('reads every minute, or every 5 minutes while live sync is connected (live-sync decision 1)', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    try {
      await openIt()
      const readAt = async (time: number, reads: boolean) => {
        now.mockReturnValue(time)
        timedRead()
        if (reads) {
          setup.http.expectOne(rowsUrl(3)).flush(envelope(page([], 3)))
          await settle()
        } else {
          setup.http.expectNone(rowsUrl(3))
        }
      }
      // Not live: every minute.
      await readAt(1_060_000, true)
      // Live: skipped until about 5 minutes after the last read (half a minute of slack).
      setup.liveConnected.set(true)
      await readAt(1_120_000, false)
      await readAt(1_300_000, false)
      await readAt(1_330_000, true)
      // A poke's read counts as a read.
      now.mockReturnValue(1_400_000)
      setup.live.get('book:pz')?.onPoke()
      setup.http.expectOne(rowsUrl(3)).flush(envelope(page([], 3)))
      await settle()
      await readAt(1_600_000, false)
      // Live drops: every minute again.
      setup.liveConnected.set(false)
      await readAt(1_620_000, true)
    } finally {
      now.mockRestore()
    }
  })

  it('goes back to an own book when a read answers 404', async () => {
    await openIt()
    const read = service.refreshShared()
    setup.http
      .expectOne(rowsUrl(3))
      .flush({ message: 'x' }, { status: 404, statusText: 'Not Found' })
    await read
    expect(bookService.shared()).toBeNull()
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(NOTHING))
  })

  it('stays on the own book, with a toast, when opening fails', async () => {
    const opened = service.openShared(group)
    setup.http.expectOne(rowsUrl(0)).flush(null, { status: 0, statusText: 'Unknown Error' })
    await opened
    expect(bookService.shared()).toBeNull()
    expect(setup.sharedActive()).toBe(false)
    expect(toastState.toasts()).toHaveLength(1)
  })
})

describe('SharingService › live updates (sharing rule 17)', () => {
  let setup: Awaited<ReturnType<typeof setUpSharing>>
  let service: SharingService
  let bookService: BookService

  const group: ShareGroup = {
    bookId: 'pz',
    book: { id: 'pz', name: 'Family', icon: 'lucideHouse', color: '#b45309' },
    role: 'editor',
    owner: { id: 'z', displayName: 'Dad', email: 'd@x' },
    wallets: [],
  }
  const rows = (role: 'editor' | 'viewer'): SharedBookRows => ({
    book: group.book,
    role,
    owner: group.owner,
    people: [],
    wallets: [],
    categories: [],
    transactions: { columns: [], rows: [] },
    cursor: 0,
    hasMore: false,
  })
  const rowsUrl = '/api/sharing/with-me/pz/rows?since=0&limit=5000'
  const toasts = () => toastState.toasts().map((item) => item.title)

  /** A poke on my channel, then the with-me read it starts answered with `after`. */
  const poke = async (after: SharedWithMe) => {
    setup.live.get('sharing')?.onPoke()
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(after))
    await settle()
  }

  /** Opens `pz`, known as shared with me. */
  const openIt = async () => {
    service.withMe.set({ invites: [], shares: [group] })
    const opened = service.openShared(group)
    setup.http.expectOne(rowsUrl).flush(envelope(rows('editor')))
    await opened
    TestBed.tick()
    setup.http.match(rowsUrl).forEach((req) => req.flush(envelope(rows('editor'))))
    await settle()
  }

  beforeEach(async () => {
    toastState.dismiss()
    setup = await setUpSharing()
    service = TestBed.inject(SharingService)
    bookService = TestBed.inject(BookService)
    TestBed.tick()
    setup.http.expectOne('/api/sharing/with-me').flush(envelope(NOTHING))
    await settle()
  })

  afterEach(() => {
    toastState.dismiss()
    setup.http.verify()
  })

  it('tells a new invite with "ดู" to the sharing page, and only once', async () => {
    expect(setup.live.has('sharing')).toBe(true)
    await poke(withInvite)
    const shown = toastState.toasts().at(0)
    expect(shown?.title).toBe('Alice เชิญคุณเข้าสมุด Home')
    expect(shown?.action).toMatchObject({ label: 'ดู' })
    expect(service.inviteCount()).toBe(1)
    toastState.dismiss()
    await poke(withInvite)
    expect(toasts()).toEqual([])
  })

  it('counts several new invites in one toast', async () => {
    const second = { ...withInvite.invites[0], id: 'i2' }
    await poke({ invites: [...withInvite.invites, second], shares: [] })
    expect(toasts()).toEqual(['มีคำเชิญใหม่ 2 รายการ'])
  })

  it('tells nothing on a first read: there is nothing to compare with', async () => {
    service.withMe.set(null)
    await poke(withInvite)
    expect(toasts()).toEqual([])
  })

  it('tells a new role and reads the book in use again', async () => {
    await openIt()
    await poke({ invites: [], shares: [{ ...group, role: 'viewer' }] })
    expect(toasts()).toEqual(['สิทธิ์ของคุณในสมุด Family เปลี่ยนเป็นผู้ดู'])
    setup.http
      .expectOne((req) => req.url.startsWith('/api/sharing/with-me/pz/rows'))
      .flush(envelope({ ...rows('viewer'), cursor: 0 }))
    await settle()
    expect(bookService.shared()?.role).toBe('viewer')
  })

  it('goes back to an own book when removed from the one in use', async () => {
    await openIt()
    await poke(NOTHING)
    expect(toasts()).toEqual(['คุณไม่ได้เป็นสมาชิกของสมุด Family แล้ว'])
    expect(bookService.shared()).toBeNull()
  })

  it('drops a book not in use from the switcher without a word', async () => {
    service.withMe.set({ invites: [], shares: [group] })
    await poke(NOTHING)
    expect(toasts()).toEqual([])
    expect(service.withMe()?.shares).toEqual([])
  })

  it("tells the owner who answered an invite this device saw pending, from the book's view", async () => {
    const invite = {
      id: 'i9',
      email: 'b@example.com',
      role: 'editor' as const,
      walletIds: ['home'],
      createdAt: 1,
      expiresAt: 2,
      lastSentAt: 1,
    }
    const loaded = service.loadOwner('p1')
    setup.http.expectOne('/api/sharing/books/p1').flush(envelope({ ...NO_ONE, invites: [invite] }))
    await loaded
    await poke(NOTHING)
    const member = {
      userId: 'b',
      displayName: 'Bob',
      email: 'b@example.com',
      role: 'editor' as const,
      walletIds: ['home'],
      addedAt: 3,
    }
    setup.http.expectOne('/api/sharing/books/p1').flush(envelope({ ...NO_ONE, members: [member] }))
    await settle()
    const book = bookService.byId('p1')?.name ?? ''
    expect(toasts()).toEqual([`Bob รับคำเชิญเข้าสมุด ${book} แล้ว`])
    expect(service.owner('p1')?.members).toEqual([member])
  })
})
