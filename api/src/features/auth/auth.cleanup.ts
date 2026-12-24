import { client } from '@/core/database'
import { logger } from '@/core/logger'
import { authService } from './index'

// Rule 20, run as `npm run auth:cleanup` by hand; on Vercel, Cron calls `GET /auth/cleanup` daily.
try {
  const removed = await authService.cleanup()
  logger.info(
    `[Auth] Cleanup removed ${removed.challenges} challenges, ${removed.sessions} sessions, ${removed.rateLimitBuckets} rate-limit buckets, ${removed.invites} wallet invites, ${removed.reportLinks} report links, ${removed.bookLinks} book links, ${removed.demoUsers} demo users`
  )
} finally {
  client.close()
}
