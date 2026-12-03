import { computed, effect, inject, Service, signal, untracked } from '@angular/core'
import { BookService } from '@/core/book'
import {
  deleteOp,
  fromSql,
  moveOpLast,
  OfflineService,
  queueWrite,
  SyncService,
  uuidv7,
} from '@/core/offline'
import type { LocalDatabase } from '@/core/offline'
import {
  cleanUnused,
  DEBT_TABLE,
  RECURRING_TABLE,
  toWallet,
  tombstoneRules,
  TRANSACTION_TABLE,
  WALLET_TABLE,
} from '@/core/wallet'
import {
  dropMergedUnused,
  followMerges,
  hasMergeLeftovers,
  mergeSteps,
  moveTransactions,
} from './category-merge'
import { CATEGORY_LIMITS, CATEGORY_TABLE } from './category.type'
import type {
  Category,
  CategoryMergeMode,
  CategoryMergePlan,
  CategoryNode,
  CategorySheetState,
  CategoryType,
  CategoryValues,
} from './category.type'

const ORDER = 'ORDER BY sort_order, created_at, id'

/**
 * The current book's categories on this device (docs/features/category.md). Reads come from
 * the local database; every write goes through the outbox like any own data.
 */
@Service()
export class CategoryService {
  private offlineService = inject(OfflineService)
  private syncService = inject(SyncService)
  private bookService = inject(BookService)

  canWrite = this.bookService.canWrite
  serverDown = this.bookService.serverDown

  // ── The category sheet ─────────────────────────────────────────────────────

  /** The open category sheet (sheets/category-sheet), if any. */
  sheet = signal<CategorySheetState | null>(null)

  /** The last category the sheet created, so the list can show its type's tab. */
  created = signal<{ id: string; type: CategoryType } | null>(null)

  open(state: CategorySheetState): void {
    this.sheet.set(state)
  }

  /**
   * "สร้างหมวด…จากหมวดนี้": the new-category form of the other type, filled from the category
   * (the sheet copies its name, icon and colour). Nothing is saved until the form is.
   */
  openCopy(id: string): void {
    const source = this.byId(id)
    if (!source) {
      return
    }
    const type = source.type === 'income' ? 'expense' : 'income'
    this.open({ mode: 'create', type, parentId: this.copyParent(source, type), copyOf: id })
  }

  /** "Fix" from the sync sheet: the refused values of a rejected category op. */
  openFix(opId: string): void {
    const op = this.syncService.rejectedOp(opId)
    if (!op || op.table !== CATEGORY_TABLE) {
      return
    }
    const row = op.row
    const text = (key: string) => (typeof row[key] === 'string' ? row[key] : '')
    const bookId = text('bookId')
    const parentId = text('parentId')
    // A refused category of a book that is gone is saved into the current one, and a parent
    // that is gone or hidden here is dropped (rules 1, 3).
    const live = this.bookService.byId(bookId)
    const parent = parentId ? this.byId(parentId) : null
    this.open({
      mode: 'fix',
      opId,
      id: op.rowId,
      bookId: live ? bookId : (this.bookService.current()?.id ?? bookId),
      values: {
        name: text('name'),
        icon: text('icon'),
        color: text('color'),
        type: row['type'] === 'income' ? 'income' : 'expense',
        parentId: live && parent && !parent.isHidden ? parentId : null,
      },
    })
  }

  // ── The current book's categories (rules 10–11) ────────────────────────────

  /** The current book's live categories in order (rule 10), hidden ones included. */
  categories = computed(() => {
    const bookId = this.bookService.current()?.id
    return bookId ? this.ofBook(bookId) : []
  })

  /** Rule 11 counts every live category, hidden ones too. */
  atLimit = computed(() => this.categories().length >= CATEGORY_LIMITS.PER_BOOK)

  /** Categories with an op still waiting to sync ("รอ sync"). */
  pendingIds = computed(
    () =>
      new Set(
        this.read(
          (db) =>
            db
              .selectObjects(`SELECT row_id FROM outbox WHERE tbl = ? AND status = 'pending'`, [
                CATEGORY_TABLE,
              ])
              .map((row) => String(row['row_id'])),
          []
        )
      )
  )

