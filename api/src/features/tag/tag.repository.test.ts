import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '@/core/database'
import { users } from '@/core/database/schema/auth'
import { books } from '@/core/database/schema/book'
import { tags } from '@/core/database/schema/tag'
import { keepLiveTagIds, tagIdsOf } from '@/core/database/tag-link'
import { openMigratedDatabase } from '@/core/database/test-database'
import type { SyncPushHandler, SyncRowWrite } from '@/core/sync'
import { makeTempDir, removeTempDir } from '@/shared/testing/temp-dir'
import { TAG_LIMITS, TAG_MESSAGE } from './tag.const'
import { tagSyncHandler } from './tag.repository'

let dir: string
let close: () => void
let db: Database
const push = tagSyncHandler.push as SyncPushHandler

const tag = (id: string, changeSeq: number, extra: Partial<SyncRowWrite> = {}) => ({
  id,
  bookId: 'pa',
  name: 'งาน',
  color: '#2563eb',
  createdAt: 1000,
  updatedAt: 1000,
  deletedAt: null,
  changeSeq,
  updatedBy: 'alice',
  ...extra,
})
const input = (row: ReturnType<typeof tag>) => {
  const { changeSeq: _seq, updatedBy: _by, ...rest } = row
  return rest
}

beforeEach(async () => {
  dir = makeTempDir('tag')
  const created = await openMigratedDatabase(dir)
  await created.db.insert(users).values([
    { id: 'alice', email: 'a@example.com', displayName: 'a' },
    { id: 'bob', email: 'b@example.com', displayName: 'b' },
  ])
  await created.db.insert(books).values(
    ['pa', 'pa2', 'gone', 'pb'].map((id) => ({
      id,
      userId: id === 'pb' ? 'bob' : 'alice',
      name: id,
      icon: 'lucideHouse',
      color: '#15803d',
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: id === 'gone' ? 5 : null,
      changeSeq: 1,
      updatedBy: 'alice',
    }))
  )
  db = created.db
  close = () => created.client.close()
})

afterEach(() => {
  close()
  removeTempDir(dir)
})

