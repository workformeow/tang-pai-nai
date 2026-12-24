import { users } from '@/core/database/schema'
import { openMigratedDatabase } from '@/core/database/test-database'
import { makeTempDir, removeTempDir } from '@/shared/testing/temp-dir'
import { createReportLinkRepository } from './report-link.repository'
import { createReportLinkService } from './report-link.service'
import type { SharedReport } from './report-link.entity'

export const ID = {
  alice: '00000000-0000-7000-8000-00000000000a',
  bob: '00000000-0000-7000-8000-00000000000b',
  demo: '00000000-0000-7000-8000-00000000000d',
  nothing: '00000000-0000-7000-8000-0000000000ff',
} as const

/** "แมว · Dec 2026", totals only, as the web app sends it. */
export const REPORT = {
  name: 'แมว',
  icon: 'lucideCat',
  color: '#7e22ce',
  type: 'expense',
  directOnly: false,
  period: { unit: 'month', from: '2026-12-01', to: '2026-12-31' },
  currencyCode: 'THB',
  minorUnit: 2,
  total: 205_000,
  shares: [{ name: 'อาหารแมว', icon: 'lucideFish', color: '#b91c1c', amount: 205_000 }],
  transactions: null,
} satisfies SharedReport

export const ROW = {
  name: 'อาหารแมว',
  icon: 'lucideFish',
  color: '#b91c1c',
  occurredOn: '2026-12-09',
  amount: 205_000,
  note: 'อาหารเม็ด 3 กก.',
}

/** A migrated database of its own with two users and a demo one, and a clock to move. */
export const setUpReportLinks = async () => {
  const dir = makeTempDir('report-link')
  const { client, db } = await openMigratedDatabase(dir)
  const clock = { now: Date.UTC(2026, 11, 24) }
  await db.insert(users).values([
    { id: ID.alice, email: 'alice@example.com', displayName: 'Alice' },
    { id: ID.bob, email: 'bob@example.com', displayName: 'Bob' },
    { id: ID.demo, email: 'demo@example.com', displayName: 'Demo', isDemo: true },
  ])
  const repo = createReportLinkRepository(db)
  const service = createReportLinkService({ reportLinkRepo: repo, now: () => clock.now })
  const close = () => {
    client.close()
    removeTempDir(dir)
  }
  return { db, repo, service, clock, close }
}
