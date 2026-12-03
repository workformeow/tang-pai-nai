import { fromSql } from '@/core/offline'
import type { LocalDatabase, SyncRow } from '@/core/offline'
import { WALLET_LIMITS, WALLET_TABLE } from './wallet.type'
import type { Wallet } from './wallet.type'

/** The categories table, read by name: `core/category` builds on this folder, not the reverse. */
const CATEGORIES = 'categories'

/**
 * Category rule 13: a wallet doesn't use a category when its own id is listed, or its parent's
 * (a parent's id covers its children, also ones added later).
 * e.g. `isUnusedIn(['food'], { id: 'drinks', parentId: 'food' })` → `true`,
 * `isUnusedIn(['food'], { id: 'rent', parentId: null })` → `false`
 */
export const isUnusedIn = (
  unused: readonly string[],
  category: { id: string; parentId: string | null }
): boolean =>
  unused.includes(category.id) || (category.parentId !== null && unused.includes(category.parentId))

/** A stored wallet row as a `Wallet` (the JSON column may hold anything a bad write left). */
export const toWallet = (row: SyncRow): Wallet => {
  const unused = row['unusedCategoryIds']
  return {
    ...(row as unknown as Wallet),
    // A shared row from before the credit-card feature has no flag.
    isCreditCard: row['isCreditCard'] === true,
    unusedCategoryIds: Array.isArray(unused)
      ? unused.filter((id): id is string => typeof id === 'string')
      : [],
  }
}

/** One wallet row of the local database, tombstones included. */
export const findWallet = (db: LocalDatabase, id: string): Wallet | null => {
  const row = db.selectObjects(`SELECT * FROM ${WALLET_TABLE} WHERE id = ?`, [id]).at(0)
  return row ? toWallet(fromSql(WALLET_TABLE, row)) : null
}

/**
 * Category rule 13 before a wallet is written: no duplicates, no ids this device knows are
 * tombstones (unknown and hidden ones stay), at most 200 (hidden ones go first if ever over).
 */
export const cleanUnused = (db: LocalDatabase, ids: readonly string[]): string[] => {
  const unique = [...new Set(ids)]
  if (unique.length === 0) {
    return []
  }
  const marks = unique.map(() => '?').join(', ')
  const known = new Map(
    db
      .selectObjects(
        `SELECT id, deleted_at, is_hidden FROM ${CATEGORIES} WHERE id IN (${marks})`,
        unique
      )
      .map((row) => [
        String(row['id']),
        { deleted: row['deleted_at'] !== null, hidden: row['is_hidden'] === 1 },
      ])
  )
  const kept = unique.filter((id) => known.get(id)?.deleted !== true)
  if (kept.length <= WALLET_LIMITS.UNUSED_CATEGORIES_MAX) {
    return kept
  }
  const shown = kept.filter((id) => known.get(id)?.hidden !== true)
  return shown.slice(0, WALLET_LIMITS.UNUSED_CATEGORIES_MAX)
}
