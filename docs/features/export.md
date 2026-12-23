# Excel export + move transactions

> Status: Built (#15; a CSV file until 2026-12, an .xlsx file since) — code in
> `web/src/app/features/account/pages/export-page/` and
> `web/src/app/sheets/category-sheet/category-sheet.ts`. Mock-up: [mockups/export.html](mockups/export.html)
> (drawn for the CSV file: frame 8 and the "CSV" labels are out of date; rules 5–6 are right).

## Purpose

Two small tools around the data the app already has, both on the device and offline:

- **Excel export**: the current book's money rows, categories and wallets as one .xlsx file, to
  keep a copy or work on it in Excel / Google Sheets (opened straight from Google Drive).
- **Move transactions** to another category, all of a category's or one wallet's (owner, 7.3):
  what a merge can't do when only one wallet should change.

## Out of scope

Decided by the owner at the start of #15 (the Transactions tab must stay about income and
expense; browsing is done by period there and by category in Reports):

- Text search, a filter screen, filters in the Transactions tab or Reports, an event filter
  (event.md Q10: the event page already lists its rows and totals).
- Ticking rows one by one (a selection mode), bulk delete, bulk event changes.
- Import (backlog: "Import from Money Lover").

## Data model

Nothing new: no table, no column, no API change. The export reads the local database; a move
writes `transactions` rows (and a wallet's `unusedCategoryIds`) through the outbox.

## Business rules

**Export**

1. Account › ข้อมูลในสมุดนี้ › **ส่งออกไฟล์ Excel** (`/account/export`) exports the **current book**.
   It works offline (it only reads).
2. Choices, each starting on "all": **dates** (ทั้งหมด = the oldest to the newest row, or a
   custom range of two days), **wallets** (ทุกกระเป๋า = every wallet of the book, archived and
   excluded-from-total ones too, or some), **categories** (ทุกหมวด, or some: income and expense
   tabs; a parent ticks its children, a parent with only some children ticked shows half
   ticked; hidden categories are listed, marked "ซ่อนอยู่", and archived wallets "เก็บถาวร";
   merged ones are not), and **รวมการโอนเงินและยืม-คืน**
   (on by default). Choosing some categories turns that switch off and disables it: transfers
   and debt entries have no category.
3. The button says how many rows the file will hold ("ส่งออก n รายการ"), counted on each change;
   with none it is disabled. It shares the file (Web Share with files) where the device can,
   otherwise downloads it, then shows a toast.
4. **Rows**: live transactions (every one, `excludeFromReport` too), and when the switch is on,
   each transfer side whose wallet is chosen (โอนออก / โอนเข้า) and each debt entry with a wallet
   that is chosen (its kind, signed by the money in the wallet as on the Transactions tab).
   Order: `occurredOn` ascending, then `createdAt`, then `id`; a transfer's outgoing side first.
5. **File**: an Office Open XML workbook (.xlsx), written on the device (`workbook.ts`, zipped
   with `fflate`, loaded only with the export page). Named `tangpainai-<book>-<YYYY-MM-DD>.xlsx`
   (today), the book's name kept to ASCII letters, digits, `-` and `_`; a Thai name is left out
   (`tangpainai-<YYYY-MM-DD>.xlsx`): browsers drop a download name with other characters. Sheet
   names and headers in the UI language. Each sheet's header row is bold, frozen and has a
   filter. Cells are typed, which is why it isn't CSV (owner, 2026-12: a wallet named "True"
   showed as TRUE once a CSV was opened):
   - **text** is always text: never read as a formula, a number, a date or TRUE / FALSE, and
     shown as written (no `'` in front);
   - a **day** is a real date, shown `yyyy-mm-dd`;
   - an **amount** is a real number with its currency's minor-unit digits (`#,##0.00` for 2).
6. **Sheets**, in order:
   - **รายการ / Transactions** (the rows of rule 4): date, type (รายรับ / รายจ่าย / โอนออก /
     โอนเข้า / a debt entry's kind), parent category, category (a top-level category has an empty
     parent), wallet, amount (signed: + money in, − money out), currency code, note, event (a
     live event's name), tags (live tag names joined by ", ", empty on transfers and debts;
     tag.md), excluded from report (ใช่ / Yes or empty).
   - **หมวดหมู่ / Categories**: every live category of the book, whatever was chosen: type,
     parent category, category, status (ซ่อนอยู่ or empty). รายจ่าย before รายรับ; a parent, then
     its children, in the categories list's order (hidden ones last).
   - **กระเป๋า / Wallets**: every live wallet of the book, whatever was chosen, in the wallets'
     order (wallet rule 10, archived ones where they sit): name, currency code, starting balance, balance (today's,
     over every row, not only the exported ones), credit card, not in the total (each ใช่ or
     empty), status (เก็บถาวร or empty).

**Move transactions** (category sheet, edit mode)

7. A category with live transactions offers **ย้ายรายการ**: an icon in the sheet's header (disabled
   with none) and a link under "ลบไม่ได้" next to the merge link. It moves the category's **own**
   live transactions (not its children's); recurring rules and debts keep their category.
8. Choices: **from wallet** (ทุกกระเป๋า, or one wallet that holds some of them, each with its
   count) and **to category**: a shown category of the same type and book, not itself, picked
   in the merge picker's tree. One wallet chosen shows **ไม่ใช้ "<name>" ในกระเป๋านี้อีก** (off
   by default; adds the category's id to that wallet's `unusedCategoryIds`, category rule 13).
9. "ย้าย n รายการ" asks once (from → to, the count, the hide), then moves every row in **one local
   write**: each row is an upsert with only `categoryId` changed (its pending op is rewritten,
   outbox rule). The sheet closes and a toast offers **เลิกทำ**: rows still on the target go back
   to the source and the wallet's hidden list goes back, again in one write.
10. Only where the device may write (`canWrite`, offline-sync rule 1). Sync is per row as for any
    edit: if another device edits one of those rows later, its edit wins that row (later edit
    wins), a delete wins over the move, and the loser's notice is the usual one.

## Web screens

See the mock-up. Export page: three radio groups (dates, wallets, categories) with the chosen
ones as chips and "แก้ไข", the switch, the count button. Pickers: a sheet with ticks per row
(wallets) or per tab and tree (categories). Move: a view of the category sheet (wallet radios
with counts, the target row, the hide switch), then the confirm view.

## Volume

20,000 rows over 3 years (transaction.md → Volume): counting is one aggregate per change; the
export reads the chosen rows once and builds the text in one pass; a move of thousands of rows
is one write.