  constructor() {
    // Rule 6: a parent deleted on a device that didn't know all its children leaves live ones
    // behind; whichever device sees that tombstones the ones it holds (or, for a merged parent,
    // merges them into its target, rule 15).
    effect(() => {
      this.offlineService.changes()
      if (!this.canWrite()) {
        return
      }
      untracked(() => {
        const db = this.offlineService.db()
        if (hasMergeLeftovers(db) || this.orphans(db).length > 0) {
          const now = Date.now()
          this.offlineService.write((tx) => {
            // Rule 15 first: children of a merged parent follow it instead of going.
            followMerges(tx, now)
            for (const row of this.orphans(tx)) {
              queueWrite(tx, CATEGORY_TABLE, 'delete', { ...row, updatedAt: now, deletedAt: now })
            }
          })
        }
      })
    })
  }

  /**
   * The shown tree of one type (pickers): parents with their children, in order, without hidden
   * ones or children of a hidden parent (rule 7).
   */
  tree(type: CategoryType): CategoryNode[] {
    return this.toTree(this.categories(), type, false)
  }

  /** Every category of one type, hidden ones too (Account › หมวดหมู่ marks them). */
  fullTree(type: CategoryType): CategoryNode[] {
    return this.toTree(this.categories(), type, true)
  }

  /** `tree()` of any book on this device (a wallet being fixed may be another book's). */
  treeOf(bookId: string, type: CategoryType): CategoryNode[] {
    const categories =
      bookId === this.bookService.current()?.id ? this.categories() : this.ofBook(bookId)
    return this.toTree(categories, type, false)
  }

  /** How many live categories of each type, hidden ones too (the tab labels). */
  count(type: CategoryType): number {
    return this.categories().filter((category) => category.type === type).length
  }

  /** Shown top-level categories of `type`: the parents a category can go under (rule 3). */
  parents(type: CategoryType, exceptId: string | null = null): Category[] {
    return this.categories().filter(
      (category) =>
        category.type === type &&
        category.parentId === null &&
        !category.isHidden &&
        category.id !== exceptId
    )
  }

  /** Rule 7: hidden on its own, or with its hidden parent ('parent'); null when shown. */
  hiddenBy(category: Category): 'self' | 'parent' | null {
    if (category.isHidden) {
      return 'self'
    }
    const parent = category.parentId ? this.byId(category.parentId) : null
    return parent?.isHidden === true ? 'parent' : null
  }

  /**
   * Where a copy of a sub-category goes in `type`: the open top-level category named like the
   * source's parent (case ignored, as rule 2), else the top level. A top-level source stays one.
   */
  copyParent(source: Category, type: CategoryType): string | null {
    const parentName = source.parentId ? this.byId(source.parentId)?.name.toLowerCase() : null
    if (!parentName) {
      return null
    }
    return this.parents(type).find((parent) => parent.name.toLowerCase() === parentName)?.id ?? null
  }

  /** Live children of a category, hidden ones included. */
  childrenOf(id: string): Category[] {
    return this.categories().filter((category) => category.parentId === id)
  }

  // ── One category ───────────────────────────────────────────────────────────

  byId(id: string): Category | null {
    this.offlineService.changes()
    if (!this.offlineService.isOpen()) {
      return null
    }
    const category = this.find(this.offlineService.db(), id)
    return category?.deletedAt === null ? category : null
  }

  /** Rule 2 as far as this device knows: the sibling holding the name, hidden or not, or null. */
  nameHolder(
    name: string,
    type: CategoryType,
    parentId: string | null,
    exceptId: string | null,
    bookId = this.currentBookId()
  ): Category | null {
    const wanted = name.trim().toLowerCase()
    return (
      this.ofBook(bookId).find(
        (category) =>
          category.id !== exceptId &&
          category.type === type &&
          category.parentId === parentId &&
          category.name.toLowerCase() === wanted
      ) ?? null
    )
  }

  /**
   * Rules 4 and 6: whether the category has live transactions, or a live debt's instalments go
   * to it (debt rule 9): type fixed, hide or merge only.
   */
  hasTransactions(id: string | null): boolean {
    if (id === null) {
      return false
    }
    return this.read(
      (db) =>
        db.selectValue(
          `SELECT EXISTS (SELECT 1 FROM ${TRANSACTION_TABLE} WHERE category_id = ? AND deleted_at IS NULL)
             OR EXISTS (SELECT 1 FROM ${DEBT_TABLE} WHERE category_id = ? AND deleted_at IS NULL)`,
          [id, id]
        ) === 1,
      false
    )
  }

