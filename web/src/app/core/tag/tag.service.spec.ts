import { TestBed } from '@angular/core/testing'
import { NonNullableFormBuilder } from '@angular/forms'
import { setUpEvents } from '@/core/event/event-testing'
import { getRow, listOps } from '@/core/offline'
import { TransactionService } from '@/core/transaction'
import { tagNameFree, TagService } from './tag.service'
import { TAG_LIMITS } from './tag.type'

describe('TagService', () => {
  let setup: Awaited<ReturnType<typeof setUpEvents>>
  let tags: TagService

  const tag = (id: string, name: string, extra: object = {}) =>
    setup.pulled('tags', { id, bookId: 'p1', name, color: '#2563eb', ...extra })

  beforeEach(async () => {
    localStorage.clear()
    setup = await setUpEvents()
    tags = TestBed.inject(TagService)
    tag('work', 'งาน')
    tag('claim', 'เบิกได้')
    tag('Alpha', 'alpha')
    tag('gone', 'เก่า', { deletedAt: 5 })
    tag('other', 'อื่น', { bookId: 'p2' })
    setup.transaction('t1', { tagIds: ['work', 'claim'] })
    setup.transaction('t2', { tagIds: ['work'] })
    setup.transaction('t3', { tagIds: ['work'], deletedAt: 5 })
  })

  afterEach(() => setup.db.close())

  it('lists the book’s live tags by name with their live rows (rules 3, 7)', () => {
    expect(tags.items().map((item) => [item.tag.name, item.count])).toEqual([
      ['alpha', 0],
      ['งาน', 2],
      ['เบิกได้', 1],
    ])
    expect(tags.byId('work')?.name).toBe('งาน')
    expect(tags.byId('gone')).toBeNull()
    expect(
      TestBed.inject(TransactionService)
        .tagOptions('p1')
        .map((t) => t.id)
    ).toEqual(['Alpha', 'work', 'claim'])
  })

  it('knows a taken name with case ignored, except the tag itself (rule 2)', () => {
    expect(tags.nameTaken(' ALPHA ')).toBe(true)
    expect(tags.nameTaken('alpha', 'Alpha')).toBe(false)
    expect(tags.nameTaken('เก่า')).toBe(false)
    const control = TestBed.inject(NonNullableFormBuilder).control('งาน', [
      tagNameFree(tags, () => null),
    ])
    expect(control.errors).toEqual({ nameTaken: 'tags.nameTaken' })
  })

  it('stops at 50 tags in the book (rule 2)', () => {
    expect(tags.atLimit()).toBe(false)
    for (let i = 3; i < TAG_LIMITS.PER_BOOK; i++) {
      tag(`t${i}`, `แท็ก ${i}`)
    }
    expect(tags.atLimit()).toBe(true)
  })

  it('creates and edits a tag through the outbox, trimming the name', () => {
    const id = tags.save(null, { name: '  เที่ยว ', color: '#db2777' })
    expect(getRow(setup.db, 'tags', id)).toMatchObject({
      bookId: 'p1',
      name: 'เที่ยว',
      color: '#db2777',
      deletedAt: null,
    })
    tags.save(id, { name: 'ท่องเที่ยว', color: '#db2777' })
    expect(getRow(setup.db, 'tags', id)).toMatchObject({ name: 'ท่องเที่ยว' })
    // The edit folds into the pending create: one op carries the latest row.
    expect(listOps(setup.db, 'pending').map((op) => [op.table, op.op])).toEqual([
      ['tags', 'upsert'],
    ])
  })

  it('deletes only the tag: its rows keep the id (rule 7)', () => {
    tags.remove('work')
    expect(getRow(setup.db, 'tags', 'work')?.['deletedAt']).toEqual(expect.any(Number))
    expect(getRow(setup.db, 'transactions', 't1')?.['tagIds']).toEqual(['work', 'claim'])
    expect(listOps(setup.db, 'pending').map((op) => [op.table, op.op])).toEqual([
      ['tags', 'delete'],
    ])
    expect(tags.items().map((item) => item.tag.id)).toEqual(['Alpha', 'claim'])
  })
})
