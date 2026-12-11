import type { LocalDatabase, SqlValue } from './local-database'

/**
 * The synced tables the device knows (offline-sync → Data model → Device). Rows travel camelCase
 * (the API's JSON) and are stored snake_case; `booleans` are stored as 0 / 1.
 */
export interface SyncTable {
  key: string
  columns: readonly string[]
  booleans?: readonly string[]
  /** Arrays, stored as JSON text (`[]` when absent) and parsed back on read. */
  json?: readonly string[]
  /** Pull-only master data: no outbox ops, no tombstones. */
  readOnly?: boolean
}

export const SYNC_TABLES: Readonly<Record<string, SyncTable>> = {
  currencies: {
    key: 'code',
    columns: ['code', 'minorUnit', 'isActive', 'sortOrder', 'createdAt', 'updatedAt', 'changeSeq'],
    booleans: ['isActive'],
    readOnly: true,
  },
  books: {
    key: 'id',
    columns: [
      'id',
      'name',
      'icon',
      'color',
      'sortOrder',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'changeSeq',
      'updatedBy',
    ],
  },
  wallets: {
    key: 'id',
    columns: [
      'id',
      'bookId',
      'name',
      'currencyCode',
      'initialBalance',
      'icon',
      'color',
      'excludeFromTotal',
      'isCreditCard',
      'isArchived',
      'sortOrder',
      'unusedCategoryIds',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'changeSeq',
      'updatedBy',
    ],
    booleans: ['excludeFromTotal', 'isCreditCard', 'isArchived'],
    json: ['unusedCategoryIds'],
  },
  categories: {
    key: 'id',
    columns: [
      'id',
      'bookId',
      'type',
      'parentId',
      'name',
      'icon',
      'color',
      'isHidden',
      'sortOrder',
      'mergedIntoId',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'changeSeq',
      'updatedBy',
    ],
    booleans: ['isHidden'],
  },
  transactions: {
    key: 'id',
    columns: [
      'id',
      'bookId',
      'walletId',
      'categoryId',
      'amount',
      'occurredOn',
      'note',
      'excludeFromReport',
      'recurringId',
      'debtId',
      'eventId',
      'tagIds',
      'addedBy',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'changeSeq',
      'updatedBy',
    ],
    booleans: ['excludeFromReport'],
    json: ['tagIds'],
  },
  transfers: {
    key: 'id',
    columns: [
      'id',
      'bookId',
      'fromWalletId',
      'toWalletId',
      'amount',
      'occurredOn',
      'note',
      'recurringId',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'changeSeq',
      'updatedBy',
    ],
  },
  recurring_rules: {
    key: 'id',
    columns: [
      'id',
      'bookId',
      'kind',
      'walletId',
      'categoryId',
      'toWalletId',
      'debtId',
      'amount',
      'note',
      'excludeFromReport',
      'tagIds',
      'startOn',
      'frequency',
      'interval',
      'endOn',
      'endCount',
      'confirm',
      'nextOn',
      'isPaused',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'changeSeq',
      'updatedBy',
    ],
    booleans: ['excludeFromReport', 'confirm', 'isPaused'],
    json: ['tagIds'],
  },
  debts: {
    key: 'id',
    columns: [
      'id',
      'bookId',
      'direction',
      'person',
      'note',
      'currencyCode',
      'countAs',
      'categoryId',
      'dueOn',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'changeSeq',
      'updatedBy',
    ],
  },
  debt_entries: {
    key: 'id',
    columns: [
      'id',
      'bookId',
      'debtId',
      'kind',
      'walletId',
      'amount',
      'occurredOn',
      'note',
      'recurringId',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'changeSeq',
      'updatedBy',
    ],
  },
  events: {
    key: 'id',
    columns: [
      'id',
      'bookId',
      'name',
      'icon',
      'color',
      'startOn',
      'endOn',
      'isClosed',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'changeSeq',
      'updatedBy',
    ],
    booleans: ['isClosed'],
  },
  tags: {
    key: 'id',
    columns: [
      'id',
      'bookId',
      'name',
      'color',
      'createdAt',
      'updatedAt',
      'deletedAt',
      'changeSeq',
      'updatedBy',
    ],
  },
}

export type SyncRow = Record<string, unknown>

const snake = (name: string): string => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)

const toSql = (table: SyncTable, column: string, value: unknown): SqlValue => {
  if (table.booleans?.includes(column)) {
    return value ? 1 : 0
  }
  if (table.json?.includes(column)) {
    // JSON columns hold arrays; a row from before the column existed has none.
    return JSON.stringify(value ?? [])
  }
  if (value === undefined || value === null) {
    return null
  }
  return typeof value === 'number' || typeof value === 'string' ? value : JSON.stringify(value)
}

/** Writes `row` (camelCase) into its table, replacing the row with the same key. */
export const putRow = (db: LocalDatabase, name: string, row: SyncRow): void => {
  const table = SYNC_TABLES[name]
  const columns = table.columns.map(snake).join(', ')
  const marks = table.columns.map(() => '?').join(', ')
  db.exec(
    `INSERT OR REPLACE INTO ${name} (${columns}) VALUES (${marks})`,
    table.columns.map((column) => toSql(table, column, row[column]))
  )
}

export const deleteRow = (db: LocalDatabase, name: string, id: string): void => {
  db.exec(`DELETE FROM ${name} WHERE ${snake(SYNC_TABLES[name].key)} = ?`, [id])
}

/** One row by key, camelCase, or null. */
export const getRow = (db: LocalDatabase, name: string, id: string): SyncRow | null => {
  const table = SYNC_TABLES[name]
  const [row] = db.selectObjects(`SELECT * FROM ${name} WHERE ${snake(table.key)} = ?`, [id]) as (
    Record<string, SqlValue> | undefined
  )[]
  return row ? fromSql(name, row) : null
}

/** JSON text back to its value; null for anything that isn't JSON. */
const parseJson = (value: SqlValue): unknown => {
  if (typeof value !== 'string') {
    return null
  }
  try {
    return JSON.parse(value) as unknown
  } catch {
    return null
  }
}

/** A stored row back to camelCase (booleans as booleans, JSON columns parsed). */
export const fromSql = (name: string, row: Record<string, SqlValue>): SyncRow => {
  const table = SYNC_TABLES[name]
  const out: SyncRow = {}
  for (const column of table.columns) {
    const value = row[snake(column)]
    if (table.booleans?.includes(column)) {
      out[column] = value === 1
    } else if (table.json?.includes(column)) {
      out[column] = parseJson(value)
    } else {
      out[column] = value
    }
  }
  return out
}

/** Clears every synced table (a full resync, rule 9). The outbox stays. */
export const clearSyncTables = (db: LocalDatabase): void => {
  for (const name of Object.keys(SYNC_TABLES)) {
    db.exec(`DELETE FROM ${name}`)
  }
}
