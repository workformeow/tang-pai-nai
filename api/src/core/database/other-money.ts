import { sql } from 'drizzle-orm'
import type { Executor } from './client'

const idList = (ids: string[]) =>
  sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `
  )

/**
 * Per wallet, the signed sum of its live transfer sides and debt entries: money that a member's
 * view (sharing rule 9) and a book link fold into the opening balance instead of listing it.
 * `until` leaves out what came after that day.
 */
export const otherMoney = async (
  executor: Executor,
  walletIds: string[],
  until: string | null = null
): Promise<Map<string, number>> => {
  if (walletIds.length === 0) {
    return new Map()
  }
  const ids = idList(walletIds)
  const inTime = until === null ? sql`1` : sql`occurred_on <= ${until}`
  const rows = await executor.all<{ id: string; amount: number }>(sql`
    SELECT x.wallet AS id, sum(x.amount) AS amount FROM (
      SELECT from_wallet_id AS wallet, -amount AS amount FROM transfers
       WHERE from_wallet_id IN (${ids}) AND deleted_at IS NULL AND ${inTime}
      UNION ALL
      SELECT to_wallet_id, amount FROM transfers
       WHERE to_wallet_id IN (${ids}) AND deleted_at IS NULL AND ${inTime}
      UNION ALL
      SELECT e.wallet_id, CASE WHEN (e.kind = 'principal') = (d.direction = 'borrowed')
                               THEN e.amount ELSE -e.amount END
        FROM debt_entries e JOIN debts d ON d.id = e.debt_id
       WHERE e.wallet_id IN (${ids}) AND e.deleted_at IS NULL AND ${inTime}
    ) x GROUP BY x.wallet`)
  return new Map(rows.map((row) => [row.id, Number(row.amount)]))
}
