# Feature docs

One file per feature: **what it does and the rules it enforces**, in plain language, so a human or an
AI can understand a feature without reading its code. These docs are the shared spec for both
`api/` and `web/`.

| Feature                    | Doc                                          |
| -------------------------- | -------------------------------------------- |
| Auth                       | [auth.md](auth.md)                           |
| Currency                   | [currency.md](currency.md)                   |
| Book                       | [book.md](book.md)                           |
| Wallet                     | [wallet.md](wallet.md)                       |
| Category                   | [category.md](category.md)                   |
| Transaction                | [transaction.md](transaction.md)             |
| Transfer                   | [transfer.md](transfer.md)                   |
| Report                     | [report.md](report.md)                       |
| Recurring                  | [recurring.md](recurring.md)                 |
| Debt / loan                | [debt.md](debt.md)                           |
| Event / trip               | [event.md](event.md)                         |
| Tag                        | [tag.md](tag.md)                             |
| Excel export               | [export.md](export.md)                       |
| Family sharing             | [sharing.md](sharing.md)                     |
| Book link                  | [book-link.md](book-link.md)                 |
| Credit card                | [credit-card.md](credit-card.md)             |
| Offline & sync             | [offline-sync.md](offline-sync.md)           |
| Install (PWA)              | [install.md](install.md)                     |
| Loading                    | [loading.md](loading.md)                     |
| Live sync                  | [live-sync.md](live-sync.md)                 |
| Shared activity            | [shared-activity.md](shared-activity.md)     |
| Privacy & account deletion | [privacy.md](privacy.md)                     |
| Currency overview          | [currency-overview.md](currency-overview.md) |
| Demo                       | [demo.md](demo.md)                           |
| Style (Liquid Glass)       | [style.md](style.md)                         |

Whether a feature is built, the order of work and project-wide decisions live in
[`../../ROADMAP.md`](../../ROADMAP.md) (Status), not here.

## What goes where

| File                                | Answers                                            |
| ----------------------------------- | -------------------------------------------------- |
| `ROADMAP.md` (repo root)            | What we build, in what order, decisions locked     |
| `docs/history.md`                   | How each feature was built and what was decided    |
| `docs/features/<feature>.md` (this) | What a feature does: data, rules, endpoints, flows |
| `api/AGENTS.md`, `web/AGENTS.md`    | How to write the code                              |
| `api/src/features/docs/spec/`       | Exact request/response shapes                      |
| `docs/features/mockups/`            | Design choices as they were offered, one template  |

Don't repeat another file's content; link to it instead, because duplicates drift.

## Workflow

1. **Before coding**, agree with the owner on what the feature does:
   - no doc yet: draft it here with the template below (`Status: Spec`), then make a mock-up in
     `mockups/` from its `_template.html` if it has a screen; code starts when both are OK;
   - it has a doc: read it, then agree on the change in chat or on a mock-up.
2. Build it (API first, then web) in rounds of code and i18n only, until the owner has tested it and
   says OK. The doc waits.
3. **Then** update the doc to match what was built (`Status: Built`), with `ROADMAP.md` and
   `docs/history.md`, as the `docs` commit of the same PR (root `CLAUDE.md` → Working rules,
   `CONTRIBUTING.md` → Commits).
4. If the doc and the code disagree, the code wins, so fix the doc.

## Template

Keep it short, roughly one or two screens. Use the sections that apply and skip the rest.

```md
# <Feature>

> Status: Spec | Built — code in `src/features/<feature>/`

## Purpose

What it does, for whom. One paragraph.

## Out of scope

What it deliberately does not do (and where that lives instead, if anywhere).

## Data model

Tables, key fields, relations. Point to the Drizzle schema file instead of pasting it.

## Business rules

Numbered, testable statements ("A wallet's currency can't change once it has transactions").

## Endpoints

| Method | Path | Auth | What |
| ------ | ---- | ---- | ---- |

Shapes live in OpenAPI — list routes and their purpose only.

## Web screens

Which screens/sheets the web app needs, and how they behave on a phone.

## Interactions

What other features read from / write to this one.

## Decisions

What the owner settled, dated (Q1, Q2, … when the rules above cite them).

## Open questions

Undecided points, with a proposal. Once settled, they move to Decisions.
```
