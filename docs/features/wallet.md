# Wallet

> Status: **Built** (6.2; the category list per wallet in 7.2, real balances in #8.1, members in
> #16, archive cleanup in #27). API: `api/src/features/wallet/` (sync handler only; tables
> `wallets` and `wallet_members`). Web: `core/wallet` (`WalletService`), `features/account` (the
> wallets page), `features/finance` (the Finance tab), `sheets/wallet-sheet`, `layout/wallet-first-step`.

## Purpose

A wallet is where money sits: cash, a bank account, a credit card, an e-wallet. Every wallet
belongs to one **book** ([book.md](book.md)), every transaction belongs to exactly one
wallet, and Account › กระเป๋า shows the current book's wallets with their balances and the Finance tab their total
per currency, like Money Lover.

## Out of scope

- Sharing (inviting members, roles) lives in [sharing.md](sharing.md) (#16, Account ›
  แชร์กระเป๋า). The `wallet_members` table exists from this feature on (offline-sync rules
  13–16).
- A wallet **type** (cash / bank / card / …). Dropped at the start of #6: the icon says what the
  wallet is.
- Bank or brand logos, and letter badges. Icons are drawings of what the wallet is (rule 8).
- Savings goals, credit-card statement cycles, bank sync.
- Moving a wallet to another book.

## Data model

`api/src/core/database/schema/wallet.ts`

- **wallets** (synced, like `books`): `id` (UUIDv7 from the device), `userId` (the
  **owner**), `bookId` (FK books), `name`, `currencyCode` (FK currencies),
  `initialBalance` (integer, minor units, may be negative), `icon` (rule 8), `color`
  (`#rrggbb`), `excludeFromTotal` (default `false`), `isCreditCard` (default `false`, #18:
  [credit-card.md](credit-card.md)), `isArchived` (default `false`),
  `sortOrder`, `unusedCategoryIds` (7.2: a JSON array of category ids the wallet doesn't use,
  at most 200, default `[]`; category rule 13; `hiddenCategoryIds` before #27), plus the sync columns (`createdAt`,
  `updatedAt`, `deletedAt?`, `changeSeq`, `updatedBy`). Indexes (`userId`, `changeSeq`),
  (`changeSeq`), (`bookId`).
- **wallet_members**: `walletId` (FK), `userId` (FK), `role` (`editor` | `viewer`), `addedAt`.
  PK (`walletId`, `userId`). The owner isn't listed here. Server only (not synced) and empty
  until #16.
- The device keeps `wallets` (snake_case, a new local schema step + `SYNC_TABLES` entry).