  /** Rule 6's line and rule 15's confirm: how many live transactions a category holds. */
  transactionCount(id: string | null): number {
    if (id === null) {
      return 0
    }
    return this.read(
      (db) =>
        Number(
          db.selectValue(
            `SELECT count(*) FROM ${TRANSACTION_TABLE} WHERE category_id = ? AND deleted_at IS NULL`,
            [id]
          )
        ),
      0
    )
  }

  /** Live recurring rules on the category: they fix its type (recurring rules 14–15). */
  ruleCount(id: string | null): number {
    if (id === null) {
      return 0
    }
    return this.read(
      (db) =>
        Number(
          db.selectValue(
            `SELECT count(*) FROM ${RECURRING_TABLE} WHERE category_id = ? AND deleted_at IS NULL`,
            [id]
          )
        ),
      0
    )
  }

  /** The book's open wallets that don't use the category: list its own id (rule 13). */
  unusedIn(categoryId: string, bookId: string): string[] {
    return this.read(
      (db) =>
        this.openWallets(db, bookId)
          .filter((wallet) => wallet.unusedCategoryIds.includes(categoryId))
          .map((wallet) => wallet.id),
      []
    )
  }

  // ── Writing (rules 6–7, 10, 13) ────────────────────────────────────────────

  /**
   * Creates (`id` null) or updates a category in `bookId` (the current book by default); a
   * fix also drops the rejected op. A category that changes siblings goes last among the new ones.
   * `unusedIn` (the form's "ใช้ในกระเป๋า", rule 13): the book's open wallets that list this
   * category's own id; the ones that change are written in the same write. Null leaves them.
   */
  save(
    id: string | null,
    values: CategoryValues,
    fixOpId: string | null = null,
    bookId = this.currentBookId(),
    unusedIn: readonly string[] | null = null
  ): string {
    const now = Date.now()
    const rowId = id ?? uuidv7(now)
    this.offlineService.write((db) => {
      const current = this.find(db, rowId)
      const live = current?.deletedAt === null ? current : null
      const owner = live?.bookId ?? bookId
      const sameSiblings =
        live !== null && live.type === values.type && live.parentId === values.parentId
      queueWrite(db, CATEGORY_TABLE, 'upsert', {
        ...current,
        id: rowId,
        // Rule 1: a category never moves to another book.
        bookId: owner,
        type: values.type,
        parentId: values.parentId,
        name: values.name.trim(),
        icon: values.icon,
        color: values.color,
        isHidden: live?.isHidden ?? false,
        sortOrder: sameSiblings
          ? live.sortOrder
          : this.nextSortOrder(db, owner, values.type, values.parentId),
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
        deletedAt: null,
      })
      // Pushed after its parent, which may have been made after it (rule 3).
      if (values.parentId !== null) {
        moveOpLast(db, CATEGORY_TABLE, rowId)
      }
      if (unusedIn) {
        this.writeUnusedIn(db, owner, rowId, unusedIn, now)
      }
      if (fixOpId) {
        deleteOp(db, fixOpId)
      }
    })
    return rowId
  }

  /**
   * Rule 7: hide the category in every wallet, or show it again. Only its own row changes: its
   * children follow it while it is hidden, and each wallet's own choices (rule 13) stay as they
   * were. A hidden category keeps its name and place (rules 2, 11), so nothing can refuse it.
   */
  setHidden(id: string, hidden: boolean): void {
    const category = this.byId(id)
    if (!category || category.isHidden === hidden) {
      return
    }
    const now = Date.now()
    this.offlineService.write((db) => {
      queueWrite(db, CATEGORY_TABLE, 'upsert', { ...category, isHidden: hidden, updatedAt: now })
    })
  }

  /** Rule 6: a tombstone, after the sheet's confirm view; only without live children or transactions. */
  remove(id: string): void {
    if (this.childrenOf(id).length > 0 || this.hasTransactions(id)) {
      return
    }
    const now = Date.now()
    this.offlineService.write((db) => {
      const current = this.find(db, id)
      if (current) {
        queueWrite(db, CATEGORY_TABLE, 'delete', { ...current, updatedAt: now, deletedAt: now })
        // Recurring rule 14: its rules go with it, in the same write.
        tombstoneRules(db, 'category_id = ?', [id], now)
      }
    })
  }

