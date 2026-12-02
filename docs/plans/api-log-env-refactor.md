# API: env, log, http and error refactor (plan)

Branch `refactor/api-log-env`, after the `api-improve-code` PR (#74). Modelled on
`node-express-ts-starter` and `learn-full-stack-nextjs/server` (`src/core/config/env.ts`,
`src/core/logger/logger.ts`, `src/core/http/`, `src/core/error/app-error.ts`). Agreed with the
owner on 2026-12-02; code only follows this file.

## Done

| Commit    | What                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| `de7cc6b` | env in one `core/config/env.ts`, `Env` inferred from the schema, `env.fixture.ts`                           |
| `ca99422` | sealed-box tamper test no longer fails at random (pre-existing)                                             |
| `421f6a2` | one Winston `logger.ts`; `LOG_LEVEL` + `LOG_FILE`; `NODE_ENV=test` is silent                                |
| `f7c3f18` | log text written at the call, `LOG` constant gone                                                           |
| `7a1ab60` | docs for `LOG_LEVEL` / `LOG_FILE`                                                                           |
| (owner)   | `dayjs` and `chalk` uninstalled (`chalk` is still imported by `scripts/setup-env.ts`, which step 1 deletes) |

Decisions already taken: logs silenced by `NODE_ENV=test`; log files `logs/YYYY-MM-DD.log`
(14 days) and `.error.log` (30 days), flat in `logs/`.

Status: steps 1–5 done (`7ddf814`, `503a09f`, `f5ae45e`, `a34c078` and the JSON 404 commit).
Next: Docker test by the owner, then the starter follow-ups below.

## Step 1: one `.env`, copied from `.env.example`

Goal: `cp .env.example .env` and `npm run dev` works at once. To try staging's real keys
locally, paste staging's values into `.env`; to go back, copy `.env.example` again. No
`.env.dev` / `.env.staging`, no setup script.

- `env.ts` loads `.env` itself with `process.loadEnvFile('.env')`, as both repos do: a missing
  file only logs (Vercel and Docker inject the variables), and it never overrides a variable
  that is already set.
- **Tests never load `.env`** (skip it when `NODE_ENV=test`). Both example repos load it in
  tests too; here a local `.env` holding Google, Turnstile or SMTP settings (e.g. staging's,
  pasted in) would change what the auth tests do, or send real mail, and differ from CI. See
  "Follow-ups" for the starter.
- `.env.example` holds working local values, including dev-only `JWT_SECRET` / `OTP_PEPPER`
  (as learn-full-stack-nextjs does). The schema **refuses those example secrets when
  `NODE_ENV=production`**, so a deploy can't run on secrets that sit in git.
- Delete `scripts/setup-env.ts`, `npm run setup-env`, `db:migrate:staging` and
  `cleanup:staging`; every script drops `--env-file-if-exists` (`dev`, `start`, `db:*`,
  `auth:cleanup`, `sync:cleanup`). Against staging: put staging's values in `.env`, then run
  the same script.
- `drizzle.config.ts` (drizzle-kit runs outside the app) loads `.env` the same way.
- Docker: one service reading `api/.env` (no `dev` / `staging` profiles), following the two
  repos; trying staging in Docker = staging's values in `api/.env`.
- CI: `api.yml` and `e2e.yml` run `cp .env.example .env` instead of `npm run setup-env`. The e2e
  API start (`web/tests/support/start-api.ts`) sets its own variables; check that nothing it
  leaves unset is taken from a local `.env` in a way that matters.
- Docs: `docs/env.md` (Environments), `docs/deploy.md`, root and `api/` README, `AGENTS.md`,
  `.gitignore`.
- Owner, outside the code: keep staging's values in the password manager (they were in
  `.env.staging`); delete the old `.env.dev` / `.env.staging` once `.env` works.

## Step 2: `AppError` as in the starter

```ts
new AppError(message, status = 500, metadata?, { cause }?)
new NotFoundError('Wallet', { id })
new BadRequestError(AUTH_MESSAGE.CODE_EXPIRED).withCode(AuthErrorCode.OTP_EXPIRED)
```

- Domain errors (`NotFoundError`, `ConflictError`, `UnauthorizedError`, `BusinessRuleError`,
  `BadRequestError`, `ForbiddenError`, `GoneError`, `TooManyRequestsError`) live in
  `app-error.ts` with the `(message, metadata?)` signature.
- **Keep `.withCode(code)`** (owner, 2026-12-02), the one thing the starter has no need for:
  `code` is the machine-readable reason sent to the client in every environment
  (`{ message, code, timestamp }`), which the web switches on (`authErrorMessage`). Errors with
  the same status need it to tell apart (`OTP_EXPIRED`, `OTP_LOCKED`, `OTP_INVALID` are all
  400). `status` is the HTTP class; `metadata` is for logs only (sent to the client in
  development only), so neither can carry it. Errors without a code stay as short as the
  starter's.
- Delete: `ErrorSeverity` (31 uses; the log level comes from the status: < 500 warn, ≥ 500
  error), `ErrorLogger`, `error.type.ts`, `stack-trace.ts`, `withOperation` (75 uses; the stack
  shows where), `withEndpoint` (8; `errorHandler` logs method and URL and never the body, so
  nothing needs redacting), `withMetadata` (7; becomes the `metadata` argument).

## Step 3: delete `wrapUnexpected`

27 uses in 16 files. It existed so a driver's message (SQL, hostnames) never reached a client.
The new `errorHandler` turns anything that isn't an `AppError` into a 500 with a generic
message, so that can't happen anyway; the stack in the log still says where it failed. (Not
`validateRequest`: that one only handles request input.)

## Step 4: `core/middleware` → `core/http`

| Now                                                                | Moves to                                                                                                  |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `core/middleware/validate.ts`                                      | `core/http/validate-request.ts` (`validateRequest`)                                                       |
| `core/error/error.middleware.ts`                                   | `core/http/error-handler.ts` (the starter's: normalise, log one line with the stack, dev-only debug data) |
| `core/middleware/request-logger.ts`                                | `core/http/request-logger.ts`                                                                             |
| `authenticate`, `requireOrigin`, `requireCronSecret`, `refuseDemo` | `core/http/` (Express middleware several features use; JWT stays in `core/security`)                      |

- Every middleware throws instead of calling `next(error)`; their tests are rewritten to match.
- `core/error` keeps only the errors. ESLint's `NO_HTTP` points at `@/core/http`.

## Step 5: JSON 404 for unknown routes

`core/http/not-found-handler.ts`, mounted just before `errorHandler`: an unknown path or method
answers the usual JSON envelope instead of Express's HTML page. A behavior change (owner OK,
2026-12-02), so its own commit.

## Order

One commit per step (step 2 may take two or three), each passing `npm run check`; docs
(`AGENTS.md`, README, `docs/*`) in the step that changes them.

## Follow-ups outside this repo

- **node-express-ts-starter** (owner): skip loading `.env` when `NODE_ENV=test` (a test should
  never depend on a local `.env`), and add `.withCode()` to `AppError` for client-facing reason
  codes. The same skip applies to learn-full-stack-nextjs.

## Deploy impact

- Vercel: unchanged (it injects every variable; no file). Old `LOG_*` variables there are
  ignored; remove them from Preview and Production.
- Docker: one service on `api/.env`.
- Local: `.env` replaces `.env.dev` and `.env.staging`.
