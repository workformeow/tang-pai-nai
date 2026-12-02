# Tang Pai Nai — API

The REST API of **Tang Pai Nai (ตังค์ไปไหน)**, a personal and family income / expense tracker.
The Angular PWA lives in [`../web`](../web).

- What we build and in what order: [`ROADMAP.md`](../ROADMAP.md)
- What each feature does: [`docs/features/`](../docs/features/README.md)
- How to write the code: [`AGENTS.md`](./AGENTS.md) (read it first, human or AI)

**Stack:** Node.js 26 (ESM) · Express 5 · TypeScript 6 · Zod · Drizzle + libsql (SQLite locally,
Turso in production) · Winston · Vitest · ESLint + Prettier · Scalar · Vercel

## Getting started

Requires Node.js 26 (see the root `.nvmrc`). Run every command from this folder.

```bash
npm install
npm run setup-env   # makes .env.dev and .env.staging from .env.example, with random secrets
npm run db:migrate  # creates data/local.db
npm run dev         # http://localhost:3000  ·  docs at /docs
```

Env files: `npm run dev` loads `.env.dev`, `npm start` loads `.env.staging`. Production's values
live only in Vercel. Every variable is validated with Zod at startup
(`src/core/config/env/env.schema.ts`); the full list is in [`docs/env.md`](../docs/env.md).

## Scripts

**Run:** `dev` (tsx, reloads on save) · `start` (the compiled build) · `dev:oidc` (a local stand-in
for Google sign-in on `:4400`)

**Check:** `fix` (ESLint `--fix` + Prettier) · `lint` · `typecheck` · `test` / `test:watch` ·
`check` (lint + typecheck + test + build; CI runs the same)

**Build:** `build` (compile, rewrite `@/` aliases, copy the OpenAPI spec) · `clean`

**Database:** `db:generate` (a migration from schema changes) · `db:migrate` · `db:migrate:staging`
· `db:seed` · `db:studio`

**Maintenance:** `setup-env` · `auth:cleanup` · `sync:cleanup` · `cleanup:staging` (Vercel Cron
runs the cleanups in production)

## API

| Path          | What                                                             | Spec                                                |
| ------------- | ---------------------------------------------------------------- | --------------------------------------------------- |
| `/health`     | liveness probe                                                   | —                                                   |
| `/auth`       | sign-in (email code, password, Google, phone), sessions, account | [auth.md](../docs/features/auth.md)                 |
| `/sync`       | offline sync: push, pull, cleanup                                | [offline-sync.md](../docs/features/offline-sync.md) |
| `/sharing`    | invitations, members, shared books                               | [sharing.md](../docs/features/sharing.md)           |
| `/live`       | live-sync tokens and the event stream                            | [live-sync.md](../docs/features/live-sync.md)       |
| `/currencies` | the active currencies                                            | [currency.md](../docs/features/currency.md)         |
| `/docs`       | the API reference (Scalar) and `/docs/openapi.json`              | —                                                   |

Every success is `{ "message": "...", "timestamp": "ISO-8601", "data": … }`; every error is
`{ "message": "...", "code"?: "...", "timestamp": "..." }`. Most user data (books, wallets,
transactions, …) has no REST route: devices write it locally and send it through `/sync`.

## Architecture

```text
src/
  core/      # infrastructure: config, database, error, logger, middleware, security, sync, …
  features/  # one folder per feature
  shared/    # pure constants, types and utils
```

Inside a feature: `routes → controller → service → repository`, wired in its `index.ts`.

- The **service** holds the rules and throws domain errors (`NotFoundError`, `ConflictError`, …);
  it never imports Express, the database or HTTP status codes.
- The **repository** is the only file that talks to the database (Drizzle). Synced features also
  register a sync handler there.
- ESLint enforces both (`eslint.config.mjs`). [`AGENTS.md`](./AGENTS.md) §2 has the full rules
  and §8 the steps to add a feature.

## Tests

Vitest, with `<name>.test.ts` next to the file it covers. Repository, service and HTTP tests run
on a real SQLite file with the committed migrations, not on fakes. See [`AGENTS.md`](./AGENTS.md)
§9.

## Deploy and Docker

- **Vercel:** `api/index.js` serves `createApp()` from `dist/`; the steps are in
  [`docs/deploy.md`](../docs/deploy.md).
- **Docker:** the API and the web run together from the root `docker-compose.yml`; see the root
  [README](../README.md#run-in-docker). This folder holds only the API's two-stage `Dockerfile`
  (runs as `node`, starts with `node dist/main.js` so `SIGTERM` reaches the graceful shutdown).