  /** Rule 10: moves a category to `to` among its siblings, hidden ones too; rewrites `sortOrder`. */
  moveTo(id: string, to: number): void {
    const category = this.byId(id)
    if (!category) {
      return
    }
    const ordered = this.categories().filter(
      (other) => other.type === category.type && other.parentId === category.parentId
    )
    const from = ordered.findIndex((other) => other.id === id)
    if (from < 0 || to < 0 || to >= ordered.length || from === to) {
      return
    }
    const [moved] = ordered.splice(from, 1)
    ordered.splice(to, 0, moved)
    const now = Date.now()
    this.offlineService.write((db) => {
      ordered.forEach((other, index) => {
        if (other.sortOrder !== index) {
          queueWrite(db, CATEGORY_TABLE, 'upsert', { ...other, sortOrder: index, updatedAt: now })
        }
      })
    })
  }

  // ── Merging (rule 15; the steps are in category-merge.ts) ──────────────────

  /**
   * Rule 15: the categories `id` may merge into, as a tree: every shown category of its book
   * and type, except itself and its own children. A sub-category's own parent comes first.
   */
  mergeTargets(id: string): CategoryNode[] {
    const source = this.byId(id)
    if (!source) {
      return []
    }
    const nodes = this.toTree(this.ofBook(source.bookId), source.type, false)
      .filter((node) => node.category.id !== source.id)
      .map((node) => ({
        ...node,
        children: node.children.filter((child) => child.id !== source.id),
      }))
    const own = nodes.findIndex((node) => node.category.id === source.parentId)
    return own > 0 ? [nodes[own], ...nodes.filter((_, index) => index !== own)] : nodes
  }

  /** Rule 15: what merging `sourceId` into `targetId` would do; null when it can't. */
  mergePlan(sourceId: string, targetId: string, mode: CategoryMergeMode): CategoryMergePlan | null {
    return this.read((db) => {
      const steps = mergeSteps(db, sourceId, targetId, mode)
      if (!steps) {
        return null
      }
      const count = (id: string) =>
        Number(
          db.selectValue(
            `SELECT count(*) FROM ${TRANSACTION_TABLE} WHERE category_id = ? AND deleted_at IS NULL`,
            [id]
          )
        )
      const mergedIntoTarget = steps.merges.filter((merge) => merge.into === targetId)
      return {
        transactions: [sourceId, ...mergedIntoTarget.map((merge) => merge.child.id)]
          .map(count)
          .reduce((sum, value) => sum + value, 0),
        moved: steps.moves.length + (mode === 'move' ? steps.merges.length : 0),
        clashes: mode === 'move' ? steps.merges.length : 0,
        merged: mode === 'all' ? steps.merges.length : 0,
        parentId: steps.parentId,
      }
    }, null)
  }

