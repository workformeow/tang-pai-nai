# Web: catch up with the API refactor (plan)

Branch `refactor/web-md`, from `develop` at `59db7f9` (after the API refactor,
[`api-starter-sync-refactor.md`](api-starter-sync-refactor.md)). There is no Angular starter to
follow, so `web/` follows what the API settled on: short `AGENTS.md`, the same ESLint baseline,
current dependencies. Agreed with the owner on 2026-12-02.

Status: plan agreed; step 1 is done by the owner.

## Kept different on purpose

- Angular-only lint: `angular-eslint` configs, template rules, `component-max-inline-declarations`,
  `local/component-folder`, the layer direction (`features → core → shared`,
  `layout → sheets → core → shared`) and `ownFeatureConfigs`.
- `tseslint.configs.stylistic` (the API doesn't use it).
- Node-only rules stay out (`n/*`, `no-process-env`).
- `@angular/*` is updated with `ng update`, never with `ncu`.

## Step 1: update dependencies (owner)

Following [`docs/updating-dependencies.md`](../updating-dependencies.md):

- `npx ng update @angular/core @angular/cli` (22.2 → 22.3, runs the migrations).
- Minor / patch with `ncu`: spartan 1.8 → 1.11, `angular-eslint`, `eslint`, `typescript-eslint`,
  `prettier`, `vitest`, `tailwindcss`, `@playwright/test`, `@ably/pubsub-device`, ...
- Majors, one at a time, changelog first: `@ng-icons/*` 32 → 36, `jsdom` 30 → 31.
- `@vercel/functions` stays pinned exact (3.11.3 → 3.12.0).
- **Not** TypeScript 7: Angular 22.3 (`@angular/compiler-cli`) and `typescript-eslint` need
  `>=6.0 <6.1`. Keep `~6.0`.
- `web/Dockerfile`: `nginx:1.27-alpine` → the current stable alpine tag.
- If the spartan CLI's helm output changed, regenerate `src/app/shared/ui` with the CLI rather
  than editing it.

Check: `npm run fix`, `typecheck`, `test`, `build`, `e2e`, then the app itself (phone viewport,
Demo sign-in).

## Step 2: ESLint as in the API

In `web/eslint.config.mjs`:

- `curly: ['error', 'multi-line']`.
- `import/no-cycle`: `warn` → `error` (no cycles today).
- `@typescript-eslint/require-await: 'off'`.
- `complexity: ['warn', { max: 15 }]` (owner: same as the API). 11 warnings today, left as
  warnings and fixed one at a time later (Readability first):
  - `core/recurring/recurring.service.ts`: `toItem` 38, `writeOccurrence` 25, an arrow at l.198 19
  - `sheets/sync-sheet/sync-sheet.ts`: `summary` 31
  - `sheets/transaction-sheet/transaction-sheet.ts`: `startCreate` 29, `save` 23
  - `sheets/transfer-sheet/transfer-sheet.ts`: `save` 21, `startCreate` 17
  - `features/debts/components/entry-sheet.ts`: `save` 19
  - `core/category/category-merge.ts` l.186: 16; `core/event/event.service.ts` l.157: 16
- `@typescript-eslint/no-restricted-imports` (core rule off) and a
  `restrictImports(files, ...bans)` helper, with the API's names: `NO_FEATURE_INTERNALS`,
  `NO_PARENT_RELATIVE`, `ALWAYS_BANNED`. The layer and own-feature configs use it; the rules themselves don't change.
- Short comments in the API's style; ignore `playwright-report/`, `test-results/`.
- Fix the one existing warning (`no-unnecessary-condition`).

## Step 3: rewrite `web/AGENTS.md` (~1200 → ~300 lines)

Same shape as `api/AGENTS.md`: rules and the _why_ the code can't show, pointing at real files.
Lists of a service's methods go (the code has them); gotchas stay.

1. Project (stack, PWA, mobile-first; links to ROADMAP, docs/features, DESIGN.md)
2. Layout (folders and layers, how a sheet opens, `keepWhileClosing`, folder per component,
   shared components, barrels)
3. Local database and sync (write through `OfflineService.write`, `queueWrite`, `MIGRATIONS`
   never edited, tombstones, reading other cores' tables by name, outbox order)
4. Subsystems: one table, a row per feature (folder → spec → what to watch for)
5. Conventions (imports, TypeScript, Angular, component files, Readability first, members,
   UI, forms, money and dates, i18n)
6. API and session (`ApiClient`, envelope, `/api` proxy, auth, error codes)
7. Testing (unit: jsdom gaps, `openTestDatabase`, `toastState`, `provideNoLive`, no `vi.mock`;
   e2e: `tests/README.md`)
8. Done, commits, reporting

Then fix the section references in `CLAUDE.md`, `ROADMAP.md`, `web/DESIGN.md` and the ESLint
messages.

## Step 4: small files

- `web/.dockerignore` grouped with comments like `api/.dockerignore` (+ `coverage`,
  `test-results`, `playwright-report`).
- `docs/updating-dependencies.md` watch list: TypeScript 7 waits for Angular; spartan helm is
  regenerated, not edited.

## Order

One commit per step, after `npm run fix`, `typecheck`, `test` and `build` pass; step 1 also runs
`e2e` and a check in the app. Docs go in the same commit as the change they describe.
