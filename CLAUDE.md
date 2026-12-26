# Tang Pai Nai (ตังค์ไปไหน)

Personal / family income-expense tracker modelled on Money Lover. One repo, two independent apps:

| Folder           | What                     | Read before coding there                                                          |
| ---------------- | ------------------------ | --------------------------------------------------------------------------------- |
| `api/`           | Express + TypeScript API | [`api/AGENTS.md`](api/AGENTS.md)                                                  |
| `web/`           | Angular 22 PWA           | [`web/AGENTS.md`](web/AGENTS.md), [`web/DESIGN.md`](web/DESIGN.md) for any screen |
| `docs/features/` | Feature specs (shared)   | [`docs/features/README.md`](docs/features/README.md)                              |

**Start every task by reading [`ROADMAP.md`](ROADMAP.md)** (what's built, what's next, locked
decisions), then the feature's doc in `docs/features/`, then the `AGENTS.md` of the folder you touch.

## Working rules

- There is no root `package.json`. `cd api` or `cd web` before any npm command. The two apps share
  nothing at build time.
- Build a feature as a vertical slice: agree on it → API → web → the owner tests it by hand → once
  it's OK, tests, then docs (details in ROADMAP → "How we build a feature"). How to agree on it:
  - **A new feature without a doc**: draft its spec first (`docs/features/<feature>.md`,
    `Status: Spec`), then an HTML mock-up in `docs/features/mockups/` if it has a screen. No code
    before the owner OKs both.
  - **A feature that has a doc**: read it, then agree on the change in chat or on a mock-up. The doc
    is updated at the end.
  - **Every mock-up starts as a copy of `docs/features/mockups/_template.html`** (rules in that
    folder's [`README.md`](docs/features/mockups/README.md)): never write its header, theme buttons or
    colours by hand.
- **Edit until the owner says OK, then finish** (owner's rule, 2026-11): during a change, touch only
  the code and the i18n files, show the result and wait. Specs, `docs/features/*`, `ROADMAP.md`,
  `docs/history.md`, the checks below and the commit / PR come once, after the owner says the change
  is stable or OK (only a new feature's draft spec and mock-up come before the code), so they aren't
  rewritten and re-run each time the behavior moves. At the end of each round, list what will need
  updating and ask. This applies to the first round of a new fix too.
- Before calling a change done, run that app's checks: `npm run fix`, `npm run typecheck`,
  `npm test`, and in `web/` also `npm run build`. CI (`.github/workflows/api.yml` / `web.yml`) runs
  the same checks, and `e2e.yml` runs the web's end-to-end tests against the API
  (`web/tests/README.md`).
- Reply to the user in Thai. Code, comments, commit messages and docs are in English. User-facing
  UI text exists in Thai (default) and English, as translation keys in `web/src/app/core/i18n/`
  (`web/AGENTS.md` → UI text). Read [`docs/thai-style.md`](docs/thai-style.md) before writing any
  Thai: UI text, e-mails, mock-ups, and its tone for replies.

## Naming

Owner's rule (2026-11): one name per thing, the same in the UI, the code, the API and the docs.

| UI (TH / EN)          | Code, API, database                           | What it is                             |
| --------------------- | --------------------------------------------- | -------------------------------------- |
| สมุด / Book            | `book`, `books`, `bookId`, `BookService`      | A set of wallets and categories (#6.1) |
| โปรไฟล์ / Profile      | `user`, `AuthUser`, `UserProfile`, `/auth/me` | The person: display name, email        |
| การเงิน / Finance      | `finance`, `/finance`, `FinancePage`          | The second tab: total, cards, ติดตาม    |
| ซ่อน / Hidden          | `isHidden`, `setHidden`, `hiddenBy`           | A category off in every wallet (#27)   |
| ไม่ใช้ / Off (Not used) | `unusedCategoryIds`, `isUnusedIn`, `unusedIn` | A category off in one wallet (#27)     |
| เก็บถาวร / Archived    | `isArchived`                                  | A wallet only; still in the total      |
| สไตล์ / Style          | `style`, `StyleId`, `data-style`, `tpn-style` | Classic or Liquid Glass (#29)          |

Never use `profile` for a book. Until 2026-11 books were called profiles, so the migrations that
shipped before then (`api/drizzle/0006_profiles.sql`, device steps 1–15) still say `profiles`;
`0021_rename_profile_to_book` and device step 16 renamed them.

Never use `hidden` for a category off in one wallet, nor `archived` for a category. Until #27
(2026-12) a category was archived and a wallet listed `hiddenCategoryIds`;
`0024_archive_cleanup` and device step 17 renamed them.

## Git

Branch names, commits, PRs and what an AI agent may do: [`CONTRIBUTING.md`](CONTRIBUTING.md).
In short: every change goes on its own branch from `develop` and through a PR into `develop`,
never straight onto `develop` or `main`.

- **Local sessions** (VS Code / terminal on the owner's PC): create the branch before the first
  edit, commit after the owner's OK, don't push; hand over a PR title and description.
- **Remote sessions** (Claude Code on the web/mobile app, or `@claude` in a GitHub issue/PR): the
  same, then push and open the PR into `develop`.
