import { env } from '@/core/config'
import { logger } from '@/core/logger'
import { AppEnv } from '@/shared/types'
import { client, db } from './index'
import type { Database } from './client'

// Dev data. Each feature adds one idempotent seeder here (insert ... on conflict do nothing), so
// `npm run db:seed` can run any number of times. Never runs in production.
type Seeder = { name: string; run: (db: Database) => Promise<void> }

const seeders: Seeder[] = []

const run = async (): Promise<void> => {
  if (env.NODE_ENV === AppEnv.PRODUCTION) {
    logger.warn('[Database] Seed skipped: never runs in production')
    return
  }
  for (const seeder of seeders) {
    await seeder.run(db)
    logger.info(`[Database] Seeded ${seeder.name}`)
  }
  logger.info(`[Database] ✅ Seed finished (${seeders.length} seeders)`)
}

try {
  await run()
} finally {
  client.close()
}
