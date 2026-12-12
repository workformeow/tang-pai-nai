# Tang Pai Nai (ตังค์ไปไหน)

Personal income / expense tracker for the family, inspired by Money Lover. It's an installable
mobile-first PWA backed by a small REST API.

| Folder                            | What                                                     |
| --------------------------------- | -------------------------------------------------------- |
| [`api/`](api)                     | REST API: Express 5, TypeScript, Drizzle, SQLite / Turso |
| [`web/`](web)                     | PWA: Angular 22, Tailwind v4, spartan/ui                 |
| [`docs/features/`](docs/features) | Feature specs shared by both apps                        |
| [`ROADMAP.md`](ROADMAP.md)        | What's built, what's next, locked decisions              |

Each app is independent. It has its own `package.json`, is deployed as its own Vercel project, and
has its own CI workflow.

## Run locally

Use Node 26.13.1 or a later 26 (`.nvmrc`; older builds miss the November 2026 security fixes). Run every npm command inside `api/` or `web/` (there is no root
`package.json`).

First time, set up the API and its local database:

```bash
cd api
npm install
cp .env.example .env   # local settings that work as is
npm run db:migrate  # creates data/local.db and applies every migration in drizzle/
```

`npm run db:migrate` is required: without it the API starts with no tables. The migrations are
committed, so you don't run `npm run db:generate` (only after changing a schema in
`api/src/core/database/schema/`). `npm run db:seed` is optional: the currencies come from a
migration and every other row is made in the app (sign in, create a book and a wallet).

Then run both apps, each in its own terminal:

```bash
cd api && npm run dev   # http://localhost:3000
cd web && npm install && npm start   # http://localhost:4200
```

Open the web app at `http://localhost:4200`. It reaches the API through the dev proxy at
`/api/*` (`web/proxy.conf.json`), so both must be running. With `EMAIL_PROVIDER="console"` (the
default) the sign-in code is printed in the API's terminal instead of being emailed.

After pulling new commits, run `npm install` and `npm run db:migrate` in `api/` again when
`api/drizzle/` changed.

## Run in Docker

`docker-compose.yml` at the repo root builds both apps the way they ship (the API compiled, the
web app's production build behind nginx, which forwards `/api/*` like `web/middleware.js` does on
Vercel) and runs them together. No npm and no Node needed on the PC, only Docker. Use it to try
the app as a whole before a deploy.

It opens at `http://localhost:8080`, and the API reads `api/.env`, the same file `npm run dev`
uses (without Node, copy `api/.env.example` to `api/.env` by hand). With the local values it
keeps its **own SQLite database in a Docker volume** (test users only).

```bash
docker compose up --build -d    # build and start in the background
docker compose logs -f api      # follow the API log (sign-in codes show here)
docker compose down             # stop (the database stays)
docker compose down -v          # stop and delete the database
```

Rebuild with `--build` after pulling or changing code.

### Staging's keys in `api/.env`

To run this PC's code against **staging's real services** (Turso, Resend, Turnstile), put
staging's values in `api/.env` (they live in the password manager and in Vercel's Preview
environment; never production's); [`docs/env.md`](docs/env.md) says what goes where. Copy
`api/.env.example` back to return to local settings. `api/.env` is gitignored and never copied
into an image.

- Migrations run every time the API container starts, so with staging's values that **migrates
  the staging database**.
- Production mode refuses the `console` providers and the example secrets: staging's values set
  `EMAIL_PROVIDER="smtp"`, `SMS_PROVIDER="disabled"` and their own `JWT_SECRET` / `OTP_PEPPER`
  (`docker compose logs api` says what is missing).
- Compose sets `WEB_ORIGIN` and `BASE_URL` to `localhost:8080` itself, so links in the mails open
  the local copy. The staging Turnstile widget needs `localhost` among its hostnames for this.
- Until a domain is verified in Resend, `EMAIL_FROM="onboarding@resend.dev"` sends only to the
  address of your own Resend account.

## Deploy

Both apps run on Vercel (two projects from this repo, Root Directory `api` / `web`), with Turso as
the database and Resend for sign-in emails. Staging is `develop`, production is `main`. The
dashboard steps and every environment variable are in [`docs/deploy.md`](docs/deploy.md).
