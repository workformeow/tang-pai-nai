import { migrate } from 'drizzle-orm/libsql/migrator'
import { join } from 'node:path'
import { env } from '@/core/config'
import { makeTempDir, removeTempDir } from '@/shared/testing/temp-dir'
import { createDatabase } from './client'
import type { Database } from './client'

export interface TestDatabase {
  db: Database
  /** Closes the client and removes the folder (call it in `afterEach`). */
  close: () => void
}

/**
 * Tests only: a fresh SQLite file with every committed migration applied. A file, not libsql's
 * `:memory:`, because there each transaction would get its own empty database.
 */
export const createTestDatabase = async (name: string): Promise<TestDatabase> => {
  const dir = makeTempDir(name)
  const created = createDatabase({ ...env, DATABASE_URL: `file:${join(dir, 'test.db')}` })
  await migrate(created.db, { migrationsFolder: 'drizzle' })
  return {
    db: created.db,
    close: () => {
      created.client.close()
      removeTempDir(dir)
    },
  }
}
