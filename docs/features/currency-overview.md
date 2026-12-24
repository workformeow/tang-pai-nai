# Currency overview (#24)

> Status: **Built** (web only). Owner's choices on mock-up
> [`mockups/currency-overview.html`](mockups/currency-overview.html), round 1 (2026-11): way in
> **E1**, layout **P1**. It is option C of `mockups/report-currency.html`, left out of the
> Reports tab in #23 ([report.md](report.md) Q6).

## Purpose

A book with wallets in several currencies (a trip abroad, a foreign account) can see every
currency of one period on one screen: what came in, what went out, the net and the end
balance of each. The Reports tab shows one currency at a time; this page, **ภาพรวม** /
**Overview**, is the side-by-side view under it.

## Out of scope

- Adding currencies together or converting them (ROADMAP → Backlog "FX / multi-currency
  reports"). Each row stays in its own currency.
- A breakdown by category or a trend per currency: the Reports tab has them for the chosen
  currency.
- Opening Reports on a currency from a row (owner: the page is a report of its own; ‹ goes back).

## Data model

None. Every figure is an aggregate over the local database, read like the Reports tab's
(report.md → Volume). Nothing is stored and there is no API.

## Business rules

1. **The scope is every counted wallet of the book**, whatever the wallet switcher chose:
   the same wallets as the tabs' "ทุกกระเป๋า" (out-of-total wallets left out, credit cards
   kept, archived wallets included for their money). The page says so ("ทุกกระเป๋าในสมุดนี้").
2. **The period is the one the Transactions and Reports tabs share** (unit, chosen period,
   custom range; report.md Q2): changing it here changes it there and the other way round.
3. One row per currency **with money moving in the period** (the Reports tab's currency chips),
   in the book's wallet order (currency rule 6). A period with none shows the empty state.
4. Each row: flag + code; income and expense (signed, without the symbol); the net with the
   currency's symbol, `+` above zero; the number of open counted wallets in that currency
   (hidden at 0); the end balances (report.md rule 9: ยอดรวม, and หลังหักหนี้บัตร with card debt). Each amount uses its currency's digits.
5. The figures are the Reports tab's for the same period with "ทุกกระเป๋า" (report.md rules 1,
   9, 11): `excludeFromReport` rows out of income and expense but in the balance, transfers and
   debts never income or expense.
6. **The way in shows only while the book's counted wallets hold more than one currency.**
7. A shared book in use doesn't show it, as with every report page (sharing.md: the Reports
   . The Reports tag filter ([tag.md](tag.md) rule 9) applies here too, with the same chip on
   top; the end balance hides while it is on.

## Endpoints

None.

## Web screens

- **Way in**: **ทุกสกุล ›** at the end of the Reports tab's currency chips, so it shows when the
  period has more than one currency and rule 6 holds (until 2026-12 E1, a row ภาพรวม in the
  Reports tab's ⋮ menu, which is gone).
- **The page** `/reports/currencies` (`features/reports/pages/report-currencies-page`, a page in
  the Reports tab with ‹):
  - header: ‹ and the title ภาพรวม;
  - the period chips with the unit button at their end, and the sideways swipe, as on the Reports
    tab (กำหนดเอง opens the shell's range sheet);
  - a muted pill "ทุกกระเป๋าในสมุดนี้" (rule 1);
  - **P1**, one card listing the currencies (rule 3), one row each (rule 4): flag + code and a
    small "n กระเป๋า" on the left, the net large on the right; under them income · expense in the
    money colours on a line of its own (2026-12: beside the net it was cut); then "ยอดรวม …" and
    "หลังหักหนี้บัตร …". Rows aren't buttons.

## Interactions

- Reads `ReportService` (`overview()`, `allWalletIds()`, `walletCounts()`, `manyCurrencies()`)
  next to the Reports tab's own signals; the period signals are shared.
- `formatMoney(…, signed)` (`@/shared/utils`) writes the signed net.

## Decisions

**Decided while building** (owner, 2026-11-17): the name is **ภาพรวม** / **Overview**, not
"ภาพรวมทุกสกุล"; a currency with no money moving in the period has no row; "n กระเป๋า" counts
open wallets only.
