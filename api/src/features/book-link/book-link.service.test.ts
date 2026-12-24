import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bookLinks, books, reportLinks, transactions, users, wallets } from '@/core/database/schema'
import { LINKS_PER_USER } from '@/shared/consts'
import { BOOK_LINK_LIMITS as L } from './book-link.const'
import { ALL_DAYS, ID, NOW, setUpBookLinks, VIEW } from './book-link.fixture'

let setup: Awaited<ReturnType<typeof setUpBookLinks>>

beforeEach(async () => {
  setup = await setUpBookLinks()
})

afterEach(() => {
  setup.close()
})

const GONE = { status: 404 }
const DECEMBER = { from: '2026-12-01', to: '2026-12-31' }

const create = async (view: Partial<typeof VIEW> = {}, days = 7) =>
  setup.service.create(ID.alice, ID.trip, { ...VIEW, ...view }, days)

describe('opening a link', () => {
  it('reads the book as it is now, saying nothing of the owner or the wallets', async () => {
    await setup.earn('2026-12-20', 50_000)
    await setup.add(ID.noodles, '2026-12-21', 12_000, { note: 'มื้อเย็น' })
    const { token } = await create()

    const opened = await setup.service.open(token, ALL_DAYS)
    expect(opened.book).toEqual({ name: 'ทริปกองกลาง', icon: 'lucidePlane', color: '#0369a1' })
    expect(opened.currencies).toEqual([
      expect.objectContaining({
        code: 'THB',
        minorUnit: 2,
        opening: 100_000,
        income: 50_000,
        expense: 12_000,
      }),
    ])
    // A sub-category's money is under its parent here, and by its own name in the rows.
    expect(opened.currencies[0].categories.map(({ name }) => name)).toEqual(['เงินกองกลาง', 'อาหาร'])
    expect(opened.transactions?.rows[0]).toMatchObject({ name: 'ก๋วยเตี๋ยว', note: 'มื้อเย็น' })
    const said = JSON.stringify(opened)
    for (const secret of ['Alice', 'alice@', 'เงินสด', ID.alice, ID.cash]) {
      expect(said).not.toContain(secret)
    }

    await setup.spend('2026-12-24', 8_000)
    const later = await setup.service.open(token, ALL_DAYS)
    expect(later.currencies[0].expense).toBe(20_000)
  })

  it('shows only the wallets picked, one entry per currency', async () => {
    await setup.spend('2026-12-20', 700, { walletId: ID.savings })
    const { token } = await create()
    expect((await setup.service.open(token, ALL_DAYS)).transactions?.count).toBe(0)

    const all = await create({ walletIds: [ID.cash, ID.savings, ID.yen] })
    const { currencies } = await setup.service.open(all.token, ALL_DAYS)
    expect(currencies.map(({ code, opening, expense }) => [code, opening, expense])).toEqual([
      ['THB', 100_000, 700],
      ['JPY', 5_000, 0],
    ])
  })

  it('sends no notes, or no transactions, when they are off', async () => {
    await setup.spend('2026-12-20', 700, { note: 'ความลับ' })
    const noNotes = await create({ showNotes: false })
    const without = await setup.service.open(noNotes.token, ALL_DAYS)
    expect(without.transactions?.rows).toHaveLength(1)
    expect(JSON.stringify(without)).not.toContain('ความลับ')

    const totals = await create({ showTransactions: false })
    const opened = await setup.service.open(totals.token, ALL_DAYS)
    expect(opened.transactions).toBeNull()
    expect(opened.currencies[0].expense).toBe(700)
    expect(JSON.stringify(opened)).not.toContain('ความลับ')
  })

  it('leaves out wallets archived or deleted since, and deleted transactions', async () => {
    const id = await setup.spend('2026-12-20', 700)
    const { token } = await create({ walletIds: [ID.cash, ID.savings] })
    await setup.db.update(transactions).set({ deletedAt: 5 }).where(eq(transactions.id, id))
    await setup.db.update(wallets).set({ isArchived: true }).where(eq(wallets.id, ID.savings))
    const opened = await setup.service.open(token, ALL_DAYS)
    expect(opened.currencies[0]).toMatchObject({ opening: 100_000, expense: 0 })

    await setup.db.update(wallets).set({ deletedAt: 5 }).where(eq(wallets.id, ID.cash))
    await expect(setup.service.open(token, ALL_DAYS)).rejects.toMatchObject(GONE)
  })

  it('cuts a long list at a whole day', async () => {
    for (let i = 0; i < 3; i++) {
      await setup.spend('2026-12-01', 100)
    }
    await setup.db.insert(transactions).values(
      Array.from({ length: L.ROWS_MAX - 1 }, (_, i) => ({
        id: `00000000-0000-7000-9000-${String(i).padStart(12, '0')}`,
        userId: ID.alice,
        bookId: ID.trip,
        walletId: ID.cash,
        categoryId: ID.food,
        amount: 1,
        occurredOn: '2026-12-02',
        note: '',
        excludeFromReport: false,
        createdAt: 1,
        updatedAt: 1,
        changeSeq: 1,
        updatedBy: ID.alice,
      }))
    )
    const { token } = await create()
    const { transactions: shown } = await setup.service.open(token, ALL_DAYS)
    expect(shown?.count).toBe(L.ROWS_MAX + 2)
    expect(shown?.rows).toHaveLength(L.ROWS_MAX - 1)
    expect(shown?.rows.at(-1)?.occurredOn).toBe('2026-12-02')
  })
})

