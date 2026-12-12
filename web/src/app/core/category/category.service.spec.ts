import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { TranslocoTestingModule } from '@jsverse/transloco'
import { AuthStore } from '@/core/auth'
import type { AuthUser } from '@/core/auth'
import th from '@/core/i18n/th.json'
import { NetworkStatusService } from '@/core/network'
import { findOp, listOps, OfflineService, putRow, queueWrite, SyncService } from '@/core/offline'
import type { LocalDatabase } from '@/core/offline'
import { openTestDatabase } from '@/core/offline/testing-db'
import { CategoryService } from './category.service'
import type { CategoryValues } from './category.type'

describe('CategoryService', () => {
  let db: LocalDatabase
  let service: CategoryService
  const changes = signal(0)

  const offline = {
    isOpen: signal(true),
    sharedActive: signal(false),
    leaveShared: () => undefined,
    isTrusted: signal(true),
    meta: signal(null),
    changes,
    db: () => db,
    write: <T>(work: (database: LocalDatabase) => T): T => {
      const result = db.transaction(work)
      changes.update((n) => n + 1)
      return result
    },
  }
  const sync = {
    canSync: signal(false),
    isSyncing: signal(false),
    lastSyncedAt: signal<number | null>(1),
    rejectedOp: (opId: string) => findOp(db, opId),
  }

  const book = (id: string, sortOrder: number) =>
    putRow(db, 'books', {
      id,
      name: id,
      icon: 'lucideHouse',
      color: '#15803d',
      sortOrder,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      changeSeq: 1,
      updatedBy: 'u1',
    })
  const category = (id: string, extra: object = {}) => ({
    id,
    bookId: 'p1',
    type: 'expense',
    parentId: null,
    name: id,
    icon: 'lucideShapes',
    color: '#475569',
    isHidden: false,
    sortOrder: 0,
    createdAt: 1000,
    updatedAt: 1000,
    deletedAt: null,
    changeSeq: 10,
    updatedBy: 'u1',
    ...extra,
  })
  /** A row as a pull would write it, outside the outbox. */
  const pulled = (value: ReturnType<typeof category>) => {
    putRow(db, 'categories', value)
    changes.update((n) => n + 1)
  }
  const names = (nodes: ReturnType<CategoryService['tree']>) =>
    nodes.map((node) => [node.category.name, node.children.map((child) => child.name)])
  const tree = (type: 'expense' | 'income' = 'expense') => names(service.tree(type))
  const fullTree = (type: 'expense' | 'income' = 'expense') => names(service.fullTree(type))
  const ops = () => listOps(db, 'pending')
  const values: CategoryValues = {
    name: ' Tea ',
    icon: 'tpnBubbleTea',
    color: '#a16207',
    type: 'expense',
    parentId: null,
  }

  beforeEach(async () => {
    db = await openTestDatabase()
    localStorage.clear()
    book('p1', 0)
    book('p2', 1)
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { th },
          translocoConfig: { availableLangs: ['th'], defaultLang: 'th' },
          preloadLangs: true,
        }),
      ],
      providers: [
        { provide: OfflineService, useValue: offline },
        { provide: SyncService, useValue: sync },
        {
          provide: NetworkStatusService,
          useValue: { isOnline: signal(true), serverReachable: signal(true) },
        },
      ],
    })
    TestBed.inject(AuthStore).user.set({ id: 'u1' } as AuthUser)
    service = TestBed.inject(CategoryService)
    changes.update((n) => n + 1)
  })

  afterEach(() => db.close())

  it("builds the current book's tree per type, in order, hidden ones in the full tree only (rule 10)", () => {
    pulled(category('Food', { sortOrder: 1 }))
    pulled(category('Home', { sortOrder: 0 }))
    pulled(category('Tea', { parentId: 'Food', sortOrder: 1 }))
    pulled(category('Coffee', { parentId: 'Food', sortOrder: 0 }))
    pulled(category('Old', { parentId: 'Food', sortOrder: 2, isHidden: true }))
    pulled(category('Shut', { isHidden: true, sortOrder: 2 }))
    pulled(category('Inside', { parentId: 'Shut' }))
    pulled(category('Salary', { type: 'income' }))
    pulled(category('Gone', { deletedAt: 5 }))
    pulled(category('Elsewhere', { bookId: 'p2' }))
    expect(tree()).toEqual([
      ['Home', []],
      ['Food', ['Coffee', 'Tea']],
    ])
    expect(tree('income')).toEqual([['Salary', []]])
    expect(fullTree()).toEqual([
      ['Home', []],
      ['Food', ['Coffee', 'Tea', 'Old']],
      ['Shut', ['Inside']],
    ])
    expect(service.count('expense')).toBe(7)
    expect(service.parents('expense', 'Home').map((c) => c.name)).toEqual(['Food'])
    const by = (id: string) => service.hiddenBy(service.byId(id)!)
    expect([by('Food'), by('Old'), by('Shut'), by('Inside')]).toEqual([
      null,
      'self',
      'self',
      'parent',
    ])
  })

  it('creates a category last among its siblings and queues it', () => {
    pulled(category('Food'))
    pulled(category('Coffee', { parentId: 'Food', sortOrder: 4 }))
    const id = service.save(null, { ...values, parentId: 'Food' })
    expect(service.byId(id)).toMatchObject({
      name: 'Tea',
      bookId: 'p1',
      parentId: 'Food',
      sortOrder: 5,
      isHidden: false,
    })
    expect(ops()).toMatchObject([{ table: 'categories', rowId: id, op: 'upsert', baseSeq: null }])
  })

  it("writes only the wallets whose list changes with the form's choice (rule 13)", () => {
    const wallet = (id: string, extra: object = {}) =>
      putRow(db, 'wallets', {
        id,
        bookId: 'p1',
        name: id,
        currencyCode: 'THB',
        initialBalance: 0,
        icon: 'lucideWallet',
        color: '#16a34a',
        excludeFromTotal: false,
        isArchived: false,
        sortOrder: 0,
        unusedCategoryIds: [],
        createdAt: 1,
        updatedAt: 1,
        deletedAt: null,
        changeSeq: 3,
        updatedBy: 'u1',
        ...extra,
      })
    wallet('cash')
    wallet('bank', { unusedCategoryIds: ['Food', 'x'] })
    wallet('card')
    wallet('old', { isArchived: true })
    wallet('other', { bookId: 'p2' })
    pulled(category('Food'))
    expect(service.unusedIn('Food', 'p1')).toEqual(['bank'])

    service.save('Food', { ...values, name: 'Food' }, null, undefined, ['cash'])
    const walletOps = ops().filter((op) => op.table === 'wallets')
    expect(walletOps.map((op) => op.rowId).sort()).toEqual(['bank', 'cash'])
    expect(service.unusedIn('Food', 'p1')).toEqual(['cash'])
    const stored = (id: string) =>
      db.selectValue(`SELECT unused_category_ids FROM wallets WHERE id = ?`, [id])
    expect(stored('bank')).toBe('["x"]')
    expect(stored('cash')).toBe('["Food"]')

    // A new category not used in two wallets; null leaves the wallets alone.
    const id = service.save(null, values, null, undefined, ['card', 'cash'])
    expect(service.unusedIn(id, 'p1').sort()).toEqual(['card', 'cash'])
    const all = () => db.selectObjects('SELECT id, unused_category_ids, updated_at FROM wallets')
    const before = all()
    service.save(id, values)
    expect(all()).toEqual(before)
  })

  it("builds any book's tree, the current one's from the signal", () => {
    pulled(category('Food'))
    pulled(category('Elsewhere', { bookId: 'p2' }))
    pulled(category('Child', { bookId: 'p2', parentId: 'Elsewhere' }))
    expect(service.treeOf('p1', 'expense').map((node) => node.category.id)).toEqual(['Food'])
    expect(
      service.treeOf('p2', 'expense').map((node) => [node.category.id, node.children.length])
    ).toEqual([['Elsewhere', 1]])
  })

  it('moves a category to the end of its new siblings, keeping its place otherwise', () => {
    pulled(category('Food'))
    pulled(category('Home', { sortOrder: 1 }))
    pulled(category('Coffee', { parentId: 'Food', sortOrder: 0 }))
    pulled(category('Tea', { parentId: 'Home', sortOrder: 3 }))
    service.save('Tea', { ...values, name: 'Tea', parentId: 'Home' })
    expect(service.byId('Tea')?.sortOrder).toBe(3)
    service.save('Tea', { ...values, name: 'Tea', parentId: 'Food' })
    expect(service.byId('Tea')?.sortOrder).toBe(1)
    expect(ops()[0]).toMatchObject({ rowId: 'Tea', baseSeq: 10 })
  })

  it('pushes a category after a parent that was made after it', () => {
    const tea = service.save(null, values)
    const drinks = service.save(null, { ...values, name: 'Drinks' })
    service.save(tea, { ...values, parentId: drinks })
    expect(ops().map((op) => op.rowId)).toEqual([drinks, tea])
  })

  it('finds the sibling holding a name, hidden ones too, in any case (rule 2)', () => {
    pulled(category('Food'))
    pulled(category('Other', { parentId: 'Food' }))
    pulled(category('Old', { isHidden: true }))
    const holder = (...args: Parameters<CategoryService['nameHolder']>) =>
      service.nameHolder(...args)?.id ?? null
    expect(holder(' food ', 'expense', null, null)).toBe('Food')
    expect(holder('Food', 'expense', null, 'Food')).toBeNull()
    expect(holder('Food', 'income', null, null)).toBeNull()
    expect(holder('Other', 'expense', null, null)).toBeNull()
    expect(holder('other', 'expense', 'Food', null)).toBe('Other')
    expect(holder('OLD', 'expense', null, null)).toBe('Old')
    expect(holder('Food', 'expense', null, null, 'p2')).toBeNull()
  })

  it("opens a copy in the other type, under the other type's parent of the same name (#26)", () => {
    pulled(category('Food'))
    pulled(category('Coffee', { parentId: 'Food' }))
    pulled(category('Tea'))
    pulled(category('FoodIn', { type: 'income', name: 'FOOD' }))
    pulled(category('OldIn', { type: 'income', name: 'Tea', isHidden: true }))
    service.openCopy('Coffee')
    expect(service.sheet()).toEqual({
      mode: 'create',
      type: 'income',
      parentId: 'FoodIn',
      copyOf: 'Coffee',
    })
    expect(service.copyParent(service.byId('Food')!, 'income')).toBeNull()
    expect(service.copyParent(service.byId('Coffee')!, 'expense')).toBe('Food')
    service.openCopy('FoodIn')
    expect(service.sheet()).toEqual({
      mode: 'create',
      type: 'expense',
      parentId: null,
      copyOf: 'FoodIn',
    })
  })

  it('hides a parent, its children through it, writing its own row only (rule 7)', () => {
    pulled(category('Home'))
    pulled(category('Rent', { parentId: 'Home' }))
    pulled(category('Water', { parentId: 'Home', isHidden: true }))
    service.setHidden('Home', true)
    expect(tree()).toEqual([])
    expect(fullTree()).toEqual([['Home', ['Rent', 'Water']]])
    expect(ops().map((op) => op.rowId)).toEqual(['Home'])
    service.setHidden('Home', true) // already hidden: nothing to write
    expect(ops()).toHaveLength(1)
    // Showing it brings back the children it hid, not the one hidden on its own.
    service.setHidden('Home', false)
    expect(tree()).toEqual([['Home', ['Rent']]])
    expect(service.byId('Water')?.isHidden).toBe(true)
  })

  it('counts hidden categories toward the 200 (rule 11)', () => {
    for (let i = 0; i < 199; i++) {
      pulled(category(`c${i}`))
    }
    expect(service.atLimit()).toBe(false)
    pulled(category('Late', { isHidden: true }))
    expect(service.atLimit()).toBe(true)
  })

  it('deletes a category without children as a tombstone, never one with children', () => {
    pulled(category('Food'))
    pulled(category('Coffee', { parentId: 'Food' }))
    service.remove('Food')
    expect(service.byId('Food')).not.toBeNull()
    service.remove('Coffee')
    expect(service.byId('Coffee')).toBeNull()
    expect(ops()).toMatchObject([{ rowId: 'Coffee', op: 'delete', baseSeq: 10 }])
  })

  /** A pulled transaction (rules 4, 6 and 12 read them). */
  const txRow = (id: string, extra: object = {}) => {
    putRow(db, 'transactions', {
      id,
      bookId: 'p1',
      walletId: 'w',
      categoryId: 'c',
      amount: 1000,
      occurredOn: '2026-11-02',
      note: '',
      excludeFromReport: false,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      changeSeq: 1,
      updatedBy: 'u1',
      ...extra,
    })
    changes.update((n) => n + 1)
  }

  it('refuses to delete a category with live transactions (rules 4, 6)', () => {
    pulled(category('Food'))
    pulled(category('Tea'))
    txRow('t1', { categoryId: 'Food' })
    txRow('t2', { categoryId: 'Tea', deletedAt: 5 })
    expect(service.hasTransactions('Food')).toBe(true)
    expect(service.hasTransactions('Tea')).toBe(false)
    service.remove('Food')
    expect(service.byId('Food')).not.toBeNull()
    service.remove('Tea')
    expect(service.byId('Tea')).toBeNull()
  })

  it('moves a category among its siblings, hidden ones too, rewriting sortOrder where it changed', () => {
    pulled(category('A', { sortOrder: 0 }))
    pulled(category('B', { sortOrder: 1 }))
    pulled(category('C', { sortOrder: 2 }))
    pulled(category('X', { sortOrder: 3, isHidden: true }))
    pulled(category('A1', { parentId: 'A', sortOrder: 0 }))
    service.moveTo('C', 0)
    expect(tree().map(([name]) => name)).toEqual(['C', 'A', 'B'])
    expect(ops().map((op) => op.rowId)).toEqual(['C', 'A', 'B']) // X keeps its place
    service.moveTo('X', 0)
    expect(fullTree().map(([name]) => name)).toEqual(['X', 'C', 'A', 'B'])
    service.moveTo('A1', 1) // its only sibling: nothing to do
    expect(ops()).toHaveLength(4)
  })

  it('tombstones the live children of a parent deleted on another device (rule 6)', () => {
    pulled(category('Food'))
    pulled(category('Coffee', { parentId: 'Food' }))
    TestBed.tick()
    expect(ops()).toHaveLength(0)
    pulled(category('Food', { deletedAt: 5, changeSeq: 11 }))
    TestBed.tick()
    expect(service.byId('Coffee')).toBeNull()
    expect(ops()).toMatchObject([{ rowId: 'Coffee', op: 'delete' }])
  })

  it("opens a fix with the refused values, dropping a parent that isn't open here", () => {
    pulled(category('Food'))
    pulled(category('Old', { isHidden: true }))
    offline.write((tx) =>
      queueWrite(tx, 'categories', 'upsert', { ...category('Tea'), parentId: 'Food' })
    )
    const [op] = ops()
    tx(() => db.exec(`UPDATE outbox SET status = 'rejected' WHERE op_id = ?`, [op.opId]))
    service.openFix(op.opId)
    expect(service.sheet()).toEqual({
      mode: 'fix',
      opId: op.opId,
      id: 'Tea',
      bookId: 'p1',
      values: {
        name: 'Tea',
        icon: 'lucideShapes',
        color: '#475569',
        type: 'expense',
        parentId: 'Food',
      },
    })
    tx(() =>
      db.exec(`UPDATE outbox SET row = json_set(row, '$.parentId', 'Old') WHERE op_id = ?`, [
        op.opId,
      ])
    )
    service.openFix(op.opId)
    expect(service.sheet()).toMatchObject({ values: { parentId: null } })
    service.save('Tea', { ...values, name: 'Tea 2' }, op.opId, 'p1')
    expect(findOp(db, op.opId)).toBeNull()
    expect(service.byId('Tea')?.name).toBe('Tea 2')
  })

  /** A change made outside the service, seen like a pull. */
  const tx = (work: () => void) => {
    work()
    changes.update((n) => n + 1)
  }

  describe('merge (rule 15)', () => {
    const walletRow = (id: string, unusedCategoryIds: string[]) =>
      putRow(db, 'wallets', {
        id,
        bookId: 'p1',
        name: id,
        currencyCode: 'THB',
        initialBalance: 0,
        icon: 'lucideWallet',
        color: '#16a34a',
        excludeFromTotal: false,
        isArchived: false,
        sortOrder: 0,
        unusedCategoryIds,
        createdAt: 1,
        updatedAt: 1,
        deletedAt: null,
        changeSeq: 3,
        updatedBy: 'u1',
      })
    const row = (table: string, id: string) =>
      db.selectObjects(`SELECT * FROM ${table} WHERE id = ?`, [id])[0]

    beforeEach(() => {
      pulled(category('Food', { sortOrder: 0 }))
      pulled(category('Rice', { parentId: 'Food', sortOrder: 0 }))
      pulled(category('Water', { parentId: 'Food', sortOrder: 1 }))
      pulled(category('Home', { sortOrder: 1 }))
      pulled(category('Rent', { parentId: 'Home', sortOrder: 0 }))
      pulled(category('Bills', { parentId: 'Home', sortOrder: 1 }))
      pulled(category('Old', { parentId: 'Home', sortOrder: 2, isHidden: true }))
      pulled(category('Shop', { sortOrder: 2 }))
      pulled(category('Bills2', { parentId: 'Shop', name: 'bills' }))
      pulled(category('Salary', { type: 'income' }))
      pulled(category('Shut', { isHidden: true, sortOrder: 3 }))
    })

    it('moves its recurring rules with it, and takes them when deleted (recurring rules 13–15)', () => {
      const rule = (id: string, categoryId: string) =>
        putRow(db, 'recurring_rules', {
          id,
          bookId: 'p1',
          kind: 'transaction',
          walletId: 'w',
          categoryId,
          toWalletId: null,
          amount: 1000,
          note: '',
          excludeFromReport: false,
          startOn: '2026-11-01',
          frequency: 'month',
          interval: 1,
          endOn: null,
          endCount: null,
          confirm: false,
          nextOn: '2026-12-01',
          isPaused: false,
          createdAt: 1,
          updatedAt: 1,
          deletedAt: null,
          changeSeq: 1,
          updatedBy: 'u1',
        })
      rule('r1', 'Water')
      rule('r2', 'Shut')
      tx(() => undefined)
      expect(service.ruleCount('Water')).toBe(1)
      expect(service.merge('Water', 'Rice', 'move')).toBe(true)
      expect(row('recurring_rules', 'r1')['category_id']).toBe('Rice')
      service.remove('Shut')
      expect(row('recurring_rules', 'r2')['deleted_at']).not.toBeNull()
    })

    it('offers every open category of the type but itself and its children, own parent first', () => {
      const names = (id: string) =>
        service
          .mergeTargets(id)
          .map((node) => [node.category.name, node.children.map((child) => child.name)])
      expect(names('Water')).toEqual([
        ['Food', ['Rice']],
        ['Home', ['Rent', 'Bills']],
        ['Shop', ['bills']],
      ])
      expect(names('Home')).toEqual([
        ['Food', ['Rice', 'Water']],
        ['Shop', ['bills']],
      ])
      expect(names('Rent')[0][0]).toBe('Home')
    })

    it("moves a sub-category's transactions here only and pushes its tombstone last", () => {
      txRow('t1', { categoryId: 'Water' })
      txRow('t2', { categoryId: 'Water', deletedAt: 5 })
      // t3 was added here and hasn't synced yet: its op is pending.
      tx(() =>
        db.transaction((tdb) =>
          queueWrite(tdb, 'transactions', 'upsert', {
            id: 't3',
            bookId: 'p1',
            walletId: 'w',
            categoryId: 'Water',
            amount: 1000,
            occurredOn: '2026-11-02',
            note: '',
            excludeFromReport: false,
            createdAt: 1,
            updatedAt: 1,
            deletedAt: null,
          })
        )
      )
      walletRow('cash', ['Water', 'Rice'])
      tx(() => undefined)
      expect(service.mergePlan('Water', 'Rice', 'move')).toMatchObject({ transactions: 2 })
      expect(service.merge('Water', 'Rice', 'move')).toBe(true)
      expect(row('transactions', 't1')['category_id']).toBe('Rice')
      expect(row('transactions', 't2')['category_id']).toBe('Water')
      expect(row('categories', 'Water')).toMatchObject({ merged_into_id: 'Rice' })
      expect(service.byId('Water')).toBeNull()
      // t1 had no op: the server makes the same move. t3's pending op now carries the move.
      expect(ops().map((op) => [op.table, op.rowId])).toEqual([
        ['wallets', 'cash'],
        ['transactions', 't3'],
        ['categories', 'Water'],
      ])
      expect(ops()[0].row['unusedCategoryIds']).toEqual(['Rice'])
      expect(ops()[1].row['categoryId']).toBe('Rice')
      expect(ops()[2]).toMatchObject({ op: 'upsert', row: { mergedIntoId: 'Rice' } })
      expect(ops()[2].row['deletedAt']).not.toBeNull()
    })

    it("moves a parent's children under the target, merging a clash into the same name", () => {
      txRow('t1', { categoryId: 'Bills' })
      txRow('t2', { categoryId: 'Home' })
      expect(service.mergePlan('Home', 'Shop', 'move')).toEqual({
        transactions: 1,
        moved: 3,
        clashes: 1,
        merged: 0,
        parentId: 'Shop',
      })
      service.merge('Home', 'Shop', 'move')
      expect(service.childrenOf('Shop').map((c) => c.name)).toEqual(['bills', 'Rent', 'Old'])
      expect(row('categories', 'Bills')).toMatchObject({ merged_into_id: 'Bills2' })
      expect(row('transactions', 't1')['category_id']).toBe('Bills2')
      expect(row('transactions', 't2')['category_id']).toBe('Shop')
      expect(ops().map((op) => op.rowId)).toEqual(['Rent', 'Old', 'Bills', 'Home'])
    })

    it('merges every child into the target in "all", and children go under a sub-target\'s parent', () => {
      txRow('t1', { categoryId: 'Rent' })
      expect(service.mergePlan('Home', 'Rice', 'all')).toMatchObject({
        transactions: 1,
        merged: 3,
        moved: 0,
      })
      expect(service.mergePlan('Home', 'Rice', 'move')).toMatchObject({ parentId: 'Food' })
      service.merge('Home', 'Rice', 'all')
      expect(row('transactions', 't1')['category_id']).toBe('Rice')
      expect(service.childrenOf('Food').map((c) => c.name)).toEqual(['Rice', 'Water'])
      expect(ops().map((op) => op.rowId)).toEqual(['Rent', 'Bills', 'Old', 'Home'])
    })

    it('refuses a hidden, other-type, own, child or unknown target', () => {
      pulled(category('ShutChild', { parentId: 'Shut' }))
      for (const target of ['Shut', 'ShutChild', 'Old', 'Salary', 'Home', 'Rent', 'nope']) {
        expect(service.merge('Home', target, 'move')).toBe(false)
        expect(service.mergePlan('Home', target, 'move')).toBeNull()
      }
      expect(ops()).toHaveLength(0)
      expect(service.transactionCount('Home')).toBe(0)
      expect(service.mergeTargets('Rice').map((node) => node.category.id)).not.toContain('Shut')
    })

    it('merges a hidden category as a source', () => {
      txRow('t1', { categoryId: 'Shut' })
      expect(service.merge('Shut', 'Food', 'move')).toBe(true)
      expect(row('transactions', 't1')['category_id']).toBe('Food')
      expect(service.byId('Shut')).toBeNull()
    })

    it('makes rows of a merged tombstone pulled from another device follow it (rule 15)', () => {
      txRow('t1', { categoryId: 'Water' })
      pulled(
        category('Water', { parentId: 'Food', deletedAt: 5, changeSeq: 11, mergedIntoId: 'Rice' })
      )
      pulled(category('Home', { deletedAt: 5, changeSeq: 11, mergedIntoId: 'Food' }))
      TestBed.tick()
      expect(row('transactions', 't1')['category_id']).toBe('Rice')
      expect(row('categories', 'Rent')).toMatchObject({ merged_into_id: 'Food' })
      expect(service.byId('Rent')).toBeNull()
      // Moves the server makes too: no ops.
      expect(ops()).toHaveLength(0)
    })
  })
})
