# API: catch up with node-express-ts-starter (plan)

Branch `refactor/api-log-env`, after [`api-log-env-refactor.md`](api-log-env-refactor.md) (steps
1–5 done, last commit `d077d69`). The starter was refactored again, so `api/` is compared with it
file by file. Agreed with the owner on 2026-12-02; this file replaces the old plan as the one to
follow.

Status: steps 1–7 done in one commit (`refactor(api): catch up with node-express-ts-starter`).

## Kept different on purpose

Not to be changed; they are this project's needs.

- `AppError.withCode()` and the extra domain errors (`BadRequestError`, `ForbiddenError`,
  `GoneError`, `TooManyRequestsError` + `Retry-After`). The starter will get `.withCode()` too
  (owner, see Follow-ups).
- The env schema (auth, database, live, notification, `superRefine`) and `.env.example`.
- Drizzle + libsql (`core/database/client.ts` + `schema/`) instead of `node:sqlite`
  (`connection.ts` + `models/`), and the `NO_DB` lint rule that goes with it.
- The extra middleware in `core/http` (`authenticate`, `refuseDemo`, `requireOrigin`,
  `requireCronSecret`), `cookie-parser`, `trust proxy`.
- Docker: `NODE_ENV=production`, copies `drizzle/`, creates `logs/` and `data/`.
- Scalar hides the test-request buttons; no `/` → `/docs` redirect.
- ESLint's `scripts/**` block: `scripts/` has its own `tsconfig.json`, outside `src/`.
- `x.entity.ts` for a feature's domain types (the starter calls them `x.type.ts`); only the
  suffix differs.

## Step 1: `shared/constants` → `shared/consts`

Shorter, as in the starter. Every import, the ESLint rules (`NO_HTTP_STATUS`, `NO_HTTP`) and the
docs that name the path (`api/AGENTS.md`).

## Step 2: `curly: 'multi-line'`

As in the starter: a one-line `if (x) return y` is allowed. Only the lint setting changes;
existing braces stay (the rule allows them).

## Step 3: `core/server/server.ts` as in the starter

- `shutdown` is `async` and awaits `Promise.allSettled`; signals call `() => void shutdown()`.
- `shutdown` and `handleFatalError` are no longer exported (nothing imports them).
- `import type { Server } from 'node:http'`; no `: void` return types.

## Step 4: the global rate limit answers through `errorHandler`

`rateLimitOptions` uses `limit` (not the deprecated `max`) and a `handler` that passes
`new AppError(ERRORS.TOO_MANY_REQUESTS, HttpStatus.TOO_MANY_REQUESTS)` to `next`, so a 429 has
the usual envelope and is logged like any other error. The Scalar CSP comment comes back.

## Step 5: health as in the starter

`check` (sync) in `health.controller.ts`, `export const healthRouter = Router()` in
`health.routes.ts`; the test checks `SUCCESS.OK` instead of a literal.

## Step 6: `ErrorDebugData`

- Back in `shared/types/app.type.ts` (`{ name, metadata?, stack? }`), used by `errorHandler`
  and its test: the development-only `data` of an error response is part of the response body,
  so it has one named type.
- Fix `error.schema.yaml`: its `data` describes `operation` / `endpoint` / stack frames, but the
  API sends `{ name, metadata, stack: string[] }`. (The starter's yaml has the same mistake; see
  Follow-ups.)

## Step 7: build and ignore files

- `tsconfig.build.json` excludes `**/*.fixture.ts` (they ended up in `dist/`).
- `.gitignore` and `.dockerignore` as in the starter (grouped with comments, `.env*`,
  `coverage`, `*.log`), keeping this project's `data/`.
- `Dockerfile` runs `node --enable-source-maps dist/main.js`.

## Order

The steps are small, so one or two commits, after `npm run fix`, `typecheck`, `test` and `build`
pass. Docs (`api/AGENTS.md`, README) in the same commit as the change they describe.

## Round 2 (second comparison, after the starter's `11e3030` and `e0a3170`)