**Balance isn't stored.** It's computed as `initialBalance + Σ income − Σ expense − Σ transfers
out + Σ transfers in` for the wallet, from the local database (one aggregate for all wallets,
transaction rule 12; built in #8.1, transfers in #9).

## Business rules

1. Wallets are synced own data, scoped to the owner (another user's id is `ID_TAKEN` on push).
   Members reach shared wallets through online endpoints in #16.
2. **Book**: `bookId` must be one of the owner's **live** books when the wallet is
   created or edited (server check, `CONFLICT`; e.g. the book was deleted on another device
   while this one added a wallet offline). A wallet never moves to another book.
3. `name` is 1–50 characters after trimming, unique among the **book's** non-archived wallets
   (case-insensitive; server check, `CONFLICT`). The same name may exist in another book
   (decided before 6.2). A book holds at most **20 non-archived wallets** (server check,
   `CONFLICT`; the web hides "add" at 20, and unarchiving at 20 is refused; decided at the start
   of 6.2). Archiving frees a place.
4. **Currency** (decided at the start of #6, with its message): `currencyCode` must be active
   when the wallet is created. It may change only while the wallet has **no live transactions**
   (the server checks it too since #8.1, `CONFLICT`), nor transfers on either side (#9). Once
   it has some (or debt entries, #13), the form shows the currency read-only with a line saying why ("เปลี่ยนสกุลเงิน
   ไม่ได้เพราะกระเป๋านี้มีธุรกรรมแล้ว สร้างกระเป๋าใหม่สำหรับสกุลเงินอื่นแทน" / "This wallet has
   transactions, so its currency can't change. Create a new wallet for another currency."). The
   picker (a flag chip opening the "สกุลเงิน" view, #23, currency.md → Web screens) shows
   whenever the currency may change; a new wallet starts at THB.
5. `initialBalance` is an integer within ±10¹⁵, entered in the currency's major unit and stored in
   minor units (no floats). It may be negative (a card's debt): phone decimal keypads have no
   minus key, so the field has a **+/− button** on its left that flips the sign (decided at the
   start of 6.2).
6. **Archive and delete** (built in 6.2, decided before it): a wallet with transactions can't be
   deleted, only archived (the device
   enforces this, because the server runs no check on a delete: offline-sync rule 10).
   **Archiving only hides** (#27, owner): an archived wallet is out of the list and the pickers
   but its money **still counts in the total** (rule 7), and its history stays in reports. Its
   recurring rules stop (recurring rule 12), and members of a shared book don't see it
   (sharing rule 8). A wallet
   with no transactions is deleted as a tombstone, after a confirm sheet. Only the owner can
   archive or delete (rule 13 of offline-sync, from #16).
7. **Total** ("ยอดรวม") sums the current book's wallets with `excludeFromTotal = false`,
   archived ones too (#27: only "ไม่รวมในยอดรวม" takes a wallet out of it), **grouped by
   currency**.
8. **Icons** (decided at the start of #6, refined before 6.2: no letter badges): `icon` is
   either a curated **lucide** export name (`lucideWallet`, …) or a name from our own **`tpn`
   SVG set** (`tpn` + PascalCase, e.g. `tpnBankColumns`), drawn where lucide has no clear
   picture. Icons say **what the thing is at a glance** (a bank, a card, cash, a coffee cup, a
   buffet), never a bank's or brand's logo. Because there are no logos, the set offers **several
   bank and card drawings** (and the user's colour), so someone with debit cards at three banks
   can tell them apart. A new wallet starts with a default icon (`lucideWallet`) and colour; the
   user picks another from the catalogue at any time. Since 2026-11 each of the 10 colours has 4
   shades (DESIGN.md §3 Shades), e.g. four greens for a bank's debit and credit cards and two
   delivery apps, and the digital group has a delivery scooter.

   The server checks only the shape (`^(lucide|tpn)[A-Z][A-Za-z0-9]*$`, ≤ 40 characters); a name
   the web doesn't know shows the default icon, as for books.

9. **No automatic wallet** (replaces "a new user starts with เงินสด"). After creating a book,
   the user creates its first wallet (rule 12).
10. **Order**: `sortOrder` ascending, then `createdAt`, then `id`, within the book. Reordering
    uses the same order mode and drag handle as books (DESIGN.md §8).
11. **Deleting a book** tombstones its wallets in the same local write (book rule 8); the
    book's confirm sheet says how many wallets go with it. A device only tombstones the
    wallets it knows, so a wallet another device synced that this one hadn't pulled yet would
    stay live under a deleted book. Therefore **a device that pulls a book's tombstone
    tombstones its own live wallets of that book** too (decided at the start of 6.2; a
    delete of a row already deleted is `applied` and changes nothing, so devices doing it twice
    is harmless).
12. **First wallet step**: while the current book has no live wallet, the Transactions tab
    shows "เพิ่มกระเป๋าใบแรก" with a button that opens the wallet form (replacing the 6.1
    placeholder), the Finance tab and Account › กระเป๋า show the same, and ➕ leads there.

## Endpoints

None in 6.2: wallets travel through `/sync/push` and `/sync/pull` as table `wallets`, like
books (OpenAPI `SyncWalletRow`). Online `GET`s for members of shared wallets arrive with #16
(offline-sync rule 15).

## Web screens

- **Finance tab** (`/finance`, the second tab; owner, 2026-12,
  [mock-up](mockups/finance-tab.html) F1): the current book's money at a glance, in three parts.
  It took the Wallets tab's place: managing wallets is Account's, and no wallet is listed here.
  - The **total** per currency ("ยอดรวม", ฿0.00 while nothing counts; with more than one
    currency each line starts with its flag and code, in wallet order, #23) and "หลังหักหนี้บัตร".
  - **บัตรเครดิต (n)** with ชำระ, only while the book has an open card (credit-card.md rule 6).
  - **"ติดตาม"**, a row each, always there so each page can be reached before it has anything:
    ยืม-คืน (debt.md), รายการซ้ำ (recurring.md), อีเวนต์ (event.md), and กิจกรรม while the book has
    any (shared-activity.md rule 7). A row says what matters now (what is owed, the next rule,
    the event in use) and opens its page under `/finance/…`, whose ‹ comes back here.
  - A shared book in use shows only the total and กิจกรรม.
- **Account › กระเป๋า** `/account/wallets` (Account › ข้อมูลในสมุดนี้; the one place that manages
  wallets, 2026-12): the book's name, then the "กระเป๋าที่ใช้อยู่ (n)" heading and the wallet list
  (40px icon badge, name, the flag and code under it when not THB (#23), "ไม่รวมในยอดรวม" / "รอ
  sync" under it, balance on the right, negative in the expense colour); the heading is the list
  toolbar (DESIGN.md §6, [mock-up](mockups/list-add.html)): ⇅ and ＋ "เพิ่มกระเป๋า" (gone at 20,
  with a line under the list saying why). Cards are a section of their own with what each owes and
  the total owed, without ชำระ (that is on the Finance tab). Then a folded "เก็บถาวร (n)" group
  (#27, owner's choice W2): while folded its header shows what the archived wallets add to the
  total on the right ("นับในยอดรวม ฿x", per currency joined with " · ", nothing when none
  counts); open, its rows show their balances like the others, "ไม่รวมในยอดรวม" on an
  excluded one.
  Tapping a wallet opens it in the form (its transactions: the Transactions tab's wallet
  switcher, #8).
  The ⇅ button ("จัดลำดับ") or holding a row = the drag-handle order mode (open wallets only;
  DESIGN.md §8, [mock-up](mockups/reorder-mode.html)), which hides the balances and ＋; ✓ in the
  same place leaves it. Each row ends in ›.
- **Wallet form** (a compact sheet, DESIGN.md §6; decided with the owner while building 6.2,
  from mock-ups): row 1 the icon on its colour (a button) and the name; row 2 the +/− button, the
  starting balance in large figures and the currency chip (flag, code, › : it opens the
  "สกุลเงิน" view, #23; read-only flag and code with rule 4's line once there are
  transactions); row 3 the
  "ไม่รวมในยอดรวม" switch; row 4 (7.2) "หมวดหมู่ที่ใช้", opening a view of the book's
  categories with a switch each (category.md → Web screens, rule 13). No labels above fields and no hints. Tapping the icon opens the
  "ไอคอนและสี" view: colour swatches, then the catalogue grouped by meaning (ที่เก็บเงิน, บัตร,
  เงินสดและของมีค่า, ดิจิทัล, อื่น ๆ; lucide and `tpn` mixed); picking an icon goes back. Save
  is the one button at the bottom. In edit mode a "จัดการกระเป๋า" group of **action rows**
  (#27, like the category form's, DESIGN.md §6) sits under the fields: **archive**
  "เก็บถาวร" ("ซ่อนจากรายการและการเลือก ยอดเงินยังนับในยอดรวมตามเดิม") or "เลิกเก็บถาวร"
  ("กลับมาอยู่ในรายการกระเป๋าและให้เลือกได้อีกครั้ง"), acting at once with "เลิกทำ" in the
  toast (coming back may be refused, rule 3, said under the header); then **delete**, last and
  red (a confirm view), faded with "ลบไม่ได้: กระเป๋านี้มีธุรกรรมแล้ว เก็บถาวรแทนได้" while the
  wallet has transactions (rule 6). The header holds only ✕. "Fix" of a rejected op opens it on Account › กระเป๋า
  (`FIX_ROUTES`).
- **First wallet step** (rule 12): "เพิ่มกระเป๋าใบแรก", one line on what a wallet is, and
  "เพิ่มกระเป๋า".

## Interactions

- **Book**: `wallets.bookId`; deleting a book takes its wallets (rule 11).
- **Category (#7)**: one set per book; a wallet can turn off categories it doesn't use (ไม่ใช้), as a
  `unusedCategoryIds` column on `wallets` (decided at the start of #7; built in 7.2, category
  rule 13); the category form can also choose its wallets, writing their lists.
- **Transaction (#8)**: requires `walletId` and inherits the wallet's currency; rule 4's
  "has transactions" and rule 6 are real since #8.1, and a pulled wallet tombstone takes its
  live transactions (transaction rule 10).
- Reports and budgets filter by wallet.

## Offline

The owner's wallets live in the local database and change through sync (offline-sync rules
8–12). Shared wallets follow offline-sync rules 13–16 from #16.

## Decisions

Settled before 6.2 (owner, in the 6.1 session):

- **Icons**: no letter badge; lucide where it fits, our own `tpn` SVGs where it doesn't (rule 8).
  `tpn` style: lucide's (24 × 24 grid, 2px round stroke, no fill), so both mix in one grid.
  First wallet set, to draw in 6.2 (lucide covers piggy bank `lucidePiggyBank`, card
  `lucideCreditCard`, cash `lucideBanknote`, coins `lucideCoins`, phone `lucideSmartphone`,
  safe `lucideVault`, columns `lucideLandmark`): `tpn` adds several **bank** buildings
  (columns with ฿, modern tower, branch with awning, ATM), several **cards** (debit with chip,
  contactless, two stacked cards), a **baht coin** and **baht note**, **e-wallet with QR**,
  **gold bar**, **savings jar**, **envelope of cash**. The same catalogue grows for categories
  in #7 (food, buffet, coffee cup, …). Kept as SVG strings in code beside the picker
  (`shared/components/icon-badge`), registered like lucide's.
- **Name scope**: unique within the book (rule 3).
- **Decided while building 6.2** (owner, from mock-ups): every sheet is the same near-full
  height with a header bar (close / back left, title centred, icon actions right) and one main
  button pinned at the bottom; the wallet and book forms are compact (icon + name on one row,
  the icon opening an icon-and-colour view); archive and delete are header icons (action rows
  since #27), and archiving offers undo in its toast. Recorded in DESIGN.md §6.
- **Settled at the start of 6.2** (owner): at most 20 non-archived wallets per book (rule 3);
  a +/− button for a negative starting balance (rule 5); a device that pulls a book's
  tombstone also tombstones that book's wallets it holds (rule 11).
- **Archive**: built in 6.2 (rule 6). The `isArchived` column must exist from the first
  migration anyway, so the toggle and the "เก็บถาวร" group cost little now; the "has
  transactions, so no delete" gate becomes real in #8.
- **Wallet filter and time range on the Transactions tab** (#8, owner's direction, Money
  Lover style): the wallet switcher sits at the **header centre**, and a **⋮ menu** at the
  header right holds the filters: view by day / month (default, the current month) / quarter /
  year / all / custom range. Layout to confirm at the start of #8 (see transaction.md →
  Decisions). Since 2026-12 there is no ⋮ (transaction.md → Web screens).
