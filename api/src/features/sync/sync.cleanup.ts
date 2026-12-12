import '@/features/currency'
import '@/features/book'
import '@/features/category'
import '@/features/wallet'
import '@/features/transaction'
import '@/features/transfer'
import '@/features/recurring'
import '@/features/debt'
import '@/features/event'
import '@/features/tag'
import { client } from '@/core/database'
import { logger } from '@/core/logger'
import { syncService } from './index'

// Rule 9, run as `npm run sync:cleanup` by hand; on Vercel, Cron calls `GET /sync/cleanup` daily.
try {
  const removed = await syncService.cleanup()
  logger.info(
    `[Sync] Cleanup removed ${removed.tombstones} tombstones, ${removed.ops} op records, ${removed.history} conflict history entries`
  )
} finally {
  client.close()
}