Agreed with the owner on 2026-12-02. Status: steps 8–16 done in one commit (`refactor(api): follow the starter's second round`).

### Step 8: `code` on `AppResponse`

`AppResponse` gets `code?: string` as in the starter; the error-handler test drops its own
`& { code?: string }`.

### Step 9: the error-code rule in `AGENTS.md` §7

Add a code only when the client _acts_ differently on it, and never split reasons that would tell
an attacker which check failed: one code, the real reason in `metadata` (log only).

### Step 10: no `void` return types

As the starter's AGENTS.md says: omit `: void` / `: Promise<void>`; write return types on
functions that return data.

### Step 11: CI runs the build

`.github/workflows/api.yml` adds `npm run build`, as the starter's `ci.yml`.

### Step 12: `env.test.ts` as in the starter

`parse` instead of `safeParse` + `if (result.success)`; the first test checks every default at
once with `toEqual`; add `skips the .env file under NODE_ENV=test`. The project's own cases
(Google, Turnstile, cron, example secrets) stay.

### Step 13: `validate-request.test.ts` covers the Express 5 `req.query` getter

The test fakes `req.query` as a getter, as the starter does, so it tests what the code works
around.

### Step 14: `typescript` pinned with `~`

`~6.0.3` as in the starter (TypeScript doesn't follow semver).

### Step 15: root `.vscode/settings.json`

Format on save, ESLint fix on save, `files.eol: \n`, final newline, shortest import specifier.
No `tsdk` path: this repo has two `node_modules`.

### Step 16: one e2e journey per feature API

The starter's `<feature>.e2e.test.ts`: one main journey through the real `createApp()`, to catch
what isolated tests can't (a router not mounted, wiring, middleware order); happy path only.
The real app here needs a migrated SQLite file (libsql `:memory:` gives each transaction its own
empty database), so the test points `DATABASE_URL` at one and imports the app afresh.
First `sync.e2e.test.ts` (push a book → pull it → delete it → pull the tombstone); `auth` next,
later.

### Step 17: `auth.e2e.test.ts` and `openE2eApp`

- `auth.e2e.test.ts`: email code → verify → `GET /auth/me` → refresh through the cookie (with
  the web's `Origin`) → sign out → the old cookie answers 401. The code is read from the console
  email provider's stdout, so the journey runs the real notifier.
- The setup both e2e tests share moves to `openE2eApp(name, seed?)` in `src/app.fixture.ts`,
  beside `app.ts`: `core/` can't import the app, `shared/` can't import `core/`.

## Round 3 (third comparison, after the starter's `c459b58`)

Agreed with the owner on 2026-12-02.

### Step 18: OpenAPI 3.1 has no `nullable`

`error.schema.yaml` as in the starter: `required: [message, timestamp]`, no `nullable`. The one
other `nullable` (`auth-providers-response.schema.yaml`) becomes `type: [string, 'null']`.

### Step 19: `logger.ts` named and laid out as in the starter

`prodFormat`, `createFileTransport`, `consoleTransport` / `fileTransports`; the Vercel comments
stay. Behavior unchanged.

### Step 20: `ValidatedShape` stays private

Nothing imports it, as in the starter.

### Step 21: `scripts` in the starter's order

The starter's scripts first, in its order; this project's (`db:*`, cleanups, `dev:oidc`) after.

### Step 22: `docs/updating-dependencies.md`

The starter's `UPDATING-DEPENDENCIES.md`, for two apps: `cd api` / `cd web`, each app's checks.

### `if` braces (owner, 2026-12-02)

Readability first. Existing braces stay (lint allows them, no sweep). Where a one-line
`if (x) return y` is clearly shorter or easier to read, write it that way, in the files a change
touches anyway.

## Follow-ups outside this repo

None left: the starter has `.withCode()`, `NotFoundError('Route')`, no `.env` in tests
(`11e3030`, `e0a3170`) and an `error.schema.yaml` that matches `ErrorDebugData`.
