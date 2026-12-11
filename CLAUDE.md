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
- Build a feature as a vertical slice: spec in `docs/features/` → API → web → update `ROADMAP.md`
  and `docs/history.md` (details in ROADMAP → "How we build a feature").
- **Edit until the owner says OK, then finish** (owner's rule, 2026-11): during a change, touch only
  the code and the i18n files, show the result and wait. Specs, `docs/features/*`, `ROADMAP.md`,
  `docs/history.md`, the checks below and the commit / PR come once, after the owner says the
  change is stable or OK, so they aren't rewritten and re-run each time the behavior moves. At the
  end of each round, list what will need updating and ask. This applies to the first round of a
  new fix too.
- Before calling a change done, run that app's checks: `npm run fix`, `npm run typecheck`,
  `npm test`, and in `web/` also `npm run build`. CI (`.github/workflows/api.yml` / `web.yml`) runs
  the same checks, and `e2e.yml` runs the web's end-to-end tests against the API
  (`web/tests/README.md`).
- Reply to the user in Thai. Code, comments, commit messages and docs are in English. User-facing
  UI text exists in Thai (default) and English, as translation keys in `web/src/app/core/i18n/`
  (`web/AGENTS.md` → UI text).

## Naming

Owner's rule (2026-11): one name per thing, the same in the UI, the code, the API and the docs.

| UI (TH / EN)            | Code, API, database                           | What it is                             |
| ----------------------- | --------------------------------------------- | -------------------------------------- |
| สมุด / Book             | `book`, `books`, `bookId`, `BookService`      | A set of wallets and categories (#6.1) |
| โปรไฟล์ / Profile       | `user`, `AuthUser`, `UserProfile`, `/auth/me` | The person: display name, email        |
| ซ่อน / Hidden           | `isHidden`, `setHidden`, `hiddenBy`           | A category off in every wallet (#27)   |
| ไม่ใช้ / Off (Not used) | `unusedCategoryIds`, `isUnusedIn`, `unusedIn` | A category off in one wallet (#27)     |
| เก็บถาวร / Archived     | `isArchived`                                  | A wallet only; still in the total      |
| สไตล์ / Style           | `style`, `StyleId`, `data-style`, `tpn-style` | Classic or Liquid Glass (#29)          |

Never use `profile` for a book. Until 2026-11 books were called profiles, so the migrations that
shipped before then (`api/drizzle/0006_profiles.sql`, device steps 1–15) still say `profiles`;
`0021_rename_profile_to_book` and device step 16 renamed them.

Never use `hidden` for a category off in one wallet, nor `archived` for a category. Until #27
(2026-12) a category was archived and a wallet listed `hiddenCategoryIds`;
`0024_archive_cleanup` and device step 17 renamed them.

## Git

Branches: **`develop`** is the working branch, and every change lands there first. **`main`** is
the released branch. It only receives merges from `develop`, done by the owner.

- **Remote sessions** (Claude Code on the web/mobile app, or `@claude` in a GitHub issue/PR): the
  task itself is the request to deliver. Start from the latest `develop`
  (`git fetch && git checkout develop && git pull` if the session started elsewhere), create a
  branch from it, commit in small Conventional-Commit slices, push, and open a PR **into `develop`**
  describing what changed and how it was verified. Never push to `develop` or `main` directly, and
  never open a PR into `main`.
- **Local sessions** (VS Code / terminal on the owner's PC): don't commit or push unless asked; suggest
  a commit message instead (`api/AGENTS.md` §10).
- Commit format: `<type>(<scope>): <summary>` with a bullet body. Scope is the feature or area, and
  is prefixed `api`/`web` when it helps, e.g. `feat(web/wallet): ...`.