describe('the days a reader asks for', () => {
  it('opens each month with what the one before left, transfers included', async () => {
    await setup.earn('2026-10-01', 50_000)
    await setup.spend('2026-11-05', 20_000)
    await setup.move('2026-11-10', 30_000)
    await setup.spend('2026-12-05', 10_000)

    const october = await setup.look({}, { from: '2026-10-01', to: '2026-10-31' })
    const november = await setup.look({}, { from: '2026-11-01', to: '2026-11-30' })
    const december = await setup.look({}, DECEMBER)
    expect(october.left).toBe(150_000)
    // The transfer counts from the start of the month it is in.
    expect(november).toMatchObject({ opening: 120_000, left: 100_000, days: ['2026-11-05'] })
    expect(december).toMatchObject({ opening: 100_000, left: 90_000, days: ['2026-12-05'] })
    expect(december.span).toEqual({ first: '2026-10-01', last: '2026-12-05' })
  })

  it('answers a short book whole at first, and only then', async () => {
    await setup.spend('2026-11-28', 100)
    await setup.spend('2026-12-28', 100)
    const first = await setup.look({}, DECEMBER, true)
    expect(first.range).toEqual(ALL_DAYS)
    expect(first.days).toHaveLength(2)
    expect((await setup.look({}, DECEMBER)).range).toEqual(DECEMBER)

    // 32 days: no longer short.
    await setup.spend('2026-12-29', 100)
    expect((await setup.look({}, DECEMBER, true)).range).toEqual(DECEMBER)
  })

  it('has no span without transactions', async () => {
    expect(await setup.look({}, DECEMBER, true)).toMatchObject({ span: null, range: DECEMBER })
  })
})

describe('the days the owner shows', () => {
  beforeEach(async () => {
    await setup.spend('2026-10-05', 1_000)
    await setup.spend('2026-12-14', 2_000)
    await setup.spend('2026-12-21', 4_000)
    await setup.spend('2026-12-23', 8_000)
    await setup.move('2026-12-22', 16_000)
  })

  it('tells what came before as the opening only', async () => {
    const shown = await setup.look({ showFrom: '2026-12-14' })
    expect(shown).toMatchObject({
      left: 69_000,
      days: ['2026-12-23', '2026-12-21', '2026-12-14'],
      span: { first: '2026-12-14', last: '2026-12-23' },
    })
  })

  it('tells nothing of what came after, whole on the first look', async () => {
    const view = { showFrom: '2026-12-14', showTo: '2026-12-21' }
    const shown = {
      opening: 99_000,
      left: 93_000,
      days: ['2026-12-21', '2026-12-14'],
      span: { first: '2026-12-14', last: '2026-12-21' },
    }
    expect(await setup.look(view)).toMatchObject(shown)
    expect(await setup.look(view, DECEMBER, true)).toMatchObject({ ...shown, range: ALL_DAYS })
  })

  it.each([
    ['before them', { from: '2026-10-01', to: '2026-10-31' }],
    ['after them', { from: '2026-12-22', to: '2026-12-31' }],
    ['around them', { from: '2026-10-01', to: '2026-12-31' }],
  ])('never answers for days %s', async (_name, range) => {
    const shown = await setup.look({ showFrom: '2026-12-14', showTo: '2026-12-21' }, range)
    expect(shown.days?.every((day) => day >= '2026-12-14' && day <= '2026-12-21')).toBe(true)
    // 99,000 is left before 14 Dec and 93,000 on 21 Dec: no other day's balance may show.
    expect(shown.left).toBeGreaterThanOrEqual(93_000)
    expect(shown.opening).toBeLessThanOrEqual(99_000)
  })
})

