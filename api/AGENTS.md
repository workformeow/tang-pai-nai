# AGENTS.md

Rules for AI assistants (and humans) writing code in `api/`. The code is the source of truth:
this file states the rules and the _why_ the code can't show, and points at real files. If the
two disagree, fix this file in the same change.

- _What_ to build and in what order: [`ROADMAP.md`](../ROADMAP.md). What a feature does:
  [`docs/features/`](../docs/features/README.md). Env vars: [`docs/env.md`](../docs/env.md).
- Run every npm command from this folder (`cd api`).
- A set of wallets and categories is a **book** (`books`, `bookId`), never a profile; "profile"
  is the user (`UserProfile`). See the root `CLAUDE.md` → Naming.

## 1. Project

REST API of Tang Pai Nai: **Node.js 26 (ESM) + Express 5 + TypeScript 6**, Zod (env + request
validation), Winston (logging), **Drizzle + libsql** (SQLite locally, Turso in production),
deployed on Vercel. Bootstrapped from `node-express-ts-starter` and kept in step with it.

**Different from the starter on purpose** (owner, 2026-12; don't "fix" them when comparing):
`AppError.withCode()` and the extra domain errors (`BadRequestError`, `ForbiddenError`,
`GoneError`, `TooManyRequestsError` + `Retry-After`); this project's env schema and
`.env.example`; Drizzle + libsql (`core/database/client.ts` + `schema/`) instead of
`node:sqlite`, with the `NO_DB` lint rule; the extra middleware in `core/http`,
`cookie-parser` and `trust proxy`; Docker on `NODE_ENV=production`, copying `drizzle/` and
creating `logs/` and `data/`; Scalar without the test-request buttons and no `/` → `/docs`
redirect; ESLint's `scripts/**` block (its own `tsconfig.json`); `x.entity.ts` for a feature's
domain types (the starter's `x.type.ts`).

Most user data is written on the device and reaches the API through **sync** (§4); REST routes
exist for auth, sharing, live and master data.

## 2. Layout

```
src/
  core/           # app-wide infrastructure, knows no feature
    config/       #   env (Zod) + options.ts (cors/helmet/rate-limit)
    database/     #   Drizzle client, columns, schema/ (one file per feature), migrate, seed,
                  #   queries several features share (wallet-access, category-merge, …)
    error/        #   AppError and the domain errors
    http/         #   Express layer: validateRequest, authenticate, requireOrigin, refuseDemo,
                  #   requireCronSecret, requestLogger, notFoundHandler (JSON 404), errorHandler
    live/         #   live-sync providers (poke other devices)
    logger/       #   Winston
    notification/ #   notifier: email + SMS providers
    security/     #   tokens, hashing, passwords, OIDC client, sealed box, Turnstile
    server/       #   startServer + graceful shutdown (onShutdown)
    sync/         #   syncRegistry + SyncTableHandler types
  features/       # one folder per feature
  shared/         # pure building blocks: constants, types, utils, testing (no core/feature imports)
  app.ts          # createApp(): middleware + routes + errorHandler (no listen)
  main.ts         # local entry: startServer(createApp(), env.PORT)
  routes.ts       # mounts every feature router; imports sync-only features for their side effect
```

Imports flow one way: `features → core → shared`. Features don't import each other; a rule two
features share goes to `core/` (needs the DB) or `shared/` (pure).

### Inside a feature

References: `currency` (REST + sync), `event` (sync only), `health` (controller only).

| File                             | Role                                                         | Must NOT import                        |
| -------------------------------- | ------------------------------------------------------------ | -------------------------------------- |
| `x.entity.ts`                    | domain types                                                 | Express, DB, `core/http`, `HttpStatus` |
| `x.service.ts`                   | business rules, throws domain errors                         | same                                   |
| `x.repository.ts`                | all SQL of the feature + its sync handler; rows → entities   | Express, `core/http`, `HttpStatus`     |
| `x.schema.ts`                    | Zod schemas (request input, synced rows)                     | DB                                     |
| `x.controller.ts`, `x.routes.ts` | Express handlers / router                                    | DB                                     |
| `x.const.ts`                     | `X_MESSAGE`, error codes, limits                             | —                                      |
| `index.ts`                       | composition root: wires repo → service → controller → router | —                                      |

The "Must NOT import" column is lint-enforced by one `restrictImports(...)` line per layer in
`eslint.config.mjs`. Don't `eslint-disable` it; move the code. "DB" means the client and
`drizzle-orm`; table types may be imported anywhere with `import type`.

- **Repository is one file**, no port/adapter split (we don't swap databases).
  `createXRepository(db)` returns its queries; its type is
  `ReturnType<typeof createXRepository>`. Queries run as is: `errorHandler` turns a driver's
  error into a generic 500 (§7).
- **A repository with `transaction()`** builds its queries in a private
  `createXQueries(executor)` and adds `transaction(work)`, which hands `work` the queries bound
  to the transaction (`XQueries`): a `ReturnType` can't name itself. See `sync.repository.ts`.

- **Factories, not classes.** `create<Feature><Role>(deps)` returns `<feature><Role>`
  (`createCurrencyService({ currencyRepo })` → `currencyService`), called only in `index.ts` and
  tests. Service deps are one object. Methods are single verbs (`list`, `getById`, `remove`).
- **Not found is not an error in the repository**: reads/updates return `null`, deletes `false`.
  Only the service decides it's a `NotFoundError`.
- Skip files you don't need; keep the names for those you add.

## 3. Database (`core/database/`)

- `DATABASE_URL`: `file:./data/local.db` in dev, `:memory:` in tests, Turso `libsql://` in
  production. Foreign keys are on.
- Columns are camelCase in TS, snake_case in SQL (`casing: 'snake_case'`): don't pass column
  names.
- Every table uses `id()` and `...timestamps` (`columns.ts`). Amounts are integers in minor
  units, calendar dates `text` `YYYY-MM-DD`. A table that references `users` needs
  `onDelete: 'cascade'`, or deleting an account fails.
- **Change a table:** edit `schema/<feature>.ts` → `npm run db:generate` → read the SQL →
  `npm run db:migrate`. Commit schema and migration together.
- **Never edit a committed migration.** In a new one, the only allowed edit is a `DEFAULT` +
  `UPDATE` for a `NOT NULL` column on a table with rows (SQLite can't otherwise), with a SQL
  comment. Data-only changes: `npx drizzle-kit generate --custom --name <what>`.
- Only `*.repository.ts` and `core/database` itself import the DB at runtime (lint-enforced).
- Seed: one idempotent seeder per feature in `seed.ts` (never runs in production).

## 4. Sync

Spec: [`offline-sync.md`](../docs/features/offline-sync.md). Devices push their writes
(`POST /sync/push`) and pull others' (`GET /sync/pull`). Each synced feature registers a
`SyncTableHandler` (`core/sync/sync.type.ts`) in `syncRegistry` from its `index.ts`;
`features/sync` owns the rules (one transaction per op, `changeSeq`, idempotency, conflicts,
`change_history`). A feature never stamps `changeSeq` itself.

- **Synced table:** `id: text().primaryKey()` (the device's UUIDv7), `userId`, `...syncColumns`,
  an index on (`userId`, `changeSeq`). Delete = tombstone (`deletedAt`), never a row removal.
- **Handler:** `pull` (rows after `since`, tombstones included). Pushable tables add `push`:
  `validate` (Zod in `x.schema.ts`), `find`, `check` (rules about other rows, live rows only),
  `write`, `purge`; optional `resolve`, `followUp`, `keepsStored`, `sameChange`, `shared`. The
  types say what each does; see `transaction`, `recurring` and `debt` for the optional ones.
- A parent the server can't check on delete (a wallet's book) gets an `onDelete: 'cascade'` FK.
  A nullable reference added later (`recurringId`, `debtId`, `eventId`) has no FK, because
  SQLite's `ALTER TABLE ADD` drops the cascade.
- Rules about another feature's rows read its table through `@/core/database/schema` or a shared
  query in `core/database` (`checkDebtLink`, `findMergeTarget`, `walletAccess`), never the
  feature.
- **New synced feature:** register its handler, and import it for its side effect in
  `routes.ts` and `features/sync/sync.cleanup.ts`.
- Master data (`currency`) registers `pull` only; its rows come from a migration that also
  raises `sync_state.last_seq`.

## 5. Subsystems

**Auth** (spec [`auth.md`](../docs/features/auth.md), code `features/auth`)

- Access token: HS256 JWT, 10 min, `Authorization: Bearer`. Refresh token: opaque, only in the
  `__Host-rt` cookie, rotated on every refresh; cookie routes sit behind `requireOrigin`.
- Protect a route with `authenticate` in `x.routes.ts`; it sets `req.auth.userId`. Scope every
  query of user data by it.
- `401` means only "access token missing / invalid / expired" (the web refreshes once on it).
  Everything else is 400/403/404/409/422/429, with a `code` when the client must react.
- Codes, tokens and passwords are stored as hashes, never logged or put in error metadata.
  `errorHandler` never logs a request body, so a secret field in one never reaches a log.
- Security rate limits live in the DB (`rate_limit_buckets`), not in memory: serverless
  instances share nothing.
- A route that mails, texts, changes a credential or shares goes behind `refuseDemo`.

**Sharing** (spec [`sharing.md`](../docs/features/sharing.md)): REST over other features'
tables, read through `@/core/database/schema`. A row the caller may not see answers `404`, never
`403`. Editors write through sync as the owner; a table opts in with `SyncPushHandler.shared`.

**Report links** (spec [`report.md`](../docs/features/report.md) rule 19): `POST /report-links/open`
is public and takes the token in the body, never in the path (request logs keep the URL). Its
schema is strict: a field a device adds is refused, since anyone with the link reads it.
`/report-links` parses bodies up to 1 MB (`app.ts`), every other route Express's 100 kB.

**Book links** (spec [`book-link.md`](../docs/features/book-link.md)): `POST /book-links/open` is
public too, and reads the book live. The reader's days are clamped to the link's own
(`within` in the service) before any query: a new figure must take that range, never the asked one,
or it tells what the owner left out.

**Notifications** (`core/notification`): features call `notifier.send({ channel, … })` only.
`console` providers are dev-only (refused in production) and write to stdout, never the logger.
They print a short block (`console-writer.ts`): a heading with the recipient, then `Code  <6 digits>`
and `Link  <url>`, or the body when it has neither; the e2e tests read those lines.
New provider: a value in the provider enum (`@/shared/types`), `<channel>.<provider>.ts`, an
entry in `provider.registry.ts`.

**Live** (spec [`live-sync.md`](../docs/features/live-sync.md)): after a push the API pokes
other devices (`{ seq, deviceId }`, never data); after a sharing change, a `sharing` message
with nothing in it (`sharingPokes`, sharing rule 17). `LIVE_PROVIDER` = `disabled` | `local` | `ably`
(`@ably/pubsub-server` only). Failures only warn.

**Deploy** ([`docs/deploy.md`](../docs/deploy.md)): Vercel runs `api/index.js` → `createApp()`
from `dist/`. Files read at runtime that `tsc` doesn't emit need `includeFiles` in
`vercel.json`. Cron jobs are `GET` routes behind `requireCronSecret`.

**Shutdown:** whatever holds a connection registers `onShutdown(cleanup)` where it's created;
`core/server` never imports a driver.

## 6. Conventions

**Imports** — ESM. `./x` only inside the same folder, otherwise the `@/` alias (`../` is
banned). Order and `import type` are enforced and auto-fixed by `npm run fix`.

**Formatting** — Prettier: 2 spaces, single quotes, no semicolons, width 100, LF.

**TypeScript**

- `strict`; no `any` (use `unknown` + narrowing); unused params start with `_`; every Promise
  awaited or handled.
- Return types: omit them for `void` / `Promise<void>` (handlers, middleware, commands). Write
  them on functions returning data others rely on (services, repositories), so a missed `null`
  check fails where it happens.
- `null` = "deliberately absent" in our own returns (`User | null`). `undefined` = optional
  params/props and values from runtime APIs. Don't swap them in logs or responses: the logger
  and `JSON.stringify` drop `undefined` but print `null`.

**Env** — never read `process.env` outside `core/config`; import `env` from `@/core/config`.
New var → the schema in `core/config/env.ts` (the `Env` type follows), `.env.example`,
`docs/env.md`, and `requiredTestEnv` (`env.fixture.ts`) if it has no default. Numbers use
`z.coerce.number()` with bounds, booleans `z.stringbool()`.

**Logging** — `logger` from `@/core/logger`, never `console.*` (only `env.ts`, before the logger
exists). Write log text inline at the call; `meta` is a flat object, no secrets. `LOG_LEVEL`
(default `info`) and `LOG_FILE` (default off; never on Vercel); `NODE_ENV=test` is silent.

**Messages** — client-facing text comes from `SUCCESS` / `ERRORS` (`@/shared/consts`, flat:
`UPPER_CASE` fixed text, `camelCase` builders) or the feature's `X_MESSAGE` in `x.const.ts`.
Never inline in responses.

**File names** — kebab-case + role suffix (§2). `x.type.ts` holds shapes that aren't entities
(response `data` shapes). Files in `core/http/` have no `.middleware` suffix.

## 7. Errors and responses

Every success response: `createResponse(message, data?)` → `{ message, timestamp, data? }`.
Controllers go `data` → `response` → `res.status(HttpStatus.X).json(response)`, one step per
line, `data` typed. See `currency.controller.ts`.

The business layer throws a **domain error** (`@/core/error`), never picks an HTTP status:

| Error                  | When                                   | Status |
| ---------------------- | -------------------------------------- | ------ |
| `BadRequestError`      | a request the rules refuse             | 400    |
| `UnauthorizedError`    | credentials / token invalid            | 401    |
| `ForbiddenError`       | authenticated but not allowed          | 403    |
| `NotFoundError`        | referenced record doesn't exist        | 404    |
| `ConflictError`        | duplicate / state conflict             | 409    |
| `GoneError`            | existed once, gone for good            | 410    |
| `BusinessRuleError`    | well-formed input breaks a domain rule | 422    |
| `TooManyRequestsError` | rate limit hit (sends `Retry-After`)   | 429    |

- Each takes `(message, metadata?)`; `metadata` (no secrets) goes to the log and, in development
  only, to the response. None fits? Add a class in `core/error/app-error.ts`. Outside the
  business layer, throw `new AppError(message, HttpStatus.X, metadata?, { cause }?)` directly.
- **`.withCode('UPPER_SNAKE')`** when the client must react to _which_ failure: `code` is sent
  beside `message` in every environment, and the web switches on it (`OTP_EXPIRED`,
  `OTP_INVALID` are both 400). Codes live in the feature's `x.const.ts` and its spec. Add one
  only if the client _acts_ differently on it, and never split reasons that would tell an
  attacker which check failed (a forged token vs one signed with another key): send one code
  and put the real reason in `metadata`, which only reaches the log.
- `errorHandler` logs one line per error: `warn` under 500, `error` from 500, with the original
  message, `metadata`, `code`, method, URL and stack.
- Anything thrown that isn't an `AppError` (a driver, an SDK, a bug) answers a generic 500, so
  its text never reaches the client: no wrapper needed around external calls. Catch one only to
  answer differently, and keep it as `{ cause }` (see `core/notification/notifier.ts`).
- **Just throw.** Express 5 forwards sync throws and rejected promises to `errorHandler` (last
  in `app.ts`), which logs and formats every error, so controllers have no `try/catch` or
  `next(error)`. Use `try/catch` only to _do_ something with an error (clear a cookie, redirect)
  and then rethrow or answer. A gate in front of a handler throws to refuse and calls `next()` to
  let the request through.
- **Validation:** routes run `validateRequest(xSchema.action)` first; it replaces `params` / `query` /
  `body` with parsed values or answers `422`. Controllers type `req` with the schema's inferred
  types.

## 8. Adding a feature

Spec in `docs/features/` first (root `CLAUDE.md`). Then, inside out:

1. table in `core/database/schema/` + migration (§3)
2. `entity` → `repository` (+ sync handler, §4) → `service`
3. `schema` → `controller` + `routes`
4. `index.ts` wires them; mount the router (or side-effect import) in `src/routes.ts`
5. messages in `x.const.ts`; after the owner confirms the behavior: tests (§9) and the OpenAPI
   path under `src/features/docs/spec/paths/<feature>/`, referenced from `openapi.yaml`

## 9. Testing (Vitest)

- **Tests come last:** build → manual test → owner confirms → tests in the same PR. Changing
  tested behavior: update the tests in the same change; never skip or delete one to get green.
- `x.test.ts` next to the file. One `describe` per export, one `it` per behavior, named by
  outcome. Assert against constants (`SUCCESS.OK`, `X_MESSAGE.…`), not copied strings.
- **Real database, no fakes:** repositories, services and HTTP tests run on
  `createTestDatabase(name)` (`@/core/database/test-database`): a fresh SQLite file with the
  committed migrations; call its `close()` in `afterEach`. Not libsql `:memory:`, where each
  transaction gets its own empty DB. See `live.service.test.ts` and `sharing.fixture.ts`.
- **HTTP:** build an isolated app per test (`express()` + `express.json()` + the router +
  `errorHandler`), not the shared `createApp()`. Auth routes pass the shared `accessTokens` from
  `@/core/security`, because `authenticate` verifies with that instance.
- **E2E:** `x.e2e.test.ts` runs one main journey through the real `createApp()`, to catch what
  isolated tests can't (a router not mounted, wiring, middleware order). Happy path only; edge
  cases belong in controller tests. `openE2eApp(name, seed?)` (`@/app.fixture`) gives the real
  app on a fresh migrated file; call its `close()` in `afterAll`. A code sent by mail is read
  from the console provider's stdout. See `auth.e2e.test.ts` and `sync.e2e.test.ts`.
  `app.test.ts` covers app-level wiring only (`/health`, malformed JSON, the JSON 404).
- No network: `PASSWORD_BREACH_CHECK=off`, a fake `oidc`, a fake Turnstile `verify`, the
  `notifier` fake for codes.
- Mocks: `vi.fn()` in typed local variables; type `next` as `vi.fn<(err?: unknown) => void>()`.
  For values computed from `env` at import time: `vi.resetModules()` +
  `vi.doMock('@/core/config', …)` + dynamic `import()`. Partial module mocks type the original
  with `import type * as X`, never an inline `typeof import()`.

## 10. Done, commits, reporting

- **Done** = `npm run fix`, `npm run typecheck`, `npm test`, `npm run build` all pass (CI:
  `.github/workflows/api.yml`), router mounted, spec, `ROADMAP.md` and `docs/history.md`
  updated once the owner says OK.
- **Branches, commits and PRs:** [`CONTRIBUTING.md`](../CONTRIBUTING.md) (`<type>(<scope>):
  <summary>`, ≤ 72 chars, imperative, bullet body saying _why_; one logical change per commit;
  a branch per change, PR into `develop`).
- **Reporting back:** short and complete. What changed (with file links), what was checked and
  the result, what was _not_ checked, anything that changes the plan, and what's next.
