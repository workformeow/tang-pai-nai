# Tang Pai Nai — Roadmap

Single source of truth for **what is built, what is next, and which decisions are already locked**.
Read this first, before `AGENTS.md`, when picking up work or planning a feature. How each feature
was built, and what was decided on the way, is in [`docs/history.md`](docs/history.md).

> **For AI assistants:** this file tells you _what_ to build and _in what order_. _How_ to write
> code lives in each app's `AGENTS.md` (`api/AGENTS.md`, `web/AGENTS.md`). If this file disagrees
> with the code, the code wins — fix this file in the same change. Never re-open a decision listed
> under [Locked decisions](#locked-decisions) without the user asking; propose, don't assume.

---

## Product

**Tang Pai Nai (ตังค์ไปไหน, "where did the money go?")** is a personal income / expense tracker. Its
reference app is **Money Lover**, which the owner uses today; we keep what works there and drop the
rest. It's built for the owner and their family: anyone may sign up, and family members are brought
in by invitation to a shared wallet. No SEO, no monetisation. It feels like a native mobile app
(installable PWA with a bottom tab bar).

## Repo layout

One git repo, two independent apps side by side. There's no monorepo tool: each folder has its own
`package.json`, `node_modules` and lint config, and is deployed as its own Vercel project (Root
Directory = `api` / `web`).

| Path              | What                                     | Stack                                                       |
| ----------------- | ---------------------------------------- | ----------------------------------------------------------- |
| `api/`            | REST API                                 | Express 5 + TypeScript, Drizzle ORM, SQLite (Turso in prod) |
| `web/`            | Mobile-first PWA                         | Angular 22 (zoneless, signals), Tailwind v4, spartan/ui     |
| `docs/features/`  | Feature specs, shared by both apps       | Markdown                                                    |
| `docs/history.md` | What was built and decided, newest first | Markdown                                                    |
| `ROADMAP.md`      | This file                                |                                                             |
| `.github/`        | CI per app (path-filtered), end-to-end   | GitHub Actions                                              |

There's no shared code package. The API contract is the API's OpenAPI spec plus `docs/features/`,
and the web app mirrors the types it needs in `<feature>.type.ts`. Because both apps live in one
repo, one PR can change spec, API and web together.

---

## How we build a feature

**Vertical slices, one feature at a time.** Finish a feature end-to-end before starting the next.

**One feature (or one part of it, e.g. Auth 4.3) = one new Claude session = one branch = one PR.**
Start a fresh session for each instead of continuing an old one. The new session knows nothing of
earlier chats: it learns only from the repo (this file, the feature's spec, the `AGENTS.md` files
and `DESIGN.md`). So a feature ends by writing down everything the next one needs (step 4), and a
decision agreed in chat but not in the repo is lost.

0. **Agree on it**, before any code.
   - **New feature, no doc yet**: draft `docs/features/<feature>.md` (template in that folder's
     `README.md`, `Status: Spec`): purpose, out of scope, rules, open questions. Once the owner
     agrees with it, an HTML mock-up in `docs/features/mockups/` if it has a screen, made from
     its `_template.html` (that folder's `README.md`). When both are OK, commit them (`docs`) and
     start coding.
   - **Existing feature**: read its doc, then settle the change in chat or on a mock-up. Its doc
     waits for step 4.
1. **API**. Drizzle schema + migration + seed, then the feature (entity → repository port → service →
   Drizzle adapter → schema/controller/routes), following `api/AGENTS.md` §6 and §8.
2. **Web**. Screens under `src/app/features/<feature>/`, following `web/AGENTS.md` and
   `web/DESIGN.md`.
3. **Rounds until OK**. Only code and i18n change: show the result, list what the docs will
   need, and wait (root `CLAUDE.md` → Working rules). A draft spec isn't edited during the rounds
   either. Claude checks with `curl` for the API and Playwright for the web; the owner tests by
   hand, and that is the OK.
4. **Finish, once the owner says OK**: the tests for both apps (`api/AGENTS.md` §9, `web/AGENTS.md`
   §7), then the docs, then the checks and the commits ([`CONTRIBUTING.md`](CONTRIBUTING.md)). Docs
   = the feature's doc (`docs/features/<feature>.md`; a draft is made to match what was built and
   becomes `Status: Built`); in this file the feature at ✅ with a one-line note (a small UI round
   joins the DP row) and any new locked decision or backlog item; in
   [`docs/history.md`](docs/history.md) a "Done" section on top (what was decided, found and
   checked; known issues; tests left pending for a feature that is still experimental). Rules that
   apply beyond the feature go where they belong (`AGENTS.md`, `DESIGN.md`), not only in the PR or
   the chat.

Each PR gets a Vercel preview URL, so check it on a phone before merging.

---

## Status

One line per feature; the details are in its spec and its section of
[`docs/history.md`](docs/history.md).

| #   | Feature / phase               | API | Web | Notes                                                                                                                                                                                                                                                                                                                                                   |
| --- | ----------------------------- | --- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Starter repos                 | ✅  | ✅  | API from `node-express-ts-starter`; Angular 22 + Tailwind + shared lint                                                                                                                                                                                                                                                                                 |
| 1   | Local dev workflow            | ✅  | ✅  | both apps locally, `/api` dev proxy, notifier (email / SMS providers), no API keys needed                                                                                                                                                                                                                                                               |
| 2   | Database foundation           | ✅  | —   | Drizzle + `@libsql/client`; local file DB, Turso in prod; migrations, seed                                                                                                                                                                                                                                                                              |
| 3   | App shell                     | —   | ✅  | PWA (offline app shell), bottom tab bar, dark mode                                                                                                                                                                                                                                                                                                      |
| 4   | Auth                          | ✅  | ✅  | email code + link, password, Google, Security page; phone OTP built but hidden on the web (`PHONE_FEATURE`). [spec](docs/features/auth.md)                                                                                                                                                                                                              |
| 4a  | Offline sync foundation       | ✅  | ✅  | encrypted local DB, optional PIN, outbox, `/sync/push` + `/pull`, sync pill. [spec](docs/features/offline-sync.md)                                                                                                                                                                                                                                      |
| 5   | Currency                      | ✅  | ✅  | master table, THB default, pulled to the device. [spec](docs/features/currency.md)                                                                                                                                                                                                                                                                      |
| 6   | Book + Wallet                 | ✅  | ✅  | 6.1 books; 6.2 wallets, `tpn` icons. [book](docs/features/book.md) · [wallet](docs/features/wallet.md)                                                                                                                                                                                                                                                  |
| 7   | Category                      | ✅  | ✅  | 7.1 categories and the default set; 7.2 off per wallet; 7.3 merge. [spec](docs/features/category.md)                                                                                                                                                                                                                                                    |
| 8   | Transaction                   | ✅  | ✅  | the form and number keypad, the Transactions tab, real balances, quick amounts. [spec](docs/features/transaction.md)                                                                                                                                                                                                                                    |
| 9   | Transfer                      | ✅  | ✅  | two linked rows of one `transfers` row, outside income / expense. [spec](docs/features/transfer.md)                                                                                                                                                                                                                                                     |
| 10  | Reports                       | —   | ✅  | computed on the device: summary with balances, trend, by category with drill-down. [spec](docs/features/report.md)                                                                                                                                                                                                                                      |
| 11  | Budget                        | ⏸   | ⏸   | moved to the Backlog after #10 (owner: not used in Money Lover; reports cover it)                                                                                                                                                                                                                                                                       |
| 12  | Recurring transactions        | ✅  | ✅  | rules recorded on the device when due (or asked first), "อนาคต" shows what comes. [spec](docs/features/recurring.md)                                                                                                                                                                                                                                    |
| 13  | Debt / loan                   | ✅  | ✅  | borrowed / lent, counted once per debt, instalments as rules, the ยืม-คืน card. [spec](docs/features/debt.md)                                                                                                                                                                                                                                             |
| 14  | Event / trip                  | ✅  | ✅  | events per book, one per transaction, totals computed, default by date. [spec](docs/features/event.md)                                                                                                                                                                                                                                                  |
| 15  | Export + move transactions    | —   | ✅  | Account › ส่งออกไฟล์ Excel (an .xlsx since XL), "ย้ายรายการ" in the category sheet; search and filters cut. [spec](docs/features/export.md)                                                                                                                                                                                                                |
| 16  | Family sharing                | ✅  | ✅  | 16.1 invites per person; 16.2 shared books in the switcher, online only. [spec](docs/features/sharing.md)                                                                                                                                                                                                                                               |
| 16R | Shared components             | —   | ✅  | `date-row` and `wallet-pick` moved to `shared/components`                                                                                                                                                                                                                                                                                               |
| 17  | Deploy (Vercel)               | ✅  | ✅  | **staging only** (`develop`); production waits until the family uses it for real. [steps](docs/deploy.md)                                                                                                                                                                                                                                               |
| 18  | Credit card                   | ✅  | ✅  | out of the total, counted in "ทุกกระเป๋า", paid by one transfer. [spec](docs/features/credit-card.md)                                                                                                                                                                                                                                                     |
| 19  | Loading                       | —   | ✅  | splash until the first page, a creeping bar for slow pages, a new device waits for its first pull. [spec](docs/features/loading.md)                                                                                                                                                                                                                     |
| 20  | Live sync                     | ✅  | ✅  | a poke after a push that applied something; `local` SSE in dev, Ably on Vercel. [spec](docs/features/live-sync.md)                                                                                                                                                                                                                                      |
| 21  | Shared activity               | —   | ✅  | who added, edited or deleted which transaction in a shared book, 90 days. [spec](docs/features/shared-activity.md)                                                                                                                                                                                                                                      |
| 22  | Privacy & account deletion    | ✅  | ✅  | a privacy notice open without sign-in; delete the account at once. [spec](docs/features/privacy.md)                                                                                                                                                                                                                                                     |
| 23  | Currency picker               | ✅  | ✅  | 25 travel currencies, a flag grid per continent, Reports one currency at a time. [spec](docs/features/currency.md)                                                                                                                                                                                                                                      |
| 24  | Currency overview             | —   | ✅  | every currency of the Reports period side by side, from "ทุกสกุล" on the Reports tab. [spec](docs/features/currency-overview.md)                                                                                                                                                                                                                          |
| 25  | Demo                          | ✅  | ✅  | ทดลองใช้ Demo: a seeded demo user of its own, deleted at จบ Demo or after 24 h. [spec](docs/features/demo.md)                                                                                                                                                                                                                                            |
| WR  | Web clean-code refactor       | —   | ✅  | one file per template / style / spec, `layout/` vs `sheets/`, large files split by readability                                                                                                                                                                                                                                                          |
| E2E | End-to-end tests (Playwright) | —   | ✅  | sign-up to sign-out smoke paths against the real API, in CI (`e2e.yml`). [plan](web/tests/README.md)                                                                                                                                                                                                                                                    |
| 26  | Category actions + copy       | —   | ✅  | the category form's action rows; "เพิ่มหมวดหมู่รายรับ/รายจ่าย" copies to the other type. [spec](docs/features/category.md) (rule 16)                                                                                                                                                                                                                          |
| 27  | Archive cleanup               | ✅  | ✅  | categories: one "ซ่อน" (`isHidden`); per wallet "ไม่ใช้"; a wallet's archive hides only. [spec](docs/features/category.md)                                                                                                                                                                                                                                 |
| 28  | Tags                          | ✅  | ✅  | labels per book on transactions and rules, filters in Reports, an export column. [spec](docs/features/tag.md)                                                                                                                                                                                                                                           |
| 29  | Style (Liquid Glass)          | —   | ✅  | Liquid Glass (default) or Classic, beside theme and mode. [spec](docs/features/style.md)                                                                                                                                                                                                                                                                |
| 30  | Net view in Reports           | —   | ✅  | รายรับ / รายจ่าย / สุทธิ switch on the breakdown; สุทธิ pairs categories by name. [spec](docs/features/report.md) (rule 17)                                                                                                                                                                                                                                   |
| 31  | Live updates of sharing       | ✅  | ✅  | a `sharing` poke on `user:`; the Account dot and a toast with ดู, never opening by itself. [spec](docs/features/sharing.md) (rule 17)                                                                                                                                                                                                                    |
| DP  | Design polish                 | —   | ✅  | small UI rounds, each a section in [history](docs/history.md): DP balance chips, one-line notices, card corners, several tags; NA rolling numbers and the category hero; RO reorder mode; AW wallets in Account; LT the list toolbar; RA recurring add; FT the Finance tab; RB report balances; RS sharing a category report as a picture; SW sliding switches; RM motion on the report pages; LS the language switch and the shared page's dates; SP one page for sharing. Rules in [design](web/DESIGN.md) and each feature's doc |
| 32  | Optimistic start              | —   | ✅  | a device that remembers its user opens at once, the session checked in the background; a session-ended page. [spec](docs/features/auth.md) (Interactions)                                                                                                                                                                                               |
| 33  | Share a report by link        | ✅  | ✅  | a category report as a public page for 1, 7 or 30 days, listed and cancelled in Account. [spec](docs/features/report.md) (rule 19)                                                                                                                                                                                                                       |
| 34  | Look at a book by link        | ✅  | ✅  | a whole book as a live public page for 1, 7 or 30 days, on the days its owner picks, with the app's period picker. [spec](docs/features/book-link.md)                                                                                                                                                                                                    |
| XL  | Excel export                  | —   | ✅  | the export is an .xlsx: typed cells (a wallet "True" stays True), sheets for transactions, categories and wallets. [spec](docs/features/export.md) (rules 5–6)                                                                                                                                                                                          |

✅ done · 🚧 in progress · ⬜ not started · ⏸ deferred to the backlog · — not applicable

The number is a feature's id, not its place in the queue, so numbers are never reused or
shuffled. Each row gets its `docs/features/<feature>.md` before work starts. Rows 0–8 (with 4a)
are the MVP; after #8 the app could replace Money Lover for daily use.

---

## Next

Every feature the owner queued is done (the last order of work, owner 2026-11 / 12: #22 → #20 →
#21 → #23 → #24 → #25 → #26 → #27 → #28 → #29, then the end-to-end tests; #30 and #31 from the
Backlog, 2026-12).

The next one is picked with the owner from the
[Backlog](#backlog--open-questions).

---

## Locked decisions

Agreed with the user. Do not re-propose alternatives unless asked.

**Architecture**

- **One repo, two folders** (`api/`, `web/`), each deployed as its own Vercel project. This is
  simple on purpose: no monorepo tool (no Nx, no npm workspaces) and no shared package. One repo
  means one Claude Code session (from a phone) sees the specs and both apps at once.
- **API pattern = `node-express-ts-starter`**: feature folders, Clean Architecture inside a feature,
  factories with deps objects, `createResponse` envelope, domain errors. See `api/AGENTS.md`.
- **Database = SQLite**, via **Drizzle ORM** + `@libsql/client`: a local file in dev, **Turso** in prod.
- **Web = Angular**, client-side only (no SSR/SEO needed for a private app). **UI = Tailwind v4 +
  spartan/ui**, shipped as an installable **PWA** (not Ionic, not Capacitor). It behaves like a
  mobile app: bottom tab bar, bottom sheets, safe areas.
- **UI in Thai and English**, Thai by default, switched at runtime with no reload (Transloco;
  there's no SSR/SEO, so no per-language builds). Translations are bundled so both work offline.
  Formats follow the language, with the **Gregorian year in both** (ค.ศ., owner's choice in #8,
  replacing พ.ศ. in Thai). Names that read oddly
  in Thai stay English (theme names). Details: `web/AGENTS.md` → UI text, `web/DESIGN.md` §11.
- **Look: selectable themes and styles.** Midnight Gold (navy + gold) by default, plus Indigo
  Night, Gold Coin and Plum, each with light and dark; two styles over them, Liquid Glass
  (default) and Classic (#29); Noto Sans Thai (loopless) self-hosted. See `web/DESIGN.md` §3–4.
- **Same origin via rewrite.** The web project rewrites `/api/*` to the API project, so the browser
  only ever talks to the web origin. That keeps the refresh cookie first-party. `*.vercel.app` is on
  the Public Suffix List, so two `*.vercel.app` projects are cross-site to each other, and a
  `SameSite` cookie set by the API's own domain would not be sent. No CORS is needed in prod.
- **Local-first.** Both apps run locally with no third-party API key (sandbox or the owner's PC);
  no feature may require one to run or test, and anything that needs one is off when its env vars
  are missing. Staging on Vercel (#17) adds the real services through env only.
- **Notifications = pluggable providers** behind `core/notification`: one `notifier`, email + SMS
  channels, provider picked by env (`EMAIL_PROVIDER`, `SMS_PROVIDER`). Email uses **Nodemailer**
  SMTP (Resend through `SMTP_URL` on staging); dev prints to stdout. An SMS gateway is added as
  an adapter when its account exists (Backlog).
- **Lint baseline is shared by convention.** The web `eslint.config.mjs` mirrors the API's baseline
  rules (import order, `@/` alias, no `../` imports, unused imports, type-aware TS rules) and adds
  angular-eslint. Change a baseline rule in both repos together.

**Money & data**

- **Amounts are integers in the currency's minor unit** (satang for THB). There are no floats
  anywhere, API or DB. The API returns `{ amount, currencyCode }`, and the web formats it with `Intl`.
- **Currency is a master table** (ISO 4217 code, minor-unit digits, active flag). **THB** is the
  default; 25 travel currencies are active since #23. Names come from `Intl.DisplayNames` on the
  web, so they aren't stored.
- **A wallet has exactly one currency.** Its transactions inherit it. There is no FX conversion in
  the MVP, and totals across currencies are shown per currency.
- **Every user-owned row carries `userId`** (its owner), and every query is scoped by it. The one
  exception is a wallet shared through `wallet_members`: members reach that wallet and its
  transactions by their role ([offline-sync](docs/features/offline-sync.md) rules 13–16).
- **IDs are UUIDv7 strings** (time-sortable). Timestamps are stored as integer epoch ms. Calendar
  dates of transactions are stored as `YYYY-MM-DD` in the user's timezone (default `Asia/Bangkok`).

**Offline-first** (full spec: [docs/features/offline-sync.md](docs/features/offline-sync.md))

- **Works fully offline on trusted devices.** The web app reads and writes an **encrypted local
  database**; changes go to an outbox and sync with the server when online (push, then pull). The
  server is the meeting point and the authority, not the screen's data source.
- **Synced rows are sync-ready**: the device generates the UUIDv7 `id`; `updatedAt`; **soft delete**
  via `deletedAt` (tombstones); a server-assigned `changeSeq` as the pull cursor.
- **Balances and totals are always computed** from transactions, never stored.
- **Local data on every device + optional PIN** (changed after 16.2; was "trusted device +
  PIN"): every signed-in device keeps its data in an encrypted local DB, made at its first open,
  with no question asked. The PIN is optional and off by default; when on, it unlocks the app and
  wraps the key that encrypts the local DB, and the app locks on open and after 5 min. 5 wrong
  PINs, a revoked session, sign-out, or a different user signing in **wipe** the local data; an
  expired session only sends the user to sign-in (the data kept).
- **Local DB = SQLite WASM in memory** + one encrypted snapshot in IndexedDB (decided by a spike
  at the start of #4a), and the app runs in one tab at a time.
- **Conflicts**: the later edit wins between the same user's devices; delete beats edit; the
  losing version is kept in `change_history` and the loser is told. In a shared wallet **the
  owner always wins**, even over an editor's delete, and the editor isn't told (16.2).
- **Shared wallets**: owner = full offline. Editor = add / edit / delete transactions **online
  only** (16.2: no offline adds). Viewer = online, read only. Shared per **person and book**:
  one role over the wallets the owner switches on (16.1); the member picks the owner's book
  in the switcher and uses it like their own, online only (16.2,
  [sharing](docs/features/sharing.md)).

**Auth** (full spec: [docs/features/auth.md](docs/features/auth.md))

- Three ways to sign in (all built in #4): **email**, **Google**, or **phone OTP** (SMS, only for
  a number already verified on an existing account; no sign-up by phone). Phone is hidden on the
  web behind `PHONE_FEATURE` until it's finished. Email defaults to **passwordless** (one 6-digit
  OTP + magic link in the same email). A user may **optionally set a password** and then sign in with
  email + password.
- **The `users` table holds no password.** Credentials live in their own tables
  (`password_credentials`, `user_identities`).
- **Open sign-up**: anyone who can read their email can create an account. `SIGNUP_ENABLED=false`
  closes sign-up as a kill switch; a global daily email cap (`EMAIL_DAILY_LIMIT`) limits abuse.
  Family members join by **invitation** to a shared wallet (#16), matched on their verified email.
  (Replaced the earlier invite-only allowlist.)
- The rules follow current OWASP guidance (ASVS 5.0, Authentication / Password Storage / Session
  Management / OAuth 2.0 cheat sheets) and NIST SP 800-63B-4. Specifics are in the spec.
  **One deliberate exception**: the password policy is 8+ characters with all four character
  classes (owner's choice, spec rule 11), not NIST's 15+ without composition rules.

---

## Backlog / open questions

- **SMS gateway account**: SMS is for phone-OTP sign-in (auth spec rules 21–27), gateway =
  **ThaiBulkSMS**. Its adapter (`sms.thaibulksms.ts`) is written when the account and API key
  exist; until then dev uses the `console` SMS provider. Later (owner, 2026-11), together with
  **Google sign-in**: both stay off on staging (env only) until the owner turns them on.
- **Production deploy** (#17 went up as staging only, owner 2026-11): when the family uses the
  app for real, set up production by [docs/deploy.md](docs/deploy.md) (Vercel `main`, its own
  Turso, Resend and Turnstile keys, the daily cron jobs) and run every migration on its database
  first.
- **The H3 hero card on events and debts** (after RS, owner 2026-12): DESIGN.md → Hero card. An
  event: income / net below; a debt keeps its progress bar.
- **Budget** (was #11, moved here after #10 by the owner: never used in Money Lover, and the
  Reports tab already shows spending per category against the months before). If a family
  member asks for it: per category or total per period, progress and an over-budget warning;
  the spending is `ReportService.byCategory` / `categoryTotal` (report.md → Volume), and it
  would sit in the Reports tab (the tab bar has no free slot). Needs a synced table.
- **Debt / loan**: built in #13 (debt.md). Left for later if asked: interest from a rate,
  reminders before a due date (#17), weekly / yearly instalment plans, editing a repayment
  rule's schedule, a "หลังหักหนี้" line under ยอดรวม, a share text of a debt's history.
- **FX / multi-currency reports**: convert to THB with daily rates. Not before the 25
  currencies of #23 are used for a while.
- **Import from Money Lover** (CSV export → our transactions). Decide after #8.
- **Full edit history in a share** (after #21, if the latest action per row isn't enough): a
  server table written on every applied push to a shared wallet, with the values before and
  after ("500 → 450 → 480"), kept **30 days** by the existing cleanup cron, read online by
  everyone in the share. Not on the device (owner, 2026-11): a device only sees each pull's
  state, so edits between pulls would be lost, each device would differ and a member keeps
  nothing (shared-activity.md → Out of scope). Restoring a row someone else deleted could come
  with it.
- **Audit the web's initial bundle** (owner, 2026-12, with #31): the build passed its 850 kB
  warning at #30 (851 kB; `main` ≈ 794 kB raw), so the warning moved to 900 kB (error stays
  1 MB). Look at what sits in `main` that only a lazy screen needs (web/AGENTS.md → Bundle) and
  load it with `import()`, then bring the warning back down.
- **More end-to-end tests** (after E2E, owner 2026-11-26): one journey through the UI end to end
  (`test.step`), and UI text read from `th.json` / `en.json` with an English run
  ([web/tests/README.md](web/tests/README.md) → Status).
- **Copy sub-categories with "เพิ่มหมวดหมู่รายรับ/รายจ่าย"** (after #26, owner 2026-12): an option
  to bring the source's sub-categories too, off by default. Left out of #26 because it turns
  one confirmed form into many new categories at once.
- **Action rows in other sheets** (after #26/#27): book, event, debt and transaction sheets
  still have header icons (mostly delete alone); move them to rows only if the owner asks.
- **Copy categories into a new book**: not wanted (owner, 2026-11). A new book gets only the
  default set, in the language the app has when the book is made (category rule 8); books stay
  apart, so one book's own categories ("เกม Genshin") never follow into another. A new wallet
  in the same book sees all of its book's categories (hide some per wallet, rule 13).
