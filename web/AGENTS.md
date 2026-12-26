# AGENTS.md

Rules for AI assistants (and humans) writing code in `web/`. The code is the source of truth:
this file states the rules and the _why_ the code can't show, and points at real files. If the
two disagree, fix this file in the same change.

- _What_ to build and in what order: [`ROADMAP.md`](../ROADMAP.md). What a feature does:
  [`docs/features/`](../docs/features/README.md) (read it before building its screens). How
  screens look and read: [`DESIGN.md`](DESIGN.md).
- Run every npm command from this folder (`cd web`).
- A set of wallets and categories is a **book** (`BookService`, `bookId`; สมุด in the UI), never a
  profile; "profile" is the user (`AuthUser`). See the root `CLAUDE.md` → Naming.

## 1. Project

**Angular 22** (standalone, zoneless, signals), **Tailwind CSS 4** and **spartan/ui**: a
mobile-first, app-like PWA, client-side only (no SSR, no SEO: the app is private).

It should feel like a native app: a fixed bottom tab bar, bottom sheets instead of centred
modals, safe-area insets, touch targets ≥ 44px, no hover-only actions. Design for 375px first;
wider screens centre the same layout (max ~480px).

**Offline-first**: screens read and write a local SQLite database (§3); own data reaches the API
only through sync. Direct API calls are for auth, sharing and sync itself (§6).

## 2. Layout

```
src/app/
  core/       # services and state (one folder per domain: book, wallet, offline, ...), no UI
  layout/     # the shell around every page: header, tab bar, banners, first-run steps
  sheets/     # app-wide sheets, opened from any screen through a core service's open()
  features/   # routed pages and the parts only they use, one folder per feature
  shared/
    ui/                 # spartan helm: GENERATED, never edited (§5 UI)
    components/form/    # the *-field wrappers + form helpers (§5 Forms)
    components/<group>/ # other shared components, each group with its own barrel
    types/  utils/  pipes/
  app.ts  app.config.ts  app.routes.ts   # app.routes lazy-loads every feature
```

Imports flow one way: `features → core → shared` and `layout → sheets → core → shared`. Lint
enforces it (`layerConfigs` in `eslint.config.mjs`; specs are exempt). Features never import
another feature's internals, only `@/features/<name>` (its `index.ts`); shared logic goes to
`core/` or `shared/`.

**How a sheet opens.** Its service in `core/` holds a typed state signal and `open()`
(`TransactionService.sheet` + `open(state)`); `AppShell` mounts the sheet once with
`@defer (when ….sheet() !== null)`. A sheet can't live in `shared/` (it needs `core/`) or `core/`
(no UI). Chosen over one generic `SheetService.open(Component)` on purpose: "Go to definition" on
`open()` leads to the sheet and each state is typed. A sheet only one feature opens stays in that
feature (`debt-sheet`, `event-sheet`). Its content reads the state through
`keepWhileClosing(service.sheet)` (`@/shared/components/sheet`), so the title and rows don't
change while the drawer animates closed. Two sheets that replace each other in place (income /
expense ↔ transfer) go through `FormSwap` (`sheets/form-swap.ts`), which stops the slide.

**Where a component's files go**

| Place                              | Shape                                                          |
| ---------------------------------- | -------------------------------------------------------------- |
| `layout/`, `sheets/`               | **one folder per component**: `<root>/<name>/<name>.ts`        |
| `shared/components/form/`          | **one folder per component**: `form/<name>/<name>.ts`          |
| `features/<f>/pages/`              | one folder per page: `pages/<name>/<name>.ts` (+ its children) |
| `features/<f>/components/`         | flat files in the folder                                       |
| other `shared/components/<group>/` | flat files in the group's folder (one to three components)     |

- A file only one component uses (its `<x>-form.type.ts`, `category-move-rows.ts`) lives in that
  component's folder; a helper several use stays at the root (`layout/book-routes.ts`,
  `form/field-error.ts`, `form/amount-keypad.ts`).
- They import each other by `@/layout/<name>/<name>`, `@/sheets/<name>/<name>`,
  `@/shared/components/form/<file>` (`../` is banned). Elsewhere only the barrels are used.
- Lint enforces the folder (`local/component-folder`). Create with `npx ng g c <path>/<name>`,
  which makes the folder and the file shape (§5 Component files).

