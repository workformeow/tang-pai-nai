import path from 'node:path'
import { defineConfig } from 'vitest/config'
import { requiredTestEnv } from './src/core/config/env.fixture'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    environment: 'node',
    globalSetup: ['./src/shared/testing/global-setup.ts'],
    env: {
      ...requiredTestEnv,
      LOG_SILENT: 'true',
      DATABASE_URL: ':memory:',
      // Tests never call HIBP.
      PASSWORD_BREACH_CHECK: 'off',
    },
  },
})
