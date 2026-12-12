import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '@/core/database'
import { users } from '@/core/database/schema/auth'
import { books } from '@/core/database/schema/book'
import { walletMembers, wallets } from '@/core/database/schema/wallet'
import { createTestDatabase } from '@/core/database/test-database'
import type { TestDatabase } from '@/core/database/test-database'
import { createLocalLiveProvider, createMemoryLiveProvider } from '@/core/live'
import type { LiveMessage, LiveProvider } from '@/core/live'
import { LiveProviderName } from '@/shared/types'
import { createLiveRepository } from './live.repository'
import { createLiveService } from './live.service'

const poke = { seq: 9, deviceId: 'phone' }
const sync = { createdAt: 1, updatedAt: 1, changeSeq: 1, updatedBy: 'alice' }

let test: TestDatabase

beforeEach(async () => {
  test = await createTestDatabase('live-service')
})

afterEach(() => {
  test.close()
})

/** Alice's book `pa` with one wallet shared with Bob, so Bob may hear `book:pa` (rule 3). */
const shareBookWithBob = async (db: Database) => {
  await db.insert(users).values([
    { id: 'alice', email: 'a@example.com', displayName: 'a' },
    { id: 'bob', email: 'b@example.com', displayName: 'b' },
  ])
  await db.insert(books).values({
    id: 'pa',
    userId: 'alice',
    name: 'pa',
    icon: 'lucideHouse',
    color: '#15803d',
    sortOrder: 0,
    ...sync,
  })
  await db.insert(wallets).values({
    id: 'home',
    userId: 'alice',
    bookId: 'pa',
    name: 'home',
    currencyCode: 'THB',
    initialBalance: 0,
    icon: 'lucideWallet',
    color: '#2563eb',
    excludeFromTotal: false,
    isArchived: false,
    sortOrder: 0,
    ...sync,
  })
  await db
    .insert(walletMembers)
    .values({ walletId: 'home', userId: 'bob', role: 'viewer', addedAt: 1 })
}

const unshare = async (db: Database) => {
  await db.delete(walletMembers)
}

const serviceOn = (provider: LiveProvider) =>
  createLiveService({ liveRepo: createLiveRepository(test.db), provider })

describe('createLiveService › token', () => {
  it('grants an Ably token for the user and the books they may hear now (rule 8)', async () => {
    await shareBookWithBob(test.db)
    const provider = createMemoryLiveProvider(LiveProviderName.ABLY)
    const service = serviceOn(provider)
    expect(await service.token('bob')).toMatchObject({ provider: 'ably' })
    await unshare(test.db)
    await service.token('bob')
    expect(provider.grants).toEqual([
      { userId: 'bob', bookIds: ['pa'] },
      { userId: 'bob', bookIds: [] },
    ])
  })

  it('answers only the provider for local and disabled', async () => {
    for (const name of [LiveProviderName.LOCAL, LiveProviderName.DISABLED]) {
      const service = serviceOn(createMemoryLiveProvider(name))
      expect(await service.token('bob')).toEqual({ provider: name })
    }
  })
})

describe('createLiveService › listen', () => {
  it('refuses a stream unless the provider is local (404)', () => {
    const service = serviceOn(createMemoryLiveProvider(LiveProviderName.ABLY))
    expect(() => service.listen('bob', () => undefined)).toThrow('Live stream not found')
  })

  it("delivers a shared book's pokes while the user may hear it (rule 3, per poke)", async () => {
    await shareBookWithBob(test.db)
    const provider = createLocalLiveProvider()
    const service = serviceOn(provider)
    const got: LiveMessage[] = []
    service.listen('bob', (message) => got.push(message))
    await provider.publish({ channel: 'book:pa', poke })
    await unshare(test.db)
    await provider.publish({ channel: 'book:pa', poke })
    await provider.publish({ channel: 'user:bob', poke })
    expect(got.map((m) => m.channel)).toEqual(['book:pa', 'user:bob'])
  })
})
