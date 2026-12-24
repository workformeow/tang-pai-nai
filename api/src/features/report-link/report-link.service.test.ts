import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { reportLinks, users } from '@/core/database/schema'
import { REPORT_LINK_LIMITS as L } from './report-link.const'
import { ID, REPORT, ROW, setUpReportLinks } from './report-link.fixture'

let setup: Awaited<ReturnType<typeof setUpReportLinks>>

beforeEach(async () => {
  setup = await setUpReportLinks()
})

afterEach(() => {
  setup.close()
})

const GONE = { status: 404 }

describe('create and open', () => {
  it('opens the report as it was sent, saying nothing of who shared it', async () => {
    const link = await setup.service.create(ID.alice, REPORT, 7)

    expect(link.expiresAt).toBe(setup.clock.now + 7 * L.DAY_MS)
    await expect(setup.service.open(link.token)).resolves.toEqual({
      report: REPORT,
      createdAt: link.createdAt,
      expiresAt: link.expiresAt,
    })
  })

  it('keeps only a hash of the token', async () => {
    const link = await setup.service.create(ID.alice, REPORT, 7)

    const rows = await setup.db.select().from(reportLinks)
    expect(rows).toHaveLength(1)
    expect(JSON.stringify(rows)).not.toContain(link.token)
    // 32 random bytes: nobody guesses one.
    expect(link.token).toMatch(/^[\w-]{43}$/)
  })

  it('stops opening at its last moment, and a wrong token never opens', async () => {
    const link = await setup.service.create(ID.alice, REPORT, 1)

    setup.clock.now = link.expiresAt - 1
    await expect(setup.service.open(link.token)).resolves.toMatchObject({ report: REPORT })
    setup.clock.now = link.expiresAt
    await expect(setup.service.open(link.token)).rejects.toMatchObject(GONE)
    await expect(setup.service.open('nope')).rejects.toMatchObject(GONE)
  })
})

describe('the owner’s list', () => {
  it('holds their own live links, newest first, without the figures or the token', async () => {
    const first = await setup.service.create(ID.alice, REPORT, 1)
    setup.clock.now += 1000
    const withRows = { ...REPORT, transactions: { count: 1, rows: [ROW] } }
    const second = await setup.service.create(ID.alice, withRows, 30)
    await setup.service.create(ID.bob, REPORT, 7)

    const shown = { name: REPORT.name, period: REPORT.period }
    await expect(setup.service.list(ID.alice)).resolves.toEqual([
      {
        ...shown,
        id: second.id,
        withTransactions: true,
        createdAt: second.createdAt,
        expiresAt: second.expiresAt,
      },
      {
        ...shown,
        id: first.id,
        withTransactions: false,
        createdAt: first.createdAt,
        expiresAt: first.expiresAt,
      },
    ])
    setup.clock.now = first.expiresAt
    const left = await setup.service.list(ID.alice)
    expect(left.map((link) => link.id)).toEqual([second.id])
  })

  it('cancels a link at once, only their own', async () => {
    const link = await setup.service.create(ID.alice, REPORT, 7)

    await expect(setup.service.remove(ID.bob, link.id)).rejects.toMatchObject(GONE)
    await expect(setup.service.open(link.token)).resolves.toBeDefined()
    await setup.service.remove(ID.alice, link.id)
    await expect(setup.service.open(link.token)).rejects.toMatchObject(GONE)
    await expect(setup.service.remove(ID.alice, link.id)).rejects.toMatchObject(GONE)
  })

  it('has a limit that expired and cancelled links don’t count towards', async () => {
    for (let i = 0; i < L.PER_USER; i++) {
      await setup.service.create(ID.alice, REPORT, 1)
    }
    const refused = { status: 409, code: 'REPORT_LINK_LIMIT' }
    await expect(setup.service.create(ID.alice, REPORT, 1)).rejects.toMatchObject(refused)
    await expect(setup.service.create(ID.bob, REPORT, 1)).resolves.toBeDefined()

    const [one] = await setup.service.list(ID.alice)
    await setup.service.remove(ID.alice, one.id)
    await setup.service.create(ID.alice, REPORT, 1)
    setup.clock.now += L.DAY_MS
    await setup.service.create(ID.alice, REPORT, 1)
    // The expired ones went as the new one was made.
    await expect(setup.db.$count(reportLinks, eq(reportLinks.userId, ID.alice))).resolves.toBe(1)
  })

  it('goes with the account', async () => {
    const link = await setup.service.create(ID.alice, REPORT, 7)
    await setup.db.delete(users).where(eq(users.id, ID.alice))
    await expect(setup.service.open(link.token)).rejects.toMatchObject(GONE)
  })
})
