import { join } from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { users } from '@/core/database/schema/auth'
import { openMigratedDatabase } from '@/core/database/test-database'
import { accessTokens } from '@/core/security'
import { HttpStatus } from '@/shared/consts'
import { makeTempDir, removeTempDir } from '@/shared/testing/temp-dir'
import type { AppResponse } from '@/shared/types'
import type { PullResult } from './sync.entity'
import type { SyncPushData } from './sync.type'
import type { Express } from 'express'

// One journey through the real createApp(): routes mounted, every feature's sync handler
// registered, auth in front. The rules are in sync.service.test.ts.

const USER_ID = 'e2e-user'
const DEVICE_ID = '11111111-1111-4111-8111-111111111111'
const BOOK_ID = '0199a000-0000-7000-8000-0000000000b1'

let dir: string
let app: Express
let closeApp: () => void

beforeAll(async () => {
  dir = makeTempDir('sync-e2e')
  const seeded = await openMigratedDatabase(dir)
  await seeded.db
    .insert(users)
    .values({ id: USER_ID, email: 'e2e@example.com', displayName: 'E2E' })
  seeded.client.close()

  // The app opens DATABASE_URL when it's imported: point it at the file, then import afresh.
  vi.stubEnv('DATABASE_URL', `file:${join(dir, 'test.db')}`)
  vi.resetModules()
  app = (await import('@/app')).createApp()
  const { client } = await import('@/core/database')
  closeApp = () => client.close()
})

afterAll(() => {
  closeApp()
  vi.unstubAllEnvs()
  removeTempDir(dir)
})

const bearer = async () => `Bearer ${await accessTokens.sign({ sub: USER_ID, sid: 'family-1' })}`

const push = async (op: 'upsert' | 'delete', row: Record<string, unknown>, opId: string) =>
  request(app)
    .post('/sync/push')
    .set('Authorization', await bearer())
    .send({ deviceId: DEVICE_ID, ops: [{ opId, table: 'books', op, row, baseSeq: null }] })

const pull = async (since: number) =>
  request(app)
    .get(`/sync/pull?deviceId=${DEVICE_ID}&since=${since}`)
    .set('Authorization', await bearer())

const bookIn = (res: request.Response) =>
  (res.body as AppResponse<PullResult>).data?.changes.find(
    (change) => change.table === 'books' && change.row.id === BOOK_ID
  )?.row

describe('sync API', () => {
  it('runs a book through push → pull → delete → pull', async () => {
    const book = {
      id: BOOK_ID,
      name: 'Home',
      icon: 'lucideHouse',
      color: '#112233',
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    }

    const created = await push('upsert', book, '0199a000-0000-7000-8000-000000000001')
    expect(created.status).toBe(HttpStatus.OK)
    expect((created.body as AppResponse<SyncPushData>).data?.results[0]?.status).toBe('applied')

    const pulled = await pull(0)
    expect(pulled.status).toBe(HttpStatus.OK)
    expect(bookIn(pulled)).toMatchObject({ name: 'Home', deletedAt: null })
    const { cursor } = (pulled.body as AppResponse<PullResult>).data as PullResult

    const deleted = await push(
      'delete',
      { ...book, updatedAt: 2 },
      '0199a000-0000-7000-8000-000000000002'
    )
    expect((deleted.body as AppResponse<SyncPushData>).data?.results[0]?.status).toBe('applied')

    const tombstone = await pull(cursor)
    expect(bookIn(tombstone)?.deletedAt).toEqual(expect.any(Number))
  })
})
