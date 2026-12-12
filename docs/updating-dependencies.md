# Updating dependencies

`api/` and `web/` have their own `package.json` and lock file: update one app at a time, from
its folder. Based on the guide in `node-express-ts-starter`.

## Setup (once)

```bash
npm i -g npm-check-updates
```

## Steps

**1. Start clean**

```bash
git status
cd api   # or: cd web
```

**2. See what's outdated**

```bash
ncu
```

Read-only. Lists updates grouped by Patch / Minor / Major.

**3. Pick what to update**

```bash
ncu -i --interactiveSelect minor
```

Opens a checklist and writes your picks to `package.json`.

| `--interactiveSelect` | Pre-selected               |
| --------------------- | -------------------------- |
| `none`                | nothing                    |
| `patch`               | patch only                 |
| `minor`               | patch + minor (safe start) |
| `all`                 | everything, incl. major    |
| `auto`                | default behavior           |

In `web/`, leave `@angular/*` and `@angular-devkit/*` out of `ncu`: update them with
`npx ng update @angular/core @angular/cli`, which also runs their migrations.

**4. Install**

```bash
npm install
```

Updates `package-lock.json`. Don't delete the lock file or `node_modules`.

**5. Verify**

| App    | Checks                                                          | Then open                         |
| ------ | --------------------------------------------------------------- | --------------------------------- |
| `api/` | `npm run fix`, `npm run check`                                  | `npm run dev`: `/health`, `/docs` |
| `web/` | `npm run fix`, `npm run typecheck`, `npm test`, `npm run build` | `npm start` with the API running  |

**6. Commit**

One commit per app, e.g.:

```bash
git add api/package.json api/package-lock.json
git commit -m "chore(api/deps): update dependencies"
```

## Versions

| Type  | Example           | Risk                            |
| ----- | ----------------- | ------------------------------- |
| Patch | `5.2.1 → 5.2.2`   | Low — bug fixes                 |
| Minor | `5.2.1 → 5.3.0`   | Low — new features              |
| Major | `5.x → 6.0.0`     | High — breaking changes         |
| `0.x` | `0.10.1 → 0.10.9` | High — unstable, treat as major |

Update majors one at a time and read their changelog first.

## If it breaks

```bash
git checkout package.json package-lock.json
npm install
```

Then update in smaller batches to find the culprit.

- `ERESOLVE` on install means a peer dependency conflict. Check with
  `npm view <package> peerDependencies`.
- Never use `--force` or `--legacy-peer-deps`: it hides the error until runtime.

## Watch list

- `typescript` (pinned with `~` in both apps) — wait until `typescript-eslint` supports the new
  version, and in `web/` until Angular does (`@angular/compiler-cli` names the range it takes).
- spartan (`@spartan-ng/*`) — the helm files in `web/src/app/shared/ui` are generated: when the
  CLI's output changes, regenerate them with `npx ng g @spartan-ng/cli:ui <name>` (remove the
  name's path from `web/tsconfig.json` first) and run its migrations, never edit them by hand.
- `drizzle-orm` / `drizzle-kit` (`0.x`) — update together; run `npm run db:generate` after and
  check that it creates no migration.
- Node — `.nvmrc`, `api/Dockerfile`, `web/Dockerfile` and both `package.json` `engines` move
  together.
- nginx (`web/Dockerfile`) — the current stable line (even minor, `stable-alpine` on Docker Hub),
  written as `nginx:1.<minor>-alpine`.