describe('tagSyncHandler', () => {
  it('writes a tag and replaces it on the next write, without userId; pulls only the user’s', async () => {
    expect(await push.write(db, 'alice', tag('t1', 15))).toEqual(tag('t1', 15))
    await push.write(db, 'alice', tag('t1', 16, { name: 'ทำงาน' }))
    expect(await push.find(db, 't1')).toEqual({
      ownerId: 'alice',
      row: tag('t1', 16, { name: 'ทำงาน' }),
    })
    await push.write(db, 'bob', tag('bobs', 17, { bookId: 'pb' }))
    expect((await tagSyncHandler.pull(db, 'alice', 0, 100)).map((row) => row.id)).toEqual(['t1'])
    expect(await tagSyncHandler.pull(db, 'alice', 16, 100)).toEqual([])
  })

  it('validates the shape: a trimmed name of 1–30 and a #rrggbb colour (rule 2)', () => {
    const valid = input(
      tag('00000000-0000-7000-8000-000000000001', 1, {
        bookId: '00000000-0000-7000-8000-0000000000aa',
      })
    )
    expect(push.validate({ ...valid, name: ' งาน ' })).toMatchObject({
      ok: true,
      row: { name: 'งาน', deletedAt: null },
    })
    expect(push.validate({ ...valid, name: 'x'.repeat(TAG_LIMITS.NAME_MAX) })).toMatchObject({
      ok: true,
    })
    for (const bad of [
      { name: '  ' },
      { name: 'x'.repeat(TAG_LIMITS.NAME_MAX + 1) },
      { color: 'blue' },
      { color: '#2563EB' },
      { bookId: 'pa' },
    ]) {
      expect(push.validate({ ...valid, ...bad }), JSON.stringify(bad)).toMatchObject({ ok: false })
    }
  })

  it('needs a live book of the user and never moves to another (rule 1)', async () => {
    expect(await push.check(db, 'alice', tag('t1', 0))).toBeNull()
    expect(await push.check(db, 'alice', tag('t1', 0, { bookId: 'gone' }))).toBe(
      TAG_MESSAGE.BOOK_GONE
    )
    expect(await push.check(db, 'alice', tag('t1', 0, { bookId: 'pb' }))).toBe(
      TAG_MESSAGE.BOOK_GONE
    )
    await push.write(db, 'alice', tag('t1', 1))
    expect(await push.check(db, 'alice', tag('t1', 0, { bookId: 'pa2' }))).toBe(
      TAG_MESSAGE.BOOK_FIXED
    )
    expect(await push.check(db, 'alice', tag('t1', 0, { bookId: 'gone', deletedAt: 9 }))).toBe(null)
  })

  it('refuses a name another live tag of the book holds, case ignored (rule 2)', async () => {
    await push.write(db, 'alice', tag('t1', 1, { name: 'Work' }))
    expect(await push.check(db, 'alice', tag('t2', 0, { name: 'work' }))).toBe(
      TAG_MESSAGE.NAME_TAKEN
    )
    // The tag itself, another book and a deleted holder pass.
    expect(await push.check(db, 'alice', tag('t1', 0, { name: 'WORK' }))).toBeNull()
    expect(await push.check(db, 'alice', tag('t2', 0, { name: 'work', bookId: 'pa2' }))).toBeNull()
    await push.write(db, 'alice', tag('t1', 2, { name: 'Work', deletedAt: 5 }))
    expect(await push.check(db, 'alice', tag('t2', 0, { name: 'work' }))).toBeNull()
  })

  it('holds at most 50 live tags per book; stored and deleted ones pass (rule 2)', async () => {
    await db.insert(tags).values(
      Array.from({ length: TAG_LIMITS.PER_BOOK }, (_, i) => ({
        ...tag(`t${i}`, i + 1, { name: `แท็ก ${i}` }),
        userId: 'alice',
      }))
    )
    expect(await push.check(db, 'alice', tag('new', 0, { name: 'ใหม่' }))).toBe(TAG_MESSAGE.LIMIT)
    expect(await push.check(db, 'alice', tag('t3', 0, { name: 'แก้ชื่อ' }))).toBeNull()
    expect(await push.check(db, 'alice', tag('new', 0, { name: 'ใหม่', bookId: 'pa2' }))).toBeNull()
    expect(await push.check(db, 'alice', tag('new', 0, { deletedAt: 9 }))).toBeNull()
    await push.write(db, 'alice', tag('t4', 99, { name: 'แท็ก 4', deletedAt: 9 }))
    expect(await push.check(db, 'alice', tag('new', 0, { name: 'ใหม่' }))).toBeNull()
  })

  it('purges tombstones older than the cutoff and reports the highest changeSeq', async () => {
    await push.write(db, 'alice', tag('old', 3, { deletedAt: 10 }))
    await push.write(db, 'alice', tag('new', 4, { name: 'อื่น', deletedAt: 500 }))
    expect(await push.purge(db, 100)).toEqual({ removed: 1, maxSeq: 3 })
    expect((await tagSyncHandler.pull(db, 'alice', 0, 100)).map((row) => row.id)).toEqual(['new'])
  })
})

describe('tagIdsOf', () => {
  it('reads an array of strings, anything else as none', () => {
    expect(tagIdsOf(['a', 'b'])).toEqual(['a', 'b'])
    expect(tagIdsOf(['a', 2, null])).toEqual(['a'])
    expect(tagIdsOf('a')).toEqual([])
    expect(tagIdsOf(null)).toEqual([])
  })
})

describe('keepLiveTagIds', () => {
  it('keeps the owner’s live tags of the book in the order sent, dropping the rest (rule 5)', async () => {
    await push.write(db, 'alice', tag('a', 1, { name: 'a' }))
    await push.write(db, 'alice', tag('b', 2, { name: 'b' }))
    await push.write(db, 'alice', tag('gone', 3, { name: 'c', deletedAt: 5 }))
    await push.write(db, 'alice', tag('other', 4, { name: 'd', bookId: 'pa2' }))
    await push.write(db, 'bob', tag('bobs', 5, { name: 'e', bookId: 'pb' }))
    expect(
      await keepLiveTagIds(db, 'alice', ['b', 'gone', 'other', 'bobs', 'missing', 'a'], 'pa')
    ).toEqual(['b', 'a'])
    expect(await keepLiveTagIds(db, 'alice', [], 'pa')).toEqual([])
  })
})
