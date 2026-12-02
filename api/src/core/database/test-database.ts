import { migrate } from 'drizzle-orm/libsql/migrator'
import { copyFileSync } from 'node:fs'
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

const open = (file: string) => createDatabase({ ...env, DATABASE_URL: `file:${file}` })

// One migrated file per test worker; each test gets a copy, which is far cheaper than running
// every migration again. The template's folder is swept by the global setup.
let template: Promise<string> | undefined

const migratedTemplate = async (): Promise<string> => {
  template ??= (async () => {
    const file = join(makeTempDir('template'), 'test.db')
    const created = open(file)
    await migrate(created.db, { migrationsFolder: 'drizzle' })
    created.client.close()
    return file
  })()
  return template
}

/** Tests only: `dir/test.db` with every committed migration applied, opened. */
export const openMigratedDatabase = async (dir: string) => {
  const file = join(dir, 'test.db')
  copyFileSync(await migratedTemplate(), file)
  return open(file)
}

/**
 * Tests only: a fresh SQLite file with every committed migration applied. A file, not libsql's
 * `:memory:`, because there each transaction would get its own empty database.
 */
export const createTestDatabase = async (name: string): Promise<TestDatabase> => {
  const dir = makeTempDir(name)
  const created = await openMigratedDatabase(dir)
  return {
    db: created.db,
    close: () => {
      created.client.close()
      removeTempDir(dir)
    },
  }
}