  /**
   * Rule 15: merges `sourceId` into `targetId` in one local write, with no undo (the sheet asks
   * first). Children move under the target (or its parent) or merge in; transactions move (a
   * row with a pending op gets its op rewritten, the others change here only: the server makes
   * the same move when the tombstone lands); merged ids leave the wallets' lists; the merged
   * categories become tombstones with `mergedIntoId`, pushed last. Whether it merged.
   */
  merge(sourceId: string, targetId: string, mode: CategoryMergeMode): boolean {
    if (!this.canWrite()) {
      return false
    }
    const now = Date.now()
    let merged = false
    this.offlineService.write((db) => {
      const steps = mergeSteps(db, sourceId, targetId, mode)
      if (!steps) {
        return
      }
      let sortOrder = this.nextSortOrder(db, steps.source.bookId, steps.source.type, steps.parentId)
      for (const child of steps.moves) {
        queueWrite(db, CATEGORY_TABLE, 'upsert', {
          ...child,
          parentId: steps.parentId,
          sortOrder: sortOrder++,
          updatedAt: now,
        })
        moveOpLast(db, CATEGORY_TABLE, child.id)
      }
      const gone = [...steps.merges.map((merge) => merge.child.id), sourceId]
      dropMergedUnused(db, steps.source.bookId, gone, now)
      for (const { child, into } of [...steps.merges, { child: steps.source, into: targetId }]) {
        moveTransactions(db, child.id, into, now)
        queueWrite(db, CATEGORY_TABLE, 'upsert', {
          ...child,
          mergedIntoId: into,
          updatedAt: now,
          deletedAt: now,
        })
        moveOpLast(db, CATEGORY_TABLE, child.id)
      }
      merged = true
    })
    return merged
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /**
   * `categories` of one type as parents with their children; without hidden ones (and the
   * children of a hidden parent) unless `withHidden`.
   */
  private toTree(categories: Category[], type: CategoryType, withHidden: boolean): CategoryNode[] {
    const all = categories.filter(
      (category) => category.type === type && (withHidden || !category.isHidden)
    )
    return all
      .filter((category) => category.parentId === null)
      .map((category) => ({
        category,
        children: all.filter((child) => child.parentId === category.id),
      }))
  }

  /** Rule 13: the wallets that list `categoryId` become exactly `unusedIn`, in this write. */
  private writeUnusedIn(
    db: LocalDatabase,
    bookId: string,
    categoryId: string,
    unusedIn: readonly string[],
    now: number
  ): void {
    for (const wallet of this.openWallets(db, bookId)) {
      const listed = wallet.unusedCategoryIds.includes(categoryId)
      const wanted = unusedIn.includes(wallet.id)
      if (listed === wanted) {
        continue
      }
      const ids = wanted
        ? [...wallet.unusedCategoryIds, categoryId]
        : wallet.unusedCategoryIds.filter((other) => other !== categoryId)
      queueWrite(db, WALLET_TABLE, 'upsert', {
        ...wallet,
        unusedCategoryIds: cleanUnused(db, ids),
        updatedAt: now,
      })
    }
  }

  /** A book's open wallets, read inside a write. */
  private openWallets(db: LocalDatabase, bookId: string) {
    return db
      .selectObjects(
        `SELECT * FROM ${WALLET_TABLE}
         WHERE book_id = ? AND deleted_at IS NULL AND is_archived = 0`,
        [bookId]
      )
      .map((row) => toWallet(fromSql(WALLET_TABLE, row)))
  }

  private currentBookId(): string {
    const bookId = this.bookService.current()?.id
    if (!bookId) {
      // The shell shows the create step before any category screen (book rule 5).
      throw new Error('No current book')
    }
    return bookId
  }

  /** A book's live categories in order. */
  private ofBook(bookId: string): Category[] {
    return this.read(
      (db) =>
        db
          .selectObjects(
            `SELECT * FROM ${CATEGORY_TABLE} WHERE book_id = ? AND deleted_at IS NULL ${ORDER}`,
            [bookId]
          )
          .map((row) => fromSql(CATEGORY_TABLE, row) as unknown as Category),
      []
    )
  }

  /** A new category goes last among its siblings (rule 10). */
  private nextSortOrder(
    db: LocalDatabase,
    bookId: string,
    type: CategoryType,
    parentId: string | null
  ): number {
    const max = db.selectValue(
      `SELECT max(sort_order) FROM ${CATEGORY_TABLE}
       WHERE book_id = ? AND type = ? AND parent_id IS ? AND deleted_at IS NULL`,
      [bookId, type, parentId]
    )
    return typeof max === 'number' ? max + 1 : 0
  }

  /** Live children whose parent is a tombstone here (rule 6). */
  private orphans(db: LocalDatabase): Category[] {
    return db
      .selectObjects(
        `SELECT c.* FROM ${CATEGORY_TABLE} c JOIN ${CATEGORY_TABLE} p ON p.id = c.parent_id
         WHERE c.deleted_at IS NULL AND p.deleted_at IS NOT NULL`
      )
      .map((row) => fromSql(CATEGORY_TABLE, row) as unknown as Category)
  }

  private find(db: LocalDatabase, id: string): Category | null {
    const row = db.selectObjects(`SELECT * FROM ${CATEGORY_TABLE} WHERE id = ?`, [id]).at(0)
    return row ? (fromSql(CATEGORY_TABLE, row) as unknown as Category) : null
  }

  private read<T>(work: (db: LocalDatabase) => T, fallback: T): T {
    this.offlineService.changes()
    return this.offlineService.isOpen() ? work(this.offlineService.db()) : fallback
  }
}