**Shared components** (owner's rule): a component used in more than one place (two features,
or a feature and `layout/` / `sheets/`) lives in `shared/components/<group>/`, never as a copy.
Only components that do the same job are shared. `shared/` can't read `core/`: data comes in
through `input()` already formatted (`MoneySummaryLine`, `WalletPickItem`), actions go out
through `output()`. When you find a copy, don't add a third: move it, or list it in ROADMAP.

**Bundle.** A module exported from a barrel the shell imports lands in the initial bundle even
when only a lazy screen uses it. Never add a lazy screen's component to such a barrel, keep
lazy-only services out of the shell (`ReportService`, `DebtService`, `EventService`;
`SharingService` and `RecurringService` are loaded with `import()` after the first render), and
check the build's initial total after a move.

### Inside a feature

```
features/<name>/
  <name>.routes.ts        # lazy routes (default export)
  <name>-form.type.ts     # typed reactive form (§5 Forms)
  <name>-view.ts          # pure helpers for its screens (debt-view.ts, report-view.ts)
  pages/<page>/           # routed components, orchestration only
  components/             # feature-only components
  index.ts                # public API: routes + what others may use
```

Skip files you don't need; keep the names when you add them. A page imports its own feature's
files by `@/features/<name>/...` (lint allows it only inside that feature, `ownFeatureConfigs`).
Barrels are **single level**: an `index.ts` re-exports only files directly inside it. Folders
inside a feature get no barrel.

## 3. Local database and sync

Spec: [offline-sync.md](../docs/features/offline-sync.md). Code: `core/offline`.

- `LocalDatabase` is SQLite WASM **in memory**; the vault (IndexedDB `tpn-vault`) keeps one
  AES-GCM snapshot of it. Every signed-in device keeps its data; the PIN is optional and off by
  default. `shellGuard` creates and opens the database, even offline.
- **Schema** changes are appended to `MIGRATIONS` (`local-database.ts`, applied by
  `PRAGMA user_version`); never edit a step that shipped. A new column on a shipped table is an
  `ALTER TABLE` step with a default; specs that rebuild an older snapshot undo newer steps first
  (`UNDO_STEP_*` in `local-database.spec.ts`).
