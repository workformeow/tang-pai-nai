import { join } from 'node:path'
import { vi } from 'vitest'
import type { Database } from '@/core/database'
import { openMigratedDatabase } from '@/core/database/test-database'
import { makeTempDir, removeTempDir } from '@/shared/testing/temp-dir'
import type { Express } from 'express'

export interface E2eApp {
  app: Express
  /** Closes the app's database, restores the env and removes the folder (call it in `afterAll`). */
  close: () => void
}

/**
 * E2E tests only: the real `createApp()` on a fresh migrated SQLite file. The app opens
 * `DATABASE_URL` when it's imported, so this points it at the file and imports the app afresh.
 * `seed` writes what the journey needs before the app opens the file (e.g. a user).
 */
export const openE2eApp = async (
  name: string,
  seed?: (db: Database) => Promise<unknown>
): Promise<E2eApp> => {
  const dir = makeTempDir(name)
  const migrated = await openMigratedDatabase(dir)
  await seed?.(migrated.db)
  migrated.client.close()

  vi.stubEnv('DATABASE_URL', `file:${join(dir, 'test.db')}`)
  vi.resetModules()
  const { createApp } = await import('@/app')
  const { client } = await import('@/core/database')

  return {
    app: createApp(),
    close: () => {
      client.close()
      vi.unstubAllEnvs()
      removeTempDir(dir)
    },
  }
}
