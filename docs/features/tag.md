# Tag

> Status: **Built** (#28; owner's answers Q1–Q10 at the start, 2026-12). API:
> `api/src/features/tag/` (one sync handler), `api/src/core/database/tag-link.ts` (a row's
> `tagIds`). Web: `core/tag` (`TagService`), `sheets/tag-pick` (the chips in the note view),
> `features/account/pages/tags-page` + `components/tag-sheet` (Account › แท็ก),
> `features/reports/components/tag-filter`; lists read `tags` by name in `core/transaction`
> (`TAG_TABLE`). Mock-ups: [mockups/tag.html](mockups/tag.html) (A tagging, B Reports — the
> owner chose R1, C managing) and [mockups/tag-keypad.html](mockups/tag-keypad.html) (where the
> row goes; the owner chose K2, then note and tags in one view). Builds on
> [transaction.md](transaction.md) and [offline-sync.md](offline-sync.md).

## Purpose

A label the user makes and puts on transactions, several per row, with no dates and no default.
Example: "งาน" on BTS fares and weekday lunches, to see what going to work costs in a month
without moving those rows out of their categories ("การเดินทาง", "อาหาร"). Unlike an event
([event.md](event.md)), a tag has no dates, no totals page and is never set by itself.

## Out of scope

- A tag's own totals page or list (Q7): Reports filtered by the tag is the view.
- Tags on transfers and debt entries (Q4): they move money, they don't spend it.
- Tags in a shared book (Q8): see rule 8.
- An icon per tag (Q3): a colour only.

## Data model

`api/src/core/database/schema/tag.ts`.

- **tags** (synced): `id`, `userId`, `bookId` (FK books, cascade), `name` (1–30), `color`
  (`#rrggbb`), plus the sync columns. Indexes: (`userId`, `changeSeq`), (`changeSeq`),
  (`bookId`).
- **transactions.tagIds** and **recurring_rules.tagIds**: a JSON array of tag ids (text,
  `'[]'` when none, like `wallets.unusedCategoryIds`), **no FK**. Migration `0025_tags`; device
  step 18 (`tags` table, `tag_ids` columns). `tags` is a `SYNC_TABLES` entry and in
  `BOOK_CHILD_TABLES`.
- No database CHECK on lengths (owner): the form (`Validators.maxLength`) and the zod schema
  bound every text field.

## Business rules

1. **Own data, synced.** Tags belong to a book. No REST routes: table `tags` on `/sync/push` +
   `/pull`. Server check for a live row: the owner's live book, never moved to another book.
2. **Name and limit** (Q2): `name` 1–30 characters after trimming, unique among the book's live
   tags with case ignored ("ชื่อซ้ำกับแท็กอื่นในสมุดนี้"); at most **50** live tags per book.
3. **Order**: tags are listed by name (`COLLATE NOCASE`) everywhere: the picker, the filter,
   Account › แท็ก. A row shows its tags in the order they were chosen.
4. **A row's tags** (Q2, Q4): at most **5** per transaction or recurring rule, no repeats
   (the schema drops duplicates). Only income and expense carry tags; a transfer, a debt entry
   and their rules carry `[]`.
5. **Gone or foreign ids** are **dropped** by the server when a row is pushed (never refused):
   only the owner's live tags of the row's book stay, in the order sent (`keepLiveTagIds`).
6. **Recurring and copies** (Q4): a transaction rule carries tags; each occurrence it records
   gets the rule's tags. "คัดลอก" keeps the row's tags.
7. **Delete** asks first and writes **only the tag's tombstone**, like an event (event rule 7):
   rows keep the id, which no screen reads once the tag is gone, and rule 5 drops it when such a
   row is pushed again. Renaming or recolouring shows everywhere at once (rows hold ids).
8. **Not shared** (Q8): a shared book's members don't see tags, and their edits keep the
   row's stored `tagIds` (the sync handler's `forEditor`). A book delete tombstones its tags.
9. **Reports** (Q6, Q7, R1): the normal report counts tagged and untagged rows alike
   (อาหาร 2,500 = 2,000 untagged + 500 "งาน"). A filter in the Reports summary card picks
   **one or more tags** (owner, 2026-12: a row carries several, so the filter takes several; a row
   with **any** of them counts, once however many it has) or **"ไม่มีแท็ก"** alone for the whole page (summary, by category, the category and "ไม่รวมใน
   รายงาน" pages, and the currency overview); "ไม่มีแท็ก" also takes rows whose only tags are
   gone. Rows marked "ไม่รวมในรายงาน" stay out as always. While a filter is on, transfers and
   debts count 0 and balances (start / end) are hidden: a balance counts every row. The filter
   lives in memory, so closing the app clears it.

## Endpoints

None of its own: `tags`, `transactions.tagIds` and `recurring_rules.tagIds` travel on
`/sync/push` and `/sync/pull` (OpenAPI `SyncTagRow`).

## Web screens

1. **Transaction form**: the note row is "บันทึกช่วยจำและแท็ก" and shows the chosen tags as
   chips under the note. It opens one view: the note (4 lines while tags show) and the tags
   under it, so the chips stay above the phone's keyboard; a tap on a chip doesn't close the
   view (`doneOnBlur` off), Enter and "เสร็จ" do. Chips turn on and off (at most 5,
   "เลือกแล้ว n/5"); "เพิ่มแท็ก" adds one in place (name, colour) and chooses it. The
   keypad covers no row: the form ends at the date, and the trip row lives under "เพิ่มเติม"
   ([event.md](event.md) → Web screens). A shared book shows the plain note view.
2. **Transactions list**: up to 2 chips under a row's note, then "+n" (Q10).
3. **Reports** and **ภาพรวม** (currency overview): the filter chip "ทุกแท็ก ▾" (in the summary
   card's header on Reports, at the top of ภาพรวม), "แท็ก: งาน" for one tag, or for several up
   to three colour dots and "n แท็ก" (a count, so the chip never grows), with × to clear. It
   opens a drawer: each tag with a tick box, then "ไม่มีแท็ก" in its own card with a round mark
   (ticking it clears the tags and back), a note, and "ล้าง" left / "ดูรายงาน · n แท็ก" right;
   closing the drawer otherwise changes nothing. One choice for both pages (mock-up
   `design-polish-2.html` §3).
4. **Account › แท็ก** (`/account/tags`): the book's tags by name with their row counts,
   "n/50 แท็กในสมุดนี้" as the list toolbar (DESIGN.md §6, [mock-up](mockups/list-add.html)) with ＋ "เพิ่มแท็ก" (gone at 50; the empty state's button
   while there's none, under a line on when to use a tag and when an event); the sheet edits name and colour and deletes (rule 7;
   "ยังไม่มีธุรกรรมที่ติดแท็กนี้" when none carries it). A shared book shows a note instead.
5. **Export** (Q5): a "แท็ก" column after the event, names joined by ", " (export.md rule 6).

## Interactions

Transactions and recurring rules (`tagIds`), books (sweep), Reports and the currency overview
(filter), export (column), the sync sheet (table name, fix route `/account/tags`), the demo
seed (Q9: "งาน" and "เบิกได้").