- **A synced table** = a schema step (snake_case, nullable `change_seq`) + an entry in
  `SYNC_TABLES` (`sync-tables.ts`: columns, booleans, `json` columns, `readOnly`). `putRow` /
  `getRow` / `fromSql` map rows. A JSON column is text (`'[]'` when empty) and its reader still
  checks the shape. A new table also needs its `sync.table<name>` key (the sync sheet's label).
- **Every write** goes through `OfflineService.write(db => …)` (one transaction, then the
  snapshot is saved), and every own-data row through `queueWrite(db, table, op, row)`
  (`outbox.ts`) inside it. Spread the current row so its `changeSeq` becomes the op's `baseSeq`.
  Ids are `uuidv7()`. Delete = a tombstone (`deletedAt`); screens list `WHERE deleted_at IS NULL`.
- **An empty write isn't free**: it bumps `changes()` and re-runs every reader. Code that runs on
  changes (the recurring pass) opens no write when nothing changes, or it loops forever.
- **Reads** in a `computed()`: read `offlineService.changes()`, then `isOpen()`, then query
  `db()`. `BookService.current()` is a new object after every write or pull; an effect that
  should run only when the book changes reads `currentId()`.
- **Dependencies between cores**: a lower core reads a higher one's table **by name**
  (`TRANSACTION_TABLE`, `RECURRING_TABLE`, `core/wallet/debt-tables.ts`, `EVENT_TABLE`), never by
  importing it. Deleting a parent tombstones its children in the **same write** (a book's
  `BOOK_CHILD_TABLES`, a wallet's rules); effects tombstone children of a parent that arrived as
  a tombstone.
- **Outbox order**: a row that points at another is pushed after it (`moveOpLast()`). After a
  category merge, `followMerges` runs before any sweep, so rows follow the merge instead of being
  deleted.
- `SyncService` runs push-then-pull rounds by itself; screens never call the API for own data.
  A round that can't reach the server sets `NetworkStatusService.serverReachable` false and
  retries (`RETRY_DELAYS_MS`). A failed round toasts once per streak from `markFailed`, never
  from the sync pill (the header renders it in several branches).
- **Rejected ops**: the local row is already the server's; "Fix" opens the form with
  `?fix=<opId>` (`FIX_ROUTES` in `sheets/sync-sheet`), saving queues a new op and drops the
  rejected one.
- **Sign-out / revoked / another user**: `OfflineService.wipe()`. An expired session keeps the
  data. Either goes to `/auth/session-ended` (`signedOutUrl(endedBy)`) once the server refuses
  it, then sign-in.

## 4. Subsystems

Read the spec before touching one. Only what the code doesn't make obvious is listed.

| Subsystem    | Code                                                                    | Spec                                                                                             | Watch for                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell & PWA  | `layout/app-shell`, `core/routing`, `core/pwa`                          | [loading](../docs/features/loading.md)                                                           | Route `title` is a translation key. ‹ is `NavHistory.back()`, never `navigate([parent])`. The window scrolls, not `<main>`. The service worker caches the shell only: never add `dataGroups`. Keep `index.html`'s splash in sync with `BootSplash`.                                                                                                                                                                                                                     |
| Books        | `core/book`, `layout/book-*`, `sheets/book-sheet`                       | [book](../docs/features/book.md)                                                                 | Data pages can assume `current()`; queries filter by it. A new book writes the default categories in the same write.                                                                                                                                                                                                                                                                                                                                                    |
| Wallets      | `core/wallet`, `sheets/wallet-sheet`                                    | [wallet](../docs/features/wallet.md), [credit-card](../docs/features/credit-card.md)             | `core/wallet` never imports `core/category` (a wallet's unused categories live in `unused-categories.ts`). A credit card stays out of the total.                                                                                                                                                                                                                                                                                                                        |
| Currencies   | `core/wallet`, `shared/components/currency-flag`                        | [currency](../docs/features/currency.md)                                                         | Sort per-currency lists with `WalletService.compareCurrency`. A new currency needs its `CURRENCY_GROUPS` / `CURRENCY_FLAGS` entry and SVGs in `public/flags`. Never an emoji flag.                                                                                                                                                                                                                                                                                      |
| Categories   | `core/category`, `sheets/category-*`                                    | [category](../docs/features/category.md)                                                         | Merge and move rewrite pending ops (`category-merge.ts`); move helpers sit beside the sheet to stay out of the initial bundle.                                                                                                                                                                                                                                                                                                                                          |
| Transactions | `core/transaction`, `sheets/transaction-sheet`, `sheets/transfer-sheet` | [transaction](../docs/features/transaction.md), [transfer](../docs/features/transfer.md)         | `PeriodService` is the one period of Transactions and Reports. A list mixes kinds (`transaction` / `transfer` / `debt`): check `kind`. Who did it: `latestAction`, never `addedBy` alone ([shared-activity](../docs/features/shared-activity.md)).                                                                                                                                                                                                                      |
| Finance      | `features/finance`, `features/{debts,recurring,events,activity}`        | [wallet](../docs/features/wallet.md)                                                             | The second tab: totals and a row per page under `/finance/…`; wallets are managed at `/account/wallets` only. Old addresses redirect in `app.routes.ts`.                                                                                                                                                                                                                                                                                                                |
| Reports      | `core/report`, `core/report-link`, `features/reports`                   | [report](../docs/features/report.md), [currency-overview](../docs/features/currency-overview.md) | Read only, nothing stored. Charts are plain elements with token colours, every bar a button with an `aria-label`. `view` (รายรับ / รายจ่าย / สุทธิ) is a device setting; สุทธิ pairs categories by name only (`netShares`). A shared picture (rule 18) is painted on a canvas (`report-image.service.ts`): check a change in WebKit too, and never put the share of all spending in `ReportImage` or `SharedReport` (a link, rule 19: anyone with it reads all that is sent). |
| Recurring    | `core/recurring`, `features/recurring`                                  | [recurring](../docs/features/recurring.md)                                                       | An occurrence's id is `occurrenceId(ruleId, day)`: never write one twice. The pass waits for the first sync round (`SyncService.rounds()`).                                                                                                                                                                                                                                                                                                                             |
| Debts        | `core/debt`, `features/debts`                                           | [debt](../docs/features/debt.md)                                                                 | Figures are computed in one query, never stored. A sheet's validators run while the form is built: read the control's parent.                                                                                                                                                                                                                                                                                                                                           |
| Events       | `core/event`, `features/events`                                         | [event](../docs/features/event.md)                                                               | `remove()` is the tombstone only: rows keep `eventId`. The transaction sheet's event is a signal, not a form control.                                                                                                                                                                                                                                                                                                                                                   |
| Tags         | `core/tag`, `sheets/tag-pick`, `features/account` (tags page)           | [tag](../docs/features/tag.md)                                                                   | `remove()` is the tombstone only: rows keep their `tagIds`. A row's `tag_ids` is JSON: filter with `json_each` (`tagFilterSql`). Tags are own data: hide them in a shared book.                                                                                                                                                                                                                                                                                         |
| Export       | `features/account/pages/export-page`                                    | [export](../docs/features/export.md)                                                             | An .xlsx built by `workbook.ts` (`fflate`, kept in the page's lazy chunk); text cells stay text, days and amounts are typed (`Cell`). ASCII file names. Specs read a file back with `workbook-testing.ts`.                                                                                                                                                                                                                                                              |
| Sharing      | `core/sharing`                                                          | [sharing](../docs/features/sharing.md)                                                           | Online REST, held in signals only. A shared book lives in TEMP tables shadowing `SHARED_TABLES`, never in the snapshot; own rounds wait meanwhile. Screens hide what isn't shared. Live toasts come from comparing two reads (`sharing-changes.ts`): a first read tells nothing.                                                                                                                                                                                        |
| Book links   | `core/book-link`, `features/book-link`, `features/account`              | [book-link](../docs/features/book-link.md)                                                       | `/b/:token` is outside the shell: no vault, no `PeriodService` (the pure `period.ts` only), nothing kept. A saved range is its first day (`daysOf` / `rangeOf`), so a ready-made one doesn't move with the months. A new public path needs its `noindex` in `vercel.json`.                                                                                                                                                                                              |
| Live         | `core/live`                                                             | [live-sync](../docs/features/live-sync.md)                                                       | Load Ably only with `import('@ably/pubsub-device')`; never `@ably/pubsub-server` or `ably`. Failures are quiet. `user:` carries two events: `poke` (`listenUser`) and `sharing` (`listenSharing`).                                                                                                                                                                                                                                                                      |
| Demo         | `features/auth/pages/demo-page`, `layout/demo-*`                        | [demo](../docs/features/demo.md)                                                                 | `AuthUser.isDemo`; routes that can't run in a demo carry `notInDemo`.                                                                                                                                                                                                                                                                                                                                                                                                   |

## 5. Conventions

**Imports** — `./x` only inside the same folder, otherwise `@/` (→ `src/app/*`); `../` is banned.
Order (`@angular/**` → `rxjs` → external → `@/` → `./` → `import type`) and `import type` are
enforced and auto-fixed by `npm run fix`. Don't turn an injected class into a type import.

**Formatting** — Prettier: 2 spaces, single quotes, no semicolons, trailing commas `es5`, width
100; Tailwind classes sorted by `prettier-plugin-tailwindcss`.

**Lint** — the API's baseline (ROADMAP → Locked decisions) plus what only Angular needs:
`angular-eslint` and its template rules, `component-max-inline-declarations`,
`local/component-folder`, the layers (`layerConfigs`, `ownFeatureConfigs`) and
`tseslint.configs.stylistic`. Node-only rules (`n/*`, `no-process-env`) stay out. Updating
packages: [`docs/updating-dependencies.md`](../docs/updating-dependencies.md) (`@angular/*`
with `ng update`, never `ncu`).

**TypeScript** — `strict`; no `any` (`unknown` + narrowing); unused params start with `_`; every
Promise awaited or handled; only `console.warn` / `console.error`. A pure function's doc shows
what it returns with real calls (owner's rule), checked by its spec:

```ts
/** The amount field's text. e.g. `amountText(150000, 2)` → `'1500'`, `amountText(0, 2)` → `''` */
```

Not for functions that take `db` or write, build a large object, or are plain from the doc.

**Angular** — standalone (don't write `standalone: true` or `OnPush`, both default); signals
(`signal`, `computed`, `linkedSignal`; never `mutate`); `input()` / `output()` / `model()` /
`viewChild()` and `inject()`, never decorators or constructor injection; `host: {}`, never
`@HostBinding` / `@HostListener`; `@if` / `@for` / `@switch`, `class` / `style` bindings, no
`CommonModule`. New singleton services: `@Service()`.

**Component files** — every component is split as `ng g c` writes it: `<name>.ts`,
`<name>.html`, `<name>.css` only when Tailwind can't express it, `<name>.spec.ts`. No inline
`template:` or `styles:` (lint; spec test hosts are exempt).

**Readability first** (owner's rule) — the goal of a split is code a first-time reader can
follow, not short files. Line counts (~400 component, ~300 template, ~600 service) are a signal
to look. Split when a file does several nameable jobs, a part reads on its own, or plain logic
sits in a component (move it beside, as functions). Don't split when the child would need ~5+
inputs/outputs, or one behavior would need five files open. Member order: `inject()` → inputs /
outputs → state → `computed()` → effects → template methods → private helpers. A refactor is one
component at a time: proposal, owner's OK, behavior unchanged, one commit.

**Members** (owner's rule, lint) — a member is `private` (only the class) or has no modifier
(template, parent, spec). No `protected`, no `public`. `readonly` only on a `CONST_CASE`
constant (`private readonly STORAGE_KEY = 'tpn-theme'`); `readonly` in a type stays. Angular's
style guide suggests `protected` and `readonly` signals; we leave both out on purpose. Injected
project services are `<name>Service`; Angular APIs have no suffix (`router`, `destroyRef`);
`NonNullableFormBuilder` is `nnfb`.

**UI**

- Tailwind for layout and spacing; spartan for how controls look (`hlmBtn`, `<hlm-switch>`,
  drawer, sonner). Colours only from theme tokens (`bg-background`, `text-income`, …,
  `src/styles/themes/*.css`), never palette classes; user-chosen colours arrive as data.
- **Two styles** ([`DESIGN.md`](DESIGN.md) §3 → Styles): build for Classic with tokens as
  always; Liquid Glass (the default) restyles known classes from `src/styles/liquid-glass.css`
  only. Mark the summary card at the top of a page `tpn-hero` and every segmented track
  `tpn-segmented` (tabs above a list are `app-tab-row`, which carries it; an option tinted with
  its own colour puts `data-tint` and `--tpn-tint` on the thumb, as the Reports view switch; every
  track's sliding thumb is `app-switch-thumb`); never branch a
  template on the style except the tab bar.
- `shared/ui/**` is generated by the spartan CLI (`components.json`) and not linted. Never edit
  it: wrap it, or regenerate (`npx ng g @spartan-ng/cli:ui <name>`; remove its path from
  `tsconfig.json` first, delete the `.nx/` it leaves). Helm merges classes with `cn` (the `cn`
  package, through `hlm` in `@spartan-ng/helm/utils`).
- Text in a focusable control is ≥ 16px (iOS zooms otherwise); never `maximum-scale=1`.
- Icons: `@ng-icons/lucide` with `provideIcons` in the component; our own `tpn` icons are SVG
  strings in lucide's style (`tpn-icons.ts`). Brand marks: `shared/components/brand`.
- Toasts: `toast.success(text)` from `@spartan-ng/brain/sonner`, one `<hlm-toaster>` in `app.ts`
  (moved beside `<body>`; `usePopover: false` in `app.config.ts`, so a sheet never covers it).
- Sheets ([`DESIGN.md`](DESIGN.md) §6): a drawer holding one `app-sheet-frame`; more steps are
  views in the same drawer under `[appSlide]="depth()"` (see `sheets/wallet-sheet`); two modes of
  one sheet are `app-sheet-switch` in its header. Closing
  never asks; unsaved input goes. Header icons are `tpn-hit size-9`, `size="18"`.
- Accessibility: AXE and WCAG AA; `templateAccessibility` rules stay on.

**Forms** — Reactive Forms only, always `NonNullableFormBuilder` (`nnfb.group`, a lone control
`nnfb.control` + `toSignal`); never `new FormControl()`, Signal Forms or template-driven. The
typed model is `<Name>FormControls` / `<Name>FormGroup` / `<Name>FormValue` in
`<name>-form.type.ts`. Render with the `*-field` wrappers from `@/shared/components/form`, never
hand-built label + input + error:

| Field                   | Control                 | For                                                          |
| ----------------------- | ----------------------- | ------------------------------------------------------------ |
| `app-input-field`       | `FormControl<string>`   | text / email / tel / url / search                            |
| `app-password-field`    | `FormControl<string>`   | password with show/hide                                      |
| `app-textarea-field`    | `FormControl<string>`   | multi-line note (`autofocus`, `doneOnEnter`)                 |
| `app-select-field`      | `FormControl<T \| ''>`  | short fixed list (native picker)                             |
| `app-otp-field`         | `FormControl<string>`   | 6-digit code, on helm's `<hlm-input-otp>`                    |
| `app-switch-field`      | `FormControl<boolean>`  | on/off row                                                   |
| `app-icon-field`        | `FormControl<string>`   | a curated icon (radio grid, groups)                          |
| `app-color-field`       | `FormControl<string>`   | a user colour (swatches)                                     |
| `app-name-icon-field`   | `FormControl<string>`   | compact sheet: icon button + name                            |
| `app-amount-field`      | text + `negative` bool  | money in major units, +/−, currency                          |
| `app-segmented-field`   | `FormControl<string>`   | two or three short options                                   |
| `app-toggle-list-field` | `FormControl<string[]>` | rows with a switch each (holds the ids off; `allLabel`)      |
| `app-calc-amount-field` | `FormControl<string>`   | the keypad's number, with `app-calc-keypad` + `AmountKeypad` |

- Every field takes `[control]` plus `label` (linked automatically, no `id`), optionally `hint` /
  `placeholder`. A control type that repeats gets a new field: `form/<name>-field/`, with
  `HlmFieldImports` + `fieldErrorMessage`.
- `FORM_IMPORTS` (`ReactiveFormsModule` + `MarkTouchedOnSubmit`) on every `<form [formGroup]>`:
  submit marks all fields touched, so `onSubmit` just returns when invalid.
- Messages are translation keys: built-in validators have defaults (`field-error.ts`);
  `withMessage(Validators.required, 'wallets.nameRequired')`; a custom validator returns its key.
- A control's own `valueChanges` fires **before** the form's: inside it read
  `form.getRawValue()`, not a signal fed by the form (`dropUnfit` in `transaction-sheet`).
- Payloads are fresh object literals naming only the fields the target takes, empty optional
  text → `null`. Form components hold no HTTP; the page or sheet owns `isProcessing`.

**Files** — a file leaves the app through `deliverFile` (`@/shared/utils`): the share sheet on a
phone, a download on a computer. Its link sits outside `<body>` on purpose: a click inside closes
an open sheet.

**Money & dates**

- Amounts are integers in minor units with a currency code; never float maths. `parseMajor`,
  `toMajorText`, `formatMoney`, `formatAmount` (`@/shared/utils`), shown with
  `LanguageService.locale()` (`th-TH-u-ca-gregory` / `en-GB`) and `narrowSymbol`.
- The amount keypad has no operators: `pressKey`, `addQuickAmount`, `groupDigits` (`calc.ts`); a
  sheet wires `app-calc-amount-field` + `app-calc-keypad` to `AmountKeypad` and validates with
  `amountValidator`. Keypads get `[minorUnit]` and `QuickAmountsService.forCurrency(code)`.
- Calendar days are local `YYYY-MM-DD` (`toDay`, `fromDay`, `addDays`, `addMonths`); both
  languages show the Gregorian year.

**UI text** — Thai (default) and English, switched at runtime (`@jsverse/transloco`,
`core/i18n`). Never inline: every string is a key in `th.json` **and** `en.json`
(`translations.spec.ts` checks both). Templates use the pipe (`'wallets.name' | transloco`,
params `{{ name }}`); TypeScript translates inside a `computed()` that reads
`languageService.language()`. Not translated: the app name, theme names, TH / EN, user data.
Wording rules: [`DESIGN.md`](DESIGN.md) §11; **before writing Thai**, read
[`docs/thai-style.md`](../docs/thai-style.md).

## 6. API and session

- **`ApiClient`** (`@/core/api`) for every call (`api.get<T>('/wallets')`); never `HttpClient`
  in a feature, never a base URL. Paths are under `/api`: `ng serve` proxies it to
  `localhost:3000` (`proxy.conf.json`), production's `middleware.js` sends it to the API project,
  so the refresh cookie stays first-party.
- **Envelope** `{ message, timestamp, data?, code? }`: read `data`. `toApiError(error)` gives
  `{ status, code?, message?, retryAfterSeconds? }`; `isUnreachable()` = no network or a proxy
  answering for a dead API. Pick UI text from `code`, never `message`; `authErrorMessage`
  (`core/auth/auth-error.ts`) maps the auth codes.
- **Session** ([auth.md](../docs/features/auth.md)): the access token lives in memory only
  (`AuthStore`), the refresh token in the httpOnly `__Host-rt` cookie. `authInterceptor`
  refreshes once on a `401`. **Optimistic start**: `restore()` answers `signedIn` at once for the
  user remembered in `tpn-auth-user` (profile only) and refreshes in the background, so a guard
  that awaited it reads `AuthStore.status()` again before deciding (`shellGuard`). `AuthService.refresh()` runs under a Web Lock, so two tabs never
  present the same refresh token (the API treats reuse as theft). Auth calls pass
  `skipAuthRefresh()`.
- Calls that change credentials take the UI language as `lang`. A `403 REAUTH_REQUIRED` runs the
  confirm step (`ReauthFlow`) and sends the request again.
- Sign-out: `SyncService.flush()` (ask if ops would be lost) → `AuthService.signOut()` →
  `OfflineService.wipe()` → sign-in.
- The bot check (`app-bot-check`, Turnstile) gives a token before each sign-in request;
  `providers().botCheckSiteKey` null = off. Phone stays behind `PHONE_FEATURE` until finished.

## 7. Testing

- **Feature first, tests once it's settled** (same as the API): build, check in the browser, the
  owner confirms, then the tests in the same PR. Existing tests keep passing; guard-rail specs
  (`translations.spec.ts`, `user-icons.spec.ts`) apply always.
- `<name>.spec.ts` beside the file (Vitest via `ng test`, globals on). `vi.mock` doesn't work
  with Angular's runner: inject seams and fakes instead.
- Real SQL: `openTestDatabase()` (`core/offline/testing-db.ts`). Set-ups that seed real services:
  `setUpDebts`, `setUpEvents`, `setUpReports`, `setUpSharing`. Its database has no pulled
  currencies: `putRow` the ones you need.
- jsdom has no IndexedDB, `matchMedia` or `/sqlite/`. A drawer renders into `document.body`;
  find icon buttons and radios by `aria-label`.
- Toasts are module state shared across files in a worker: `toastState.dismiss()` in
  `beforeEach` (and `afterEach` when the component toasts).
- A TestBed that builds `SyncService` or `SharingService` for real needs `provideNoLive()`. A
  `SyncService` stub for anything reaching `RecurringService` has `rounds`, `canSync`,
  `isSyncing`; a `NetworkStatusService` stub has `isOnline` and `serverReachable`.
- HTTP: `provideHttpClient(withInterceptors([authInterceptor]))` + `provideHttpClientTesting()`,
  flush envelopes. A spec rendering the shell sets a session on `AuthStore` and stubs
  `DeviceStorageService` (`app.spec.ts`).
- **E2E**: Playwright against the real API (`npx playwright test`), plan and rules in
  [`tests/README.md`](tests/README.md).

## 8. Done, commits, reporting

- **Done** = the screen matches the spec and [`DESIGN.md`](DESIGN.md), tried at 375×812 in
  light and dark, Thai and English (`DESIGN.md` §12), and `npm run fix`, `npm run typecheck`,
  `npm test`, `npm run build` pass (CI: `.github/workflows/web.yml`; `e2e.yml` runs the
  end-to-end tests).
- **Branches, commits and PRs:** [`CONTRIBUTING.md`](../CONTRIBUTING.md) (a branch per change,
  `<type>(<scope>): <summary>` with a bullet body, one logical change each, PR into `develop`).
- **Reporting back:** short and complete. What changed (with file links), what was checked and
  the result, what was _not_ checked, anything that changes the plan, and what's next.
