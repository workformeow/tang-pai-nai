# Git workflow

> Branch, commit and PR rules for Tang Pai Nai (owner, 2026-12-23). They apply to everyone, AI
> agents included. What to build and how is in [`ROADMAP.md`](ROADMAP.md) and the root
> [`CLAUDE.md`](CLAUDE.md); this file is only about git.

## Main branches

| Branch    | What it is                       | Deploys to                                   |
| --------- | -------------------------------- | -------------------------------------------- |
| `develop` | merged work, waiting to be tried | **staging** on Vercel ([deploy](docs/deploy.md)) |
| `main`    | the released version             | production (later)                           |

- **Never commit to `develop` or `main` directly.** Every change goes on its own branch and
  through a PR into `develop`.
- `main` only receives merges from `develop`, done by the owner.

## Branch names

```text
<type>/<area>-<short-description>
```

- `<type>`: from the table below.
- `<area>`: `api` or `web` when the change is in one app; left out when it is docs only or
  touches both.
- `<short-description>`: English, lowercase, `-` between words, about five words at most.
- No running number: the GitHub PR number (#91) is the change's id.

Examples: `feat/web-xlsx-export`, `fix/web-button-submit`, `feat/api-tags`, `docs/contributing`.

| Type       | Use when                                                   |
| ---------- | ---------------------------------------------------------- |
| `feat`     | adding something the user can see or do                    |
| `fix`      | fixing a bug                                               |
| `refactor` | changing code without changing behavior                    |
| `perf`     | making it faster or lighter                                |
| `test`     | adding or fixing tests only                                |
| `docs`     | documentation only                                         |
| `style`    | formatting, import order (no logic change)                 |
| `chore`    | upkeep: dependencies, config, scripts                      |
| `build`    | build system or packaging                                  |
| `ci`       | GitHub Actions (`.github/workflows/`)                      |
| `revert`   | reverting an earlier commit                                |

## Commits

[Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<scope>): <summary>

- <what changed and why, one bullet each>
```

- `scope` is the feature or area, prefixed `api/` or `web/` when it helps: `feat(web/wallet)`,
  `fix(api/sync)`, `docs(export)`.
- The summary is English, imperative, no trailing period, at most 72 characters.
- The body is bullets saying _why_, not a list of files.
- One logical change per commit. A feature usually lands as three: `feat` (code and i18n), then
  `test`, then `docs` (spec, `ROADMAP.md`, `docs/history.md`), matching the owner's order:
  code until it's OK, then tests and docs ([`CLAUDE.md`](CLAUDE.md) → Working rules).
- Each app's checks pass before the last commit of a branch: `npm run fix`, `npm run typecheck`,
  `npm test`, and in `web/` also `npm run build`.

## Pull requests

- **Base**: `develop`. Never a PR into `main`.
- **Title**: like a commit, `<type>(<scope>): <summary>`.
- **Description**: what, why, how it was tested, what wasn't, and any step someone must take
  after the merge. Size it to the change: a one-line fix gets a few lines, a feature gets every
  section.

  ```md
  ## What
  <the change by area: api / web / docs; one bullet each>

  ## Why
  <the owner's reason or the bug it fixes, one or two lines>

  ## Tested
  - `npm run fix`, `npm run typecheck`, `npm test`, `npm run build` pass (<app>; test counts)
  - <checked by hand: browser at 375 × 812, light and dark, Thai and English, the Demo>
  - Not checked: <e.g. a real phone on staging>

  ## After merge (staging)
  <in order, e.g. a migration or a new Vercel env var (docs/deploy.md); or "nothing">

  ## Not done
  <left for later, and where it is written down (ROADMAP → Backlog)>
  ```

- **Merge** with "Create a merge commit", so the `feat` / `test` / `docs` commits stay readable
  in `develop`. Delete the branch after the merge.

## AI agents (Claude)

- Follow the root [`CLAUDE.md`](CLAUDE.md): during a change only code and i18n are edited and
  shown, round by round; tests, docs, the checks and the commits come once the owner says OK.
- **Local sessions** (VS Code / terminal on the owner's PC): at the start of a task, create the
  branch from the latest `develop` (`git switch develop`, `git pull`, `git switch -c <branch>`),
  before the first edit. Commit after the owner's OK, in the slices above. **Don't push or open
  PRs**: the owner does. End the report with a PR title and description ready to copy.
- **Remote sessions** (Claude Code on the web or the mobile app, `@claude` in an issue or PR):
  the task itself is the request to deliver. Same branch rules, then push and open the PR into
  `develop`.
- Commits end with a `Co-Authored-By` line and PR descriptions with a short "Generated with
  Claude Code" footer. Never a Claude session link (`https://claude.ai/code/session_…`).