describe('making a link', () => {
  it('keeps only a hash of the token', async () => {
    const link = await create()
    expect(link.expiresAt).toBe(NOW + 7 * L.DAY_MS)
    expect(link.token).toMatch(/^[\w-]{43}$/)
    expect(JSON.stringify(await setup.db.select().from(bookLinks))).not.toContain(link.token)
  })

  it('refuses a book of someone else and a wallet that isn’t the book’s', async () => {
    await expect(setup.service.create(ID.bob, ID.trip, VIEW, 7)).rejects.toMatchObject(GONE)
    const refused = { status: 409, code: 'BOOK_LINK_WALLETS_INVALID' }
    await expect(create({ walletIds: [ID.cash, ID.bobWallet] })).rejects.toMatchObject(refused)
    const { id } = await create()
    const view = { ...VIEW, walletIds: [ID.bobWallet] }
    await expect(setup.service.update(ID.alice, id, view)).rejects.toMatchObject(refused)
  })

  it('shares its limit with report links; expired ones don’t count', async () => {
    const report = (n: number) => ({
      userId: ID.alice,
      tokenHash: `r${n}`,
      content: {},
      createdAt: NOW,
      expiresAt: NOW + 40 * L.DAY_MS,
    })
    await setup.db.insert(reportLinks).values(Array.from({ length: 2 }, (_, n) => report(n)))
    for (let i = 2; i < LINKS_PER_USER; i++) {
      await create({}, 1)
    }
    await expect(create()).rejects.toMatchObject({ status: 409, code: 'BOOK_LINK_LIMIT' })
    setup.clock.now += L.DAY_MS
    await create()
    await expect(setup.db.$count(bookLinks)).resolves.toBe(1)
  })
})

describe('the owner’s links', () => {
  it('lists their own live ones, newest first', async () => {
    const first = await create({}, 1)
    setup.clock.now += 1000
    const second = await create({ showNotes: false, showFrom: '2026-12-01', showTo: '2026-12-24' })
    const list = await setup.service.list(ID.alice)
    expect(list.map(({ id }) => id)).toEqual([second.id, first.id])
    expect(list[0]).toMatchObject({
      bookName: 'ทริปกองกลาง',
      showNotes: false,
      showFrom: '2026-12-01',
      showTo: '2026-12-24',
    })
    await expect(setup.service.list(ID.bob)).resolves.toEqual([])
    setup.clock.now = first.expiresAt
    expect(await setup.service.list(ID.alice)).toHaveLength(1)
  })

  it('changes what a link shows and how long it lasts, at the same address', async () => {
    await setup.spend('2026-12-20', 700)
    const { id, token, expiresAt } = await create({}, 1)
    const changed = await setup.service.update(ID.alice, id, { ...VIEW, showTransactions: false })
    expect(changed).toMatchObject({ showTransactions: false, expiresAt })
    expect((await setup.service.open(token, ALL_DAYS)).transactions).toBeNull()

    setup.clock.now += 1000
    const renewed = await setup.service.renew(ID.alice, id, 30)
    expect(renewed.expiresAt).toBe(setup.clock.now + 30 * L.DAY_MS)
    setup.clock.now = expiresAt
    await expect(setup.service.open(token, ALL_DAYS)).resolves.toBeDefined()
  })

  it('neither opens nor renews once it has ended', async () => {
    const { id, token, expiresAt } = await create({}, 1)
    setup.clock.now = expiresAt - 1
    await expect(setup.service.open(token, ALL_DAYS)).resolves.toBeDefined()
    setup.clock.now = expiresAt
    await expect(setup.service.open(token, ALL_DAYS)).rejects.toMatchObject(GONE)
    await expect(setup.service.renew(ID.alice, id, 7)).rejects.toMatchObject(GONE)
    await expect(setup.service.open('nope', ALL_DAYS)).rejects.toMatchObject(GONE)
  })

  it('are nobody else’s to change or cancel', async () => {
    const { id, token } = await create()
    await expect(setup.service.update(ID.bob, id, VIEW)).rejects.toMatchObject(GONE)
    await expect(setup.service.renew(ID.bob, id, 7)).rejects.toMatchObject(GONE)
    await expect(setup.service.remove(ID.bob, id)).rejects.toMatchObject(GONE)
    await setup.service.remove(ID.alice, id)
    await expect(setup.service.open(token, ALL_DAYS)).rejects.toMatchObject(GONE)
  })

  it('stop with the book and with the account', async () => {
    const { token } = await create()
    await setup.db.update(books).set({ deletedAt: 5 }).where(eq(books.id, ID.trip))
    await expect(setup.service.open(token, ALL_DAYS)).rejects.toMatchObject(GONE)
    await expect(setup.service.list(ID.alice)).resolves.toEqual([])
    await setup.db.delete(users).where(eq(users.id, ID.alice))
    await expect(setup.db.$count(bookLinks)).resolves.toBe(0)
  })
})
