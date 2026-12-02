# API: log and env refactor (plan)

Next refactor after the `api-improve-code` PR, modelled on `node-express-ts-starter`
(`src/core/config/env.ts`, `src/core/logger/logger.ts`). Start it on a new branch from `develop`
once that PR is merged.

## Where we are vs the starter

|              | Tang Pai Nai now                                                                                     | Starter                                          |
| ------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| env          | 3 files (hand-written `EnvConfig` + schema + loader), ~250 lines, `chalk`                            | one `env.ts`, ~45 lines, `type Env = z.infer`    |
| logger       | 4 files, ~350 lines: own ANSI colours, `dayjs`, call-site capture, `persist` / `source` / `getLogWriter` | one `logger.ts`, ~60 lines, winston built-ins |
| log messages | `LOG.*` constants, used in 15 files                                                                  | written inline at the call                       |
| log env vars | `LOG_LEVEL_CONSOLE`, `LOG_LEVEL_FILE`, `LOG_LEVEL_ERROR_FILE`, `LOG_FILE_ENABLED`, `LOG_SILENT`      | `LOG_LEVEL`, `LOG_FILE`                          |

## Steps (one commit each)

1. **env:** one `src/core/config/env.ts`. The Zod schema is the source of the type; errors print
   with `z.prettifyError` and exit 1. Node keeps loading `.env.dev` / `.env.staging` through
   `--env-file-if-exists` in the npm scripts.
2. **Test env:** move the required test values from `vitest.config.ts` into
   `env.fixture.ts` (`requiredTestEnv`), as the starter does.
3. **logger:** one `src/core/logger/logger.ts` on winston's `colorize` / `printf` / `json` /
   `errors`. Delete `format.ts`, `stack.ts`, `transport.ts`, the ANSI colour constants,
   `persist`, `source` and `getLogWriter` (callers use `logger.log(level, …)`).
4. **Messages:** write log text inline and delete `LOG` / `logger.const.ts`.
5. **Dependencies:** remove `chalk` and `dayjs` (only the deleted files use them).
6. **Docs and config:** `docs/env.md`, `docs/deploy.md`, `.env.example`, `scripts/setup-env.ts`,
   `web/tests/support/start-api.ts` (e2e), `AGENTS.md` §6.

Afterwards, a separate refactor: drop `ErrorSeverity` (21 files) and derive the log level from
the status (< 500 warn, ≥ 500 error), as the starter's `errorHandler` does.

## Deploy impact

The new defaults are safe on Vercel (`LOG_FILE=false`, `LOG_LEVEL=info`). Old `LOG_*` variables
left in Vercel are ignored, not fatal; remove them from Preview and Production afterwards, and
from the local `.env.dev` / `.env.staging`.

## Decisions (owner)

- [x] Order: merge the `api-improve-code` PR first, then do this on a new branch.
- [ ] Silence logs in tests: `NODE_ENV=test` (add `test` to `AppEnv`, one variable fewer;
      recommended) or keep `LOG_SILENT`.
- [ ] Log files: keep a separate `.error.log`? Keep the `logs/YYYY/MM` folders, or one flat
      `logs/` as in the starter?
