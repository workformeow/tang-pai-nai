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

## Follow-ups outside this repo

- **node-express-ts-starter** (owner): add `.withCode()` to `AppError`; skip loading `.env` when
  `NODE_ENV=test`; fix `data` in `error.schema.yaml` to match `ErrorDebugData`.
