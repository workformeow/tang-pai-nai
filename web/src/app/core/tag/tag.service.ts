import { computed, inject, Service, signal } from '@angular/core'
import type { ValidatorFn } from '@angular/forms'
import { BookService } from '@/core/book'
import { deleteOp, fromSql, OfflineService, queueWrite, SyncService, uuidv7 } from '@/core/offline'
import type { LocalDatabase } from '@/core/offline'
import { TAG_TABLE, TRANSACTION_TABLE } from '@/core/transaction'
import { TAG_LIMITS } from './tag.type'
import type { Tag, TagItem, TagSheetState, TagValues } from './tag.type'

/**
 * The current book's tags (docs/features/tag.md): labels of the user's own that transactions and
 * recurring rules carry in `tagIds`. Every write goes through the outbox. The transaction sheet
 * (its picker creates one) and the manage page use it.
 */
@Service()
export class TagService {
  private offlineService = inject(OfflineService)
  private syncService = inject(SyncService)
  private bookService = inject(BookService)

  canWrite = this.bookService.canWrite

  /** The manage page's tag sheet. */
  sheet = signal<TagSheetState | null>(null)

  /** The current book's live tags by name, each with its live rows (tag → Web screens). */
  items = computed<TagItem[]>(() => {
    const bookId = this.bookService.current()?.id
    if (!bookId) {
      return []
    }
    return this.read((db) => {
      const counts = new Map(
        db
          .selectObjects(
            `SELECT j.value AS id, count(*) AS n
               FROM ${TRANSACTION_TABLE} t, json_each(t.tag_ids) j
              WHERE t.book_id = ? AND t.deleted_at IS NULL
              GROUP BY j.value`,
            [bookId]
          )
          .map((row) => [String(row['id']), Number(row['n'])])
      )
      return db
        .selectObjects(
          `SELECT * FROM ${TAG_TABLE} WHERE book_id = ? AND deleted_at IS NULL
            ORDER BY name COLLATE NOCASE, id`,
          [bookId]
        )
        .map((row) => {
          const tag = toTag(fromSql(TAG_TABLE, row))
          return { tag, count: counts.get(tag.id) ?? 0 }
        })
    }, [])
  })
  /** Tag rule 2: at most 50 per book. */
  atLimit = computed(() => this.items().length >= TAG_LIMITS.PER_BOOK)

  /** A live tag of the current book. */
  byId(id: string): Tag | null {
    return this.items().find((item) => item.tag.id === id)?.tag ?? null
  }

  /** Tag rule 2: another live tag of the current book has `name` (case ignored). */
  nameTaken(name: string, exceptId: string | null = null): boolean {
    const wanted = name.trim().toLocaleLowerCase()
    return this.items().some(
      (item) => item.tag.id !== exceptId && item.tag.name.toLocaleLowerCase() === wanted
    )
  }

  /** Creates (`id` null) or updates a tag of the current book; a fix drops its op. */
  save(id: string | null, values: TagValues, fixOpId: string | null = null): string {
    const now = Date.now()
    const rowId = id ?? uuidv7(now)
    const refused = fixOpId ? this.refused(fixOpId) : null
    this.offlineService.write((db) => {
      const current = find(db, rowId)
      queueWrite(db, TAG_TABLE, 'upsert', {
        ...refused,
        ...current,
        id: rowId,
        bookId:
          current?.bookId ??
          (typeof refused?.['bookId'] === 'string' ? refused['bookId'] : null) ??
          this.bookService.current()?.id ??
          '',
        name: values.name.trim(),
        color: values.color,
        createdAt:
          current?.createdAt ??
          (typeof refused?.['createdAt'] === 'number' ? refused['createdAt'] : now),
        updatedAt: now,
        deletedAt: null,
      })
      if (fixOpId) {
        deleteOp(db, fixOpId)
      }
    })
    return rowId
  }

  /**
   * Tag rule 7: only the tombstone. Rows keep the id, which no screen reads once the tag is gone
   * (the server drops it when such a row is pushed again), as an event's delete (event rule 7).
   */
  remove(id: string): void {
    const now = Date.now()
    this.offlineService.write((db) => {
      const current = find(db, id)
      if (current) {
        queueWrite(db, TAG_TABLE, 'delete', { ...current, updatedAt: now, deletedAt: now })
      }
    })
  }

  open(state: TagSheetState): void {
    this.sheet.set(state)
  }

  /** "Fix" from the sync sheet (`?fix=` on the tags page). */
  openFix(opId: string): boolean {
    const op = this.syncService.rejectedOp(opId)
    if (op?.table !== TAG_TABLE) {
      return false
    }
    this.open({ mode: 'fix', opId, id: op.rowId })
    return true
  }

  /** The refused values of a rejected tag op. */
  refused(opId: string): Record<string, unknown> | null {
    const op = this.syncService.rejectedOp(opId)
    return op?.table === TAG_TABLE ? { ...op.row, id: op.rowId } : null
  }

  private read<T>(work: (db: LocalDatabase) => T, fallback: T): T {
    this.offlineService.changes()
    return this.offlineService.isOpen() ? work(this.offlineService.db()) : fallback
  }
}

const find = (db: LocalDatabase, id: string): Tag | null => {
  const row = db.selectObjects(`SELECT * FROM ${TAG_TABLE} WHERE id = ?`, [id]).at(0)
  return row ? toTag(fromSql(TAG_TABLE, row)) : null
}

export const toTag = (row: Record<string, unknown>): Tag => ({
  id: String(row['id']),
  bookId: String(row['bookId']),
  name: typeof row['name'] === 'string' ? row['name'] : '',
  color: typeof row['color'] === 'string' ? row['color'] : '',
  createdAt: Number(row['createdAt']),
  updatedAt: Number(row['updatedAt']),
  deletedAt: typeof row['deletedAt'] === 'number' ? row['deletedAt'] : null,
  changeSeq: typeof row['changeSeq'] === 'number' ? row['changeSeq'] : null,
})

/**
 * Tag rule 2's name check for a form: another live tag of the book has this name (case ignored).
 * `exceptId` is the tag being edited.
 */
export const tagNameFree =
  (tagService: TagService, exceptId: () => string | null): ValidatorFn =>
  (control) =>
    typeof control.value === 'string' &&
    control.value.trim() !== '' &&
    tagService.nameTaken(control.value, exceptId())
      ? { nameTaken: 'tags.nameTaken' }
      : null
