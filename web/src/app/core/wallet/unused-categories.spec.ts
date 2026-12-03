import { putRow } from '@/core/offline'
import type { LocalDatabase } from '@/core/offline'
import { openTestDatabase } from '@/core/offline/testing-db'
import { cleanUnused, findWallet, isUnusedIn } from './unused-categories'

describe('unused categories (category rule 13)', () => {
  let db: LocalDatabase
  const category = (id: string, extra: object = {}) =>
    putRow(db, 'categories', {
      id,
      bookId: 'p1',
      type: 'expense',
      parentId: null,
      name: id,
      icon: 'lucideShapes',
      color: '#475569',
      isHidden: false,
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      changeSeq: 1,
      updatedBy: 'u1',
      ...extra,
    })
  beforeEach(async () => {
    db = await openTestDatabase()
  })
  afterEach(() => db.close())

  it('takes a category as unused when listed itself or through its parent', () => {
    expect(isUnusedIn(['a'], { id: 'a', parentId: null })).toBe(true)
    expect(isUnusedIn(['a'], { id: 'a1', parentId: 'a' })).toBe(true)
    expect(isUnusedIn(['a1'], { id: 'a', parentId: null })).toBe(false)
    expect(isUnusedIn([], { id: 'b', parentId: 'a' })).toBe(false)
  })

  it('drops duplicates and known tombstones, keeps hidden and unknown ids', () => {
    category('live')
    category('hidden', { isHidden: true })
    category('gone', { deletedAt: 5 })
    expect(cleanUnused(db, ['live', 'gone', 'hidden', 'unknown', 'live'])).toEqual([
      'live',
      'hidden',
      'unknown',
    ])
    expect(cleanUnused(db, [])).toEqual([])
  })

  it('keeps at most 200, dropping hidden ones first', () => {
    category('hidden', { isHidden: true })
    const ids = ['hidden', ...Array.from({ length: 205 }, (_, i) => `c${i}`)]
    const kept = cleanUnused(db, ids)
    expect(kept).toHaveLength(200)
    expect(kept).not.toContain('hidden')
    expect(kept[0]).toBe('c0')
  })

  it('reads a wallet with its list, [] when the column holds no array', () => {
    putRow(db, 'wallets', {
      id: 'w1',
      bookId: 'p1',
      name: 'Cash',
      currencyCode: 'THB',
      initialBalance: 0,
      icon: 'lucideWallet',
      color: '#16a34a',
      excludeFromTotal: false,
      isArchived: false,
      sortOrder: 0,
      unusedCategoryIds: ['a', 'b'],
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      changeSeq: 1,
      updatedBy: 'u1',
    })
    expect(findWallet(db, 'w1')?.unusedCategoryIds).toEqual(['a', 'b'])
    db.exec(`UPDATE wallets SET unused_category_ids = '{"x":1}'`)
    expect(findWallet(db, 'w1')?.unusedCategoryIds).toEqual([])
    expect(findWallet(db, 'nope')).toBeNull()
  })
})
