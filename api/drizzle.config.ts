import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

// drizzle-kit runs outside the app, so it reads `.env` itself (never overriding a set variable).
if (existsSync('.env')) {
  process.loadEnvFile('.env')
}

export default defineConfig({
  dialect: 'turso',
  schema: './src/core/database/schema/index.ts',
  out: './drizzle',
  casing: 'snake_case',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'file:./data/local.db',
    authToken: process.env.DATABASE_AUTH_TOKEN,
  },
})
