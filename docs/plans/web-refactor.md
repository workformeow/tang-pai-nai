# Web: catch up with the API refactor (plan)

Branch `refactor/web-md`, from `develop` at `59db7f9` (after the API refactor,
[`api-starter-sync-refactor.md`](api-starter-sync-refactor.md)). There is no Angular starter to
follow, so `web/` follows what the API settled on: short `AGENTS.md`, the same ESLint baseline,
current dependencies. Agreed with the owner on 2026-12-02.

Status: step 1 done (`88bd637` by the owner, `59cba2e` the follow-up fixes), steps 2 and 3 done. Steps 3 and 4 added
by the owner on 2026-12-02.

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

## Step 1 follow-up (done, `59cba2e`)

- spartan 1.11: `migrate-cn` (helm uses `cn`; `clsx` and `tailwind-merge` gone), helm
  `input-otp` regenerated, `otp-field` on `<hlm-input-otp>` (brain's `brn-input-otp` no longer
  renders the input: the email code could not be typed).
- jsdom 31 keeps 6 digits in a style: `nav-progress.spec` holds at `<= 0.9`.
- e2e `signIn()` waits for the signed-in app (WebKit `edit-profile` lost its session now and then).
- Prettier 3.10 reformatted Thai tables and strings.

## Step 3: member modifiers (owner's rule, 2026-12)

The rule today (`AGENTS.md` §3 Members): `private` for internals, `protected` for members only
the template reads, `readonly` only on const-like values. New rule:

- **No `protected`.** A member is `private` (only the class uses it) or has no modifier (the
  template, a parent or a spec uses it). Nothing we write is meant to be reassigned from outside,
  so `protected` guards against nothing here and only adds a third choice to make.
- **`readonly` only on a `CONST_CASE` constant** (`private readonly STORAGE_KEY = 'tpn-theme'`).
  Lowercase fields lose it: `protected readonly palettes = PALETTES` → `palettes = PALETTES`,
  `readonly pending = signal(...)` (`reauth-flow.ts`) → `pending = signal(...)`. `readonly` in a
  type (`readonly Tab[]`, `as const`) stays: that is the value's type, not a member modifier.
- **No `public`** (already the case: 0 uses).

Scope: 964 `protected` in 108 files, 25 lowercase `readonly` fields; `shared/ui` (generated) is
left alone. Mechanical: drop the word, then fix, typecheck, test, build.

Lint, so it stays that way (`eslint.config.mjs`; `shared/ui` is already ignored):

- `@typescript-eslint/explicit-member-accessibility`: `{ accessibility: 'no-public' }`.
- `no-restricted-syntax`: `protected` on a property, method or accessor; `readonly` on a property
  whose name isn't `CONST_CASE`.

Note: Angular's own style guide suggests `protected` for template-only members and `readonly` on
inputs, signals and queries; we leave both on purpose, as we already did for `readonly`.

## Step 4: `shared/components/form`, one folder per component

Today 15 components (40 files) sit flat in `form/`. Same shape as `layout/` and `sheets/`:

```
shared/components/form/
  index.ts                     # the one barrel (+ FORM_IMPORTS): import from @/shared/components/form
  field-error.ts               # helpers several fields use stay at the root
  mark-touched-on-submit.ts
  amount-keypad.ts (+ spec)    # used with calc-amount-field + calc-keypad by the sheets
  amount-field/  calc-amount-field/  calc-keypad/ (+ .css)  color-field/  icon-field/
  input-field/  name-icon-field/  otp-field/  password-field/  segmented-field/
  select-field/  switch-field/  textarea-field/  toggle-list-field/
    <name>.ts  <name>.html  <name>.spec.ts
```

- `git mv`, so history follows the files. The barrel re-exports `./<name>/<name>` (as
  `layout/index.ts` does); callers keep `@/shared/components/form` (no deep import today).
- Inside `form/`, a field imports a root helper by `@/shared/components/form/field-error`
  (`../` is banned), as `layout/` files import each other.
- Lint: `local/component-folder` with `root: 'form'` on `src/app/shared/components/form/**`.
- Other `shared/components/<group>/` folders stay flat: each holds one to three components of one
  job, which still read well together.

## Step 5: rewrite `web/AGENTS.md` (~1200 → ~300 lines)

Written after steps 2–4, so it states the new rules (members, form folders, `cn`,
`<hlm-input-otp>`).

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

## Step 6: small files

- `web/.dockerignore` grouped with comments like `api/.dockerignore` (+ `coverage`,
  `test-results`, `playwright-report`).
- `docs/updating-dependencies.md` watch list: TypeScript 7 waits for Angular; spartan helm is
  regenerated, not edited.

## Order

2 (ESLint) → 3 (members) → 4 (form folders) → 5 (AGENTS.md) → 6 (small files). One commit per
step, after `npm run fix`, `typecheck`, `test` and `build` pass; steps 3 and 4 also run `e2e` and
a check in the app. Docs go in the same commit as the change they describe.
