# Transaction

> Status: **Built** (8.1 the table, the form and the Transactions tab; 8.2 quick amounts, "ใช้บ่อย",
> copy, save and add another). API: `api/src/features/transaction/` (sync handler only). Web:
> `core/transaction` (`TransactionService`, `period.ts`), `layout/transactions-header`,
> `sheets/transaction-sheet`, `sheets/view-wallet-sheet`,
> `shared/components/period/custom-range-sheet`, `features/transactions` (the Transactions tab).

## Purpose

The core of the app: record money in or out of a wallet, against a category, on a date. The
Transactions tab (home) lists the current book's transactions grouped by day for one month,
with the month's income, expense and net, like Money Lover's "Transactions" tab. Adding one takes
a few taps from the centre ➕.

## Out of scope

- Transfers between wallets ([transfer.md](transfer.md), #9: their own table, shown in this
  list), debt / loan ([debt.md](debt.md), #13: its own pages; a counted row of a debt, such
  as an instalment or interest, is an ordinary transaction with `debtId`; Money Lover's third
  tab "หนี้สิน/เงินกู้" is not in the form).
- Recurring rules ([recurring.md](recurring.md), #12: a rule records its occurrences as
  ordinary transactions with `recurringId`), events / trips (#14), attachments and receipt photos, the AI / chat
  entry of the reference app (backlog).
- Search and filter beyond month + wallet: dropped at the start of #15 (owner); the Excel export is in
  Account ([export.md](export.md)).

## Data model

`api/src/core/database/schema/transaction.ts`

- **transactions** (synced, like `categories`): `id` (UUIDv7 from the device), `userId` (the
  **wallet's owner**, also for a row an editor added), `bookId` (FK books,
  cascade), `walletId` (FK wallets, cascade), `categoryId` (FK categories, cascade), `amount`
  (integer, minor units, **always > 0**), `occurredOn` (`YYYY-MM-DD`, the device's local date),
  `note` (≤ 500 characters, `''` when empty), `excludeFromReport` (default `false`), `addedBy`
  (16.2: the editor who added it, set by the server; `null` = the owner), plus the
  sync columns (`createdAt`, `updatedAt`, `deletedAt?`, `changeSeq`, `updatedBy`; see
  [offline-sync.md](offline-sync.md)).
- Server indexes: (`userId`, `changeSeq`), (`changeSeq`), (`walletId`), (`categoryId`),
  (`bookId`). The server never lists transactions by month (devices do), so it needs only the
  sync and FK indexes.
- `bookId` is stored although the wallet already implies it, so `BOOK_CHILD_TABLES`, the
  book sweep and the monthly query work on the table alone; it always equals the wallet's and
  the category's `bookId` (rule 1).
- The cascades only matter when the server purges a parent's 90-day-old tombstone: a live
  transaction never points at a tombstone for long (rules 9–10).
- **The device** keeps `transactions` (snake_case, local schema step 8, a `SYNC_TABLES` entry,
  listed in `BOOK_CHILD_TABLES`) with local indexes for the screens (Volume below):
  (`book_id`, `occurred_on`), (`wallet_id`), (`category_id`).

The **sign isn't stored**: income or expense comes from the category's `type`, so changing the
category may flip it. The **currency** comes from the wallet. Balances and totals are computed,
never stored (ROADMAP → Money & data).

## Business rules

1. **Own data, synced.** Transactions are scoped to the owner (another user's id is `ID_TAKEN`
   on push, never visible on pull). There is no REST endpoint: the web app writes them locally
   and they travel through `/sync/push` and `/sync/pull` as table `transactions`. **Server check**
   (`CONFLICT`, the message tells the device what to fix) for a live row:
   - `bookId` is one of the owner's live books, and a transaction never moves to another
     book;
   - `walletId` is the owner's live wallet of that book;
   - `categoryId` is the owner's live category of that book.
2. **Archived wallet or hidden category** (decided at the start of #8; categories are hidden,
   not archived, since #27): both mean "not in use", so the pickers offer only open wallets and
   shown categories the wallet uses when adding or **changing to** one; an edit may keep the
   archived wallet or hidden category the row already has. The server doesn't refuse either, so
   an expense added offline isn't bounced because another device archived its wallet meanwhile;
   it shows in the archived wallet's history.
3. `amount` is an integer from 1 to 10¹⁵ in minor units. The form takes major units on its
   number keypad (digits, `.`, `000`, quick amounts; no operators, owner 2026-11) and reads
   them as an exact number of the currency's `minorUnit` (`parseMajor`, no floats).
4. `occurredOn` is a real calendar date (`YYYY-MM-DD`), from 2000-01-01 to at most one year after
   today. The form starts on **today** (the device's local date). Server check: the shape, a real
   date, and not after the server's today + 1 year + 1 day (time zones).
5. **Currency**: moving a transaction to a wallet with **another currency** is refused (the
   amount would be meaningless): the form's wallet picker offers only wallets of the row's
   currency when editing, and the server checks it (the stored row's wallet currency vs the new
   one). While only THB is active this never shows.
6. `note`: up to 500 characters after trimming; empty is `''`.
7. **Delete** is a tombstone, acting at once with **undo** in the toast (DESIGN.md §6; an upsert
   of the tombstone the device has seen restores it, offline-sync rule 12). Screens read
   `deleted_at IS NULL` only.
8. **Edit** can change every field except `bookId` (rule 1). Two devices editing the same row:
   the later edit wins the whole row, delete beats edit, the loser gets a notice (offline-sync
   rule 12).
9. **Book delete** tombstones the book's transactions in the same local write
   (`BOOK_CHILD_TABLES`, book rule 8), and the confirm counts them ("ธุรกรรม n รายการ").
   A device that pulls a book tombstone tombstones its live transactions of that book
   (wallet rule 11's sweep). A refused book create (made offline) refuses its transactions
   too: they are grouped under the book's one sync-sheet item ("ธุรกรรม n รายการ") and go
   again with it when it is fixed (category rule 12; the outbox keeps them after their wallet).
10. **Wallets and categories with transactions** (wallet rules 4 and 6, category rules 4–6):
    - A wallet with live transactions can't change its **currency** (device + server check) and
      can't be **deleted**, only archived (device; deletes run no check, offline-sync rule 10).
    - A category with live transactions can't change its **type** (device + server check) and
      can't be **deleted**, only archived (device). Moving it under another parent of the same
      type keeps its transactions (they point at it by id).
    - **A device that pulls a wallet or category tombstone tombstones its live transactions of
      it** (decided at the start of #8), like the book sweep. This only happens in a race (device A deletes
      a wallet it sees as empty while offline device B adds to it, and B's add reaches the
      server first). The other order is already safe: B's add arrives after the tombstone, the
      check refuses it (rule 1) and B fixes it by picking another wallet.
    - **A merged category** (7.3, category rule 15) is the exception: its tombstone carries
      `mergedIntoId`, and its transactions follow it to the target instead of being deleted
      (the server moves them; a late push to it is moved, not refused).
    - Archiving a wallet or category changes nothing for its transactions: they stay in the list,
      the totals and the balance.
11. **Month summary** for a month and a set of wallets: `income` = Σ amount of income-type rows,
    `expense` = Σ amount of expense-type rows, `net` = income − expense, `cardExpense` = the
    part of `expense` from credit cards (credit-card.md rule 10). All of them leave out
    `excludeFromReport` rows and are **one line per currency** when the wallets span several.
    **All wallets** ("ทุกกระเป๋า", decided at the start of #8) = the book's wallets **without**
    `excludeFromTotal`, and credit cards ([credit-card.md](credit-card.md) rule 2), archived
    ones included (their history stays, wallet rule 6); any other wallet excluded from the total
    is seen by choosing it in the wallet switcher.
12. **Wallet balance** = `initialBalance` + Σ income − Σ expense of all its live transactions,
    `excludeFromReport` ones included, − transfers out + transfers in (transfer rule 6).
13. **Order**: `occurredOn` desc, then `createdAt` desc, then `id` desc. There is no time of day
    (decided at the start of #8, like Money Lover): rows show under the day the user chose, and
    within a day the one recorded last is on top. `createdAt` is a sync column every row has
    anyway, so nothing extra is stored, and changing a row's date keeps its place among that
    day's rows by when it was recorded.
14. Transactions are written offline like everything else. Only a device whose browser storage refused the local database (offline-sync rule 1) adds, edits and
    deletes them only while online and the server answers, as for categories.

## Volume

A family using the app daily reaches **tens of thousands of rows** over a few years (20 a day ≈
7,000 a year). The device must stay instant with that:

- The local database is in memory, so reads are fast, but every screen query goes through an
  index: the month list and summary use (`book_id`, `occurred_on`) with
  `occurred_on BETWEEN first AND last`; balances use (`wallet_id`); "has transactions" uses
  `EXISTS` on (`wallet_id`) / (`category_id`).
- Balances for all wallets come from **one** aggregate query (`GROUP BY wallet_id`, joined to
  `categories.type`), not one query per wallet; the month summary is one aggregate too. The month
  list reads only that month's rows.
- Signals recompute these on each local write and pull (the existing pattern); no screen loads
  every transaction into memory.
- A long period ("ทั้งหมด", a year) is **drawn 100 rows at a time**; more come as the end of
  the list scrolls near (the totals and the summary still cover the whole period).
- The first pull of a big account is 500 rows a page (offline-sync rule 9), so 20,000 rows are 40
  requests on a new device, done once.
- **Checked in 8.1** with 20,000 rows over 3 years (Playwright, `npm run build`): the first pull
  ≈ 5.5 s, switching month ≈ 0.17 s, "ทั้งหมด" ≈ 0.8 s (it froze for 12 s before the 100-row
  pages), a save shows in the list in ≈ 0.2 s. **Again in #10** (after the transfers): switching
  month ≈ 0.10 s, "ทั้งหมด" ≈ 0.47 s, the next 100 rows ≈ 0.08 s.

## Endpoints

None of its own. Rows travel through the sync endpoints as table `transactions` (OpenAPI
`SyncTransactionRow`):

| Method | Path         | Auth   | What                                              |
| ------ | ------------ | ------ | ------------------------------------------------- |
| GET    | `/sync/pull` | Bearer | `transactions` rows with the other synced rows    |
| POST   | `/sync/push` | Bearer | upsert / delete ops on `transactions` (rules 1–6) |

The device pushes a transaction after the wallet and category it points at (outbox order).
Online `GET`s for members of shared wallets arrive with #16.

## Web screens

Glossary: ธุรกรรม / Transaction, รายรับ / รายจ่าย, คงเหลือ (summary), ยอดเงิน (wallet) ([thai-style.md](../thai-style.md)).

- **Transactions tab** (home; owner's choices in #8 from mock-ups, Money Lover style; DESIGN.md
  §2 and §5):
  - header: the book switcher left (a glass capsule, icon and ▾; opens the switch sheet), the **wallet switcher** in the
    very centre (a pill; "ทุกกระเป๋า" or one wallet, opening a sheet with the total, the open
    wallets with their balances and the archived ones folded; adding a wallet is Account ›
    กระเป๋า's, since 2026-12),
    and right the **sync icon**
    (the pill in its icon form, on every tab since #9). There is no ⋮ menu since 2026-12
    ([mock-up](mockups/finance-tab.html)): transfers are in ➕ (transfer.md), debts, recurring
    rules, events and activity on the Finance tab (wallet.md), the unit beside the period tabs;
  - the balance large (ยอดรวม of rule 11's wallets, or the chosen wallet's ยอดเงิน); with
    several currencies the first stays large and each other one is a small `bg-muted` chip
    under it, its flag then the amount (owner, 2026-12, mock-up `design-polish-2.html` §1);
  - the **unit button** (a calendar, "ดูตาม") fixed at the right end of the period tabs: day /
    week / month (default) / quarter / year / all / custom range, the last in a sheet with two
    dates (`shared/components/period`, the same on the Reports pages);
  - **period tabs** as chips that follow the unit, oldest first back to the oldest row, the
    current one in view: `09/2026 · เดือนที่แล้ว · เดือนนี้ · อนาคต` (only the month view has
    อนาคต = rows after this month), `31/10/2026 · เมื่อวาน · วันนี้`, `19/10 – 25/10/2026 ·
สัปดาห์ที่แล้ว · สัปดาห์นี้`, `Q2 2026 …`, `2024 · ปีที่แล้ว · ปีนี้`; a sideways swipe over the list
    moves period. Only the chosen period's rows show. The chosen period is the Reports tab's
    too (one `PeriodService`, report.md Q2): a period chosen on either tab is the other's;
  - the summary card: รายรับ top left, รายจ่าย top right, สุทธิ under รายจ่าย (signed); under
    รายรับ, on "ทุกกระเป๋า" while both kinds were spent, how the expense was paid: เงินสด / โอน
    and บัตรเครดิต (credit-card.md rule 10), small and muted, the amounts aligned. More than one
    currency: **one table**, a row per currency (flag + code · รายรับ · รายจ่าย · สุทธิ), no
    chips and no link to Reports (owner, 2026-11, mock-up `summary-period.html` A: five stacked
    cards pushed the list off the screen, and chips over the summary read as a filter of the
    list; the Reports tab is one tap away). Look (moved from DESIGN.md, 2026-12-12): the
    payment lines `text-xs`, muted, regular weight, in a three-column grid so the amounts
    align; สุทธิ semibold; a credit card shows as a small chip in the card's own colour with a
    white card glyph, the word staying in a text colour;
  - a card per day, newest first: the date large (`02`), วันนี้ / เมื่อวาน / the weekday over
    the month and year (ค.ศ.), the day's net right; rows: the category badge (with the wallet's
    20px badge on its corner on "ทุกกระเป๋า" only, a rounded square for a credit card,
    credit-card.md rule 10), the category name (a transfer: two rows,
    transfer.md → Web screens), the user's note under it
    (nothing when empty), "รอ sync" as a small cloud line, the signed amount right in income /
    expense colour without the currency symbol (it comes back when the rows mix currencies);
  - an empty period says so with "เพิ่มธุรกรรม". The chosen wallet and unit are remembered per
    book on the device; the chosen period starts on the current one, and the current one (or
    "อนาคต") moves on with the date while the app stays open. The first-wallet step stays (wallet rule 12).
- **Transaction form** (the ➕ opens it to add, a row opens it to edit; owner's choices in #8
  from the Money Lover screenshot and mock-ups; no debt tab, no photo / chat buttons):
  - header: X left, "เพิ่มธุรกรรม" / "แก้ไขธุรกรรม" centred, delete (red, at once with undo)
    right when editing; on a plain add the [รับ/จ่าย | โอนเงิน] switch right, in the title's place
    (transfer.md → The form switch);
  - **no type tabs on the form** (owner, 2026-11, Money Lover style, to give the rows the
    space): the type is the category's. The category picker has the tabs รายจ่าย / รายรับ
    (`app-segmented-field`) above its list; choosing a category of the other type switches the
    transaction's type;
  - then **one card of rows told apart by icons, no labels above them** (screen-reader labels
    stay): wallet (opens a picker view; starts on the wallet the tab shows, else the last one
    used here, else the first open one; editing offers only the row's currency), amount
    (`app-calc-amount-field`: the currency code and the number large, grouped in thousands for
    display, `8,500`, while the form holds `8500` (after #12)), category
    (opens the picker view: the chosen wallet's open, non-hidden categories of the type,
    children in their parent's tinted panel; a type with none left says so and opens the
    wallet's "หมวดหมู่ที่ใช้" over the form, category rule 13; switching type or wallet drops a
    category that no longer fits), note (opens its own view with a tall box and a 500 counter, the
    text focused so the keyboard is already up; the keyboard's return key reads "done" and
    goes back to the form, as does leaving the text; Shift + Enter still starts a line; ‹ keeps
    the text. In an own book the row is "บันทึกช่วยจำและแท็ก": the view holds a 4-line box and the
    tags, leaving the text no longer goes back, and the row shows the chosen tags; tag.md),
    date (‹ › a day, the middle opens the native date picker); the form ends there, so the
    keypad covers no row;
  - the trip (event.md), "ทำซ้ำ" and "ไม่รวมในรายงาน" folded under **เพิ่มเติม** (open by
    itself for a row that has a trip, a rule or the switch on);
  - the **number keypad** (`app-calc-keypad`) belongs to the amount row: it opens by itself
    when adding (not when editing) and on a tap on the amount, and closes on ✓ or when any
    other control of the form is used (a row, the date, เพิ่มเติม; 8.2); a
    hardware keyboard types into it (digits, `.`, Backspace, Enter / Esc to close). **Numbers
    only** (owner, 2026-11, after trying it on a phone): 7 8 9 ⌫ / 4 5 6 C / 1 2 3 ✓ /
    0 000 . in four rows; its top sits a little under the date row and the keys grow to fill
    the rest of the sheet, so it looks the same in the browser and the home-screen app (owner,
    2026-11; keys at least 44px, the keypad at most 460px tall); ✓ ("เสร็จ" to a screen reader) closes it, like a phone's number
    pad. It slides up as it opens and down as it closes (a fade under reduced motion). 8.1's calculator (÷ × − + and "=", from the Money Lover
    screenshot) read as a calculator, took most of the sheet so only the wallet and the amount
    showed, and its "=" beside "บันทึก" was easy to mistake for saving;
  - one main button "บันทึก" at the bottom; the keypad slides up **over** it (owner, 2026-11:
    one action at a time, ✓ then บันทึก, and the form never jumps), the row inert meanwhile.
    Errors: "ใส่จำนวนเงินที่มากกว่า 0", "เลือกหมวดหมู่ก่อน". Closing never asks: unsaved input goes with the sheet. When it can't write (a shared
    book offline, or an in-memory database) it shows the notice and a disabled save.
  - **Quick amounts** (8.2, owner's choices from a mock-up): a row of chips `20 · 50 · 100 · 500
· 1,000` (major units, Thai banknotes) at the top of the keypad's panel, shown only while
    the keypad is. A chip **adds** like counting notes and the amount shows the total at once:
    `500` then `100` reads `600` (8.2 appended `+100`, which needed the calculator). Money
    Lover has none, so
    Account › การแสดงผล has a switch "ปุ่มจำนวนเงินด่วน" (on by default, kept per device like
    the theme, not synced); off, only the keys show. They are Thai banknotes, so they show in
    a **THB wallet only** (#23, currency.md), in every sheet with the keypad (transaction,
    transfer, debt, debt entry). With a currency of 0 digits (JPY) the keypad's "." is off.
  - **Save and add another** (8.2, only when adding): an outline icon button beside "บันทึก"
    saves, keeps the sheet open with the same type, wallet, category, date and "เพิ่มเติม",
    clears the amount and the note, and opens the keypad again (for a pile of receipts).
  - **Copy** (8.2, editing): an icon in the header opens "เพิ่มธุรกรรม" holding the form's
    values with the date set to today (the row being edited is left as it was saved); an
    archived wallet or category falls back as when adding (rule 2).
  - The type (and so the picker's first tab) starts on the type of the last transaction added
    in this book on this device (8.2), else รายจ่าย; the picker opens on the form's type.
  - **Category picker**: above the tree, a row **"ใช้บ่อย"** of up to 4 categories (8.2): the
    type's categories with the most live transactions dated in the last 90 days, ties to the
    one recorded last, among those the picker offers (open, not hidden in the wallet). It is a
    shortcut only: the tree keeps the user's own order (the owner's question in 8.2: frequency
    never reorders the list, so the two don't fight), and the row is absent without history.
- **Wallet and category forms**: the currency is read-only with wallet rule 4's line once the
  wallet has transactions; the delete icon is disabled with a line ("…มีธุรกรรมแล้ว จึงลบไม่ได้
  เก็บถาวรแทนได้") for a wallet or category with transactions; a category's type is read-only
  with a line once it has transactions.
- **Finance tab, Account › กระเป๋า**: the total and balances are real (rule 12).
- **Book delete confirm**: counts transactions too ("กระเป๋า 1 ใบ หมวดหมู่ 27 รายการ
  และธุรกรรม 5 รายการ ในสมุดนี้…", `Intl.ListFormat`).
- **Sync sheet**: a refused transaction reads as its category, amount and note; "แก้ไข" opens it.
- There is no separate detail screen: a row opens the form, whose header holds delete (undo in
  the toast).

## Offline

The owner's transactions live in the local database and change through sync (offline-sync rules
8–12); a trusted device adds, edits and deletes offline. Editors of a shared wallet add, edit and
delete online only (offline-sync rules 13–16, [sharing](sharing.md) rules 10–14).

## Interactions

- **Book**: `transactions.bookId`; deleting a book takes its transactions (rule 9).
- **Wallet**: requires `walletId`, inherits its currency; its balance, "can change currency" and
  "can delete" read this table (rules 10, 12).
- **Category**: requires `categoryId`; its `type` decides income or expense; "can change type"
  and "can delete" read this table (rule 10). Hidden categories are left out of the picker only.
- Reports (#10, [report.md](report.md)) and budgets (backlog) are computed from this table; a
  parent category's total includes its children's. `list` takes a filter (categories, counted
  or left-out rows, a currency) for the report's pages.

## Decisions

Settled at the start of #8 (owner): the Money Lover header comes in 8.1 rather than a temporary
month stepper (no build-then-remove); no time of day (rule 13); archived wallets and categories
are left out of the pickers, the server doesn't refuse them (rule 2); a pulled wallet or category
tombstone takes its live transactions (rule 10); the on-screen number keypad, quick amounts
looked at in 8.2; "all wallets" leaves out wallets excluded from the total (rule 11);
`excludeFromReport` in 8.1; a row opens the form (no detail screen).

Settled while building 8.1 (owner, from mock-ups and screenshots): **ค.ศ. in the whole app**
(DESIGN.md §5); the form has no labels above its rows and the note is its own view; the
list's day cards and chip tabs follow the owner's Money Lover screenshot, with only the chosen
period's rows; the wallet switcher sits in the very centre, so the sync pill is an icon on this
tab; "ไม่รวมในรายงาน" folds under เพิ่มเติม; the wallet badge on the category badge on "ทุกกระเป๋า"
(choice ก); sub-categories in a panel tinted with the parent's colour (choice "3+4"); the
initial bundle warning budget is 750 kB.

Settled at the start of 8.2 (owner, from a mock-up): quick amounts as a chip row at the top of
the keypad, a chip adds, a fixed set with an on/off switch per device (on by default); toasts
sit at the **top** of the screen everywhere (DESIGN.md §6), so they never cover the keypad or a
sheet's main button; "ใช้บ่อย" categories, copy, save and add another, the last type
remembered.
