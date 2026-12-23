# Category

> Status: **Built** in #7: 7.1 (categories, the default set, Account › หมวดหมู่) and 7.2
> (hiding per wallet, rule 13, from the wallet form and the category form). Revised at the start
> of #7 (one set per book, the default set written with the book, a wallet can hide
> categories). API: `api/src/features/category/` (sync handler only), `wallets.unusedCategoryIds`
> in `features/wallet`. Web: `core/category` (`CategoryService`),
> `core/book/default-categories.ts`, `core/wallet/unused-categories.ts`,
> `sheets/category-sheet`, `sheets/wallet-sheet`, `features/account/pages/categories-page`.
> #8.1 made rules 4 and 6's "has transactions" real (type: device + server check) and built the
> transaction form's picker; sub-categories show in their parent's tinted panel (DESIGN.md §6).
> **7.3 (merge, rule 15): built** (PR #26, tests in the follow-up): `core/database/category-merge.ts`
> and the sync hooks `resolve` / `followUp` on the API; `core/category/category-merge.ts`,
> `CategoryService.merge` and the sheet's `merge` view (`sheets/category-merge`: pick, then confirm) on the web.
> **#26 (action rows and copy to the other type, rule 16): built**, web only:
> `CategoryService.openCopy` / `copyParent`, the sheet's `actions` rows.
> **#27 (archive cleanup): built.** One "ซ่อน" (hide) replaces archive and the derived
> "ปิดใช้งาน": `isArchived` became `isHidden` and `hiddenCategoryIds` became
> `unusedCategoryIds` ("ไม่ใช้"), migration `0024_archive_cleanup` and device step 17
> (rules 2, 7, 11, 13). Mock-up: [mockups/archive-cleanup.html](mockups/archive-cleanup.html)
> (owner's choice L1).

## Purpose

Categories classify each transaction as income or expense ("อาหาร", "เงินเดือน", …), with one level
of sub-categories ("อาหาร → กาแฟ"), the way Money Lover does. Reports and budgets group by them.
Each **book** ([book.md](book.md)) has its own set, so "ร้านกาแฟ" and "ส่วนตัว" never mix
their categories.

## Out of scope

- More than two levels.
- Debt/loan categories. Debt (#13) gets its own types when it's built.
- Global or shared categories. Each book owns its copy, so editing one never affects another
  book or user. Categories of a wallet shared with you are the owner's, read online ([sharing.md](sharing.md)).
- (Built in #8.1: the transaction form's picker and the "has transactions" rules.)

## Data model

`api/src/core/database/schema/category.ts`

- **categories** (synced, like `wallets`): `id` (UUIDv7 from the device), `userId` (the owner),
  `bookId` (FK books, cascade), `type` (`income` | `expense`), `parentId?` (FK categories,
  cascade; null for a top-level category), `name`, `icon` (rule 9), `color` (`#rrggbb`),
  `isHidden` (default `false`; `isArchived` before #27, rule 7), `sortOrder`, plus the sync columns (`createdAt`, `updatedAt`,
  `deletedAt?`, `changeSeq`, `updatedBy`; see [offline-sync.md](offline-sync.md)). Indexes
  (`userId`, `changeSeq`), (`changeSeq`), (`bookId`), (`parentId`).
- The device keeps `categories` (snake_case, a new local schema step + `SYNC_TABLES` entry) and
  lists it in `BOOK_CHILD_TABLES` (`core/book`).
- **Not used per wallet** (7.2, decided at the start of #7): a column on wallets,
  `wallets.unusedCategoryIds` (a JSON array of category ids, default `[]`; `hiddenCategoryIds`
  before #27), not a table of its own: it travels with the wallet row and needs no handler
  (rule 13).
- **Merged into** (7.3, rule 15): `mergedIntoId?` (text, the category the row was merged into;
  no FK, so purging either row never cascades into the other). Only a tombstone carries it: a
  live row's is always null. Device: `merged_into_id`, an `ALTER TABLE` step.

Names live in the DB because users edit them. The default set is written in the language the app
shows when the book is created (rule 8).

## Business rules

1. Categories are synced own data, scoped to the owner (another user's id is `ID_TAKEN` on push,
   never visible on pull). There is no REST endpoint; the web app writes them locally and they
   travel through `/sync/push` and `/sync/pull`. **Book**: `bookId` must be one of the
   owner's live books when the category is created or edited (server check, `CONFLICT`), and a
   category never moves to another book.
2. `name` is 1–40 characters after trimming, unique among its **live siblings, hidden ones
   too** (same book, `type` and `parentId`; case-insensitive; server check, `CONFLICT`). The
   same name may sit under another parent ("อื่น ๆ" under several). A **hidden category keeps
   its name** (#27, owner): adding "อาหาร" while a hidden "อาหาร" exists is refused, and the
   form says so ("ชื่อซ้ำกับหมวดหมู่ที่ซ่อนอยู่") with a link "แสดง “อาหาร”" that shows the
   hidden one and opens it. So showing a category again can never clash. Siblings that shared
   a name before #27 (an archived one held none) were renamed by migration 0024: the open one,
   then the oldest, keeps it; the others get " (เดิม)", " (เดิม 2)", …
3. **One level only**: a category with a `parentId` can't be a parent. The parent must be a live,
   top-level category of the same book and `type` (server check, `CONFLICT`); the form offers
   only shown ones. A category with live children can't take a parent (server check).
4. A child's `type` always equals its parent's. A top-level category's `type` may change only
   while it has no live children (server check), and only while it has no live transactions
   (server check, `CONFLICT`, since #8.1).
5. **Move**: a category may move under another parent of the same type, become a top-level one,
   or (with no children) go under a parent (rule 3 holds). From #8 its transactions move with it.
6. **Delete** is a tombstone after a confirm view, only for a category with **no live children**
   (the device enforces this: the server runs no check on a delete, offline-sync rule 10; the form
   says "ลบหมวดหมู่ย่อยก่อน" instead). A category with live transactions can't be deleted, only
   hidden or **merged** (#8.1; the form says so and, from 7.3, offers the merge, rule 15). A
   pulled category tombstone takes its live transactions (transaction rule 10), unless it was
   merged: then they follow it (rule 15). A device that pulls a parent's tombstone **tombstones its live children** it holds
   (a child another device added that the deleting device didn't know), like wallet rule 11.
7. **Hide** (ซ่อน; "archive" before #27) acts at once with undo in the toast, and the form stays
   open. A hidden category is **off in every wallet**: out of the pickers (transaction form,
   parent, merge target, debt), still shown in history and reports ("ซ่อนอยู่"), in Account ›
   หมวดหมู่ in its place (faded), and in the export picker. "แสดง" (show) brings it back. Only
   its own row changes: **a hidden parent hides its children through it** ("ซ่อนตาม
   หมวดหมู่หลัก"), so showing it brings back the children it hid, while a child hidden on its
   own stays hidden. Each wallet's own choices (rule 13) are kept. The server runs no check on
   it (a hidden parent may have shown children). A recurring rule of a hidden category, or of a
   child of a hidden parent, stops (recurring rule 12). Before #27 archiving a parent archived
   its children too; migration 0024 cleared the flag of children archived with their archived
   parent, so they still hide through it.
8. **Default set** (decided at the start of #6): written **by the device that creates the
   book, in the same local write** as the book, never seeded by the server, so two devices
   never seed one book twice. Names in the app's language at that moment (decided at the start
   of #7; Thai below, English in the web's default-set file), each with an icon and colour:
   - Expense: อาหารและเครื่องดื่ม (อาหารประจำวัน, เครื่องดื่ม), การเดินทาง (น้ำมัน, รถไฟฟ้า,
     ขนส่งสาธารณะ, แท็กซี่), ที่อยู่อาศัย (ค่าเช่า, ค่าน้ำ, ค่าไฟ, อินเทอร์เน็ต), ค่าบริการส่วนตัว
     (ค่าโทรศัพท์, AI, สตรีมมิง), ช้อปปิ้ง, บันเทิง, สุขภาพ, การศึกษา, ครอบครัว, ของขวัญและบริจาค,
     ประกัน, ท่องเที่ยว, อื่น ๆ
   - Income: เงินเดือน, โบนัส, ดอกเบี้ยและเงินปันผล, ขายของ, ได้รับเงิน, อื่น ๆ

   32 categories. Owner, 2026-11-23: ค่าบริการส่วนตัว holds bills a person pays for themselves
   (phone, AI, streaming; an app membership such as Shopee VIP goes on the parent itself), apart
   from the home's; home internet stays under ที่อยู่อาศัย. Owner, 2026-11-17 (#25): food splits into everyday meals (อาหารประจำวัน) and
   drinks (เครื่องดื่ม: coffee, cocoa, green tea), and a pricier meal out (a buffet) goes on the
   parent itself; รถไฟฟ้า joins การเดินทาง (ขนส่งสาธารณะ keeps buses and boats). It replaced
   กาแฟ and ร้านอาหาร; books made before keep the set they were made with. The API holds the
   same list for a demo's book (demo.md rule 6, `auth.demo-seed.ts`); change both together.

   Books made before #7 exist only in dev data and get the set from a one-off script in
   `api/scripts/` (Thai names, server writes with `changeSeq`).

9. **Icons** follow wallet rule 8: a curated lucide name or one of our `tpn` SVGs (lucide's
   style, no logos, no letter badges); the server checks only the shape
   (`^(lucide|tpn)[A-Z][A-Za-z0-9]*$`, ≤ 40 characters). The catalogue gains food and drink
   (bowl, buffet, coffee cup, …), transport, home and bills, personal bills (phone, AI bot,
   streaming, cloud; owner, 2026-11-23), shopping, health, learning, family,
   giving, insurance, travel and income groups, as `tpn` where lucide has no clear picture. A new
   category starts with a default icon (`lucideShapes`) and colour; a name the web doesn't know
   shows the default. Owner, 2026-11 (mock-ups
   [category-icons.html](mockups/category-icons.html),
   [category-colors.html](mockups/category-colors.html)): **people** (faces that tell family
   members apart, e.g. a "shopping for my brother" expense and a "brother paid back" income,
   plain transactions rather than a debt), **pets**, and **health and beauty** (haircut, dentist,
   glasses, spa, …) groups join, with more food, transport, home, shopping and hobby icons; the
   colour picker offers 4 shades of each of the 10 colours (DESIGN.md §3 Shades). The server
   needs no change: it checks only the shapes of `icon` and `color`.
10. **Order**: `sortOrder` ascending, then `createdAt`, then `id`, among siblings (same book,
    `type`, `parentId`). A new category goes last among its siblings. Reordering uses the order
    mode and grip handle of books (DESIGN.md §8): parents move with their children, a child
    moves only within its parent.
11. A book holds at most **200 live categories, hidden ones included** (server check,
    `CONFLICT`; the web hides "add" at 200 and says to delete or merge the ones not used). Hiding
    frees no place (#27: a hidden category keeps its name, rule 2).
12. **Book delete** tombstones its categories in the same local write (book rule 8, through
    `BOOK_CHILD_TABLES`), and a device that pulls a book's tombstone tombstones that
    book's live categories it holds (wallet rule 11's sweep). The confirm says how many
    wallets and categories go with it (categories counted from 7.2, owner's request).
    **A refused book create** (e.g. a name clash with a book another device made first)
    refuses its default categories and first wallet too: the sync sheet shows **one** item for
    the book ("และหมวดหมู่ n รายการ"); fixing it re-queues the book and its child rows in one
    write, discarding it discards them all (decided at the start of #7; applies to every
    `BOOK_CHILD_TABLES` table).
13. **Not used per wallet** (ไม่ใช้, 7.2; "hidden per wallet" before #27): a wallet lists the
    categories it doesn't use in `unusedCategoryIds`; the transaction form's picker (#8) leaves
    them out for that wallet. It is not hiding (rule 7): a category used in no wallet is still
    shown, and the form says "ไม่ได้ใช้ในกระเป๋าใด". Ids
    the device doesn't know (deleted, another book's) are ignored, so the server checks only
    the shape (an array of UUIDs, at most 200; a push without the field means `[]`). Settled at
    the start of 7.2 (owner):
    - **Turning a parent off stores the parent's id only** and turns its children off too,
      including children added later. While the parent is off its children's switches show off
      and can't be changed ("ไม่ใช้ตามหมวดหมู่หลัก"); a child's own id stays in the list as it
      was, so turning the parent on again brings back what was off before.
    - A **hidden** category's id stays in the list (showing it keeps the wallet's choice); the
      switch lists show only shown categories. Ids of categories the device knows are
      tombstones are dropped when the wallet is saved, and duplicates are dropped too; over 200,
      hidden ones go first.
    - A wallet **may hide every category of a type** (a credit card with no income); #8's picker
      then says so and points to the wallet's "หมวดหมู่ที่ใช้".
    - The row is in the wallet form when **creating and editing**.
    - **The category form chooses its wallets too** (decided while building 7.2, owner's idea):
      saving a category writes the book's open wallets whose list changes (its own id added
      or removed) in the same local write.
    - **No derived "disabled"** (#27): until #27 a category off in every open wallet showed as
      "ปิดใช้งาน". That state is gone; hiding (rule 7) is the one way to take a category out of
      every wallet.
    - **One switch for all** (same change): both switch lists start with a master switch in a
      card of its own, on while every row that isn't locked is on. Switching it on turns
      every row on (children too); switching it off turns the top-level rows off, so the
      children lock with their parents and keep their own state. Locked rows are never
      changed. Mock-up: [mockups/category-disable.html](mockups/category-disable.html)
      (owner's choice A5 / B5 / C1).

    Two devices editing the same wallet follow the usual later-edit-wins for the whole row.

14. Categories are written offline like everything else. Only a device whose browser storage refused the local database (offline-sync rule 1) creates, edits,
    hides, deletes and merges them only while online, as for books.
15. **Merge** (7.3): move a category's transactions to another category, then delete it. It is
    the way to retire a category that has transactions (rule 6) without moving them one by one.
    - **Into any category of the same book and `type`** (owner, at the start of 7.3, as in
      Money Lover: "อาหาร" with "ค่าข้าว" and "ค่าน้ำ": "ค่าน้ำ" may go into "ค่าข้าว" or into
      "อาหาร"), top-level or sub-category, **except itself and its own children** (they go
      with it). Income merges only with income, expense only with expense: a transaction's
      income / expense comes from its category's type, so another type would turn them over.
      The target is live and **shown**, and not a child of a hidden parent; the source may be
      hidden (retiring an old hidden one is the common case).
    - **A top-level source with live children**: the user picks what happens to them:
      - **Move the sub-categories** (default): each child goes under the target, or under the
        target's parent when the target is a sub-category (one level only, rule 3), last
        among the children there, in its current order, keeping its own transactions,
        hidden state and per-wallet state. A child whose name clashes with a child there
        (rule 2, hidden ones too) is **merged into that child** instead, and a child named
        like the target itself (a sub-category target) merges into the target.
      - **Merge everything**: every child is merged into the target too, so all the
        transactions land on the target itself.
    - **One local write, no undo**: the transactions move, the children move or are
      tombstoned, the merged ids leave every wallet's `unusedCategoryIds` (rule 13; the target
      keeps its own state), and the source is tombstoned with `mergedIntoId` = the target (a
      merged child points at the category it went into). The form asks first in a confirm view
      ("ย้ายธุรกรรม n รายการไปที่ X", "การผสานนี้ย้อนกลับไม่ได้"), like a book or wallet delete
      (DESIGN.md §6).
    - **Who moves the transactions** (owner, at the start of 7.3): the **server**, and a merge
      **doesn't need the network**: the device merges locally and queues one op. A
      category tombstone that carries a `mergedIntoId` is applied in one database transaction
      with its follow-ups: every live transaction of the source moves to the target (each
      stamped with its own `changeSeq`, `updatedBy` = the user), and every live child still
      under a merged top-level source (one another device added, or one whose move was
      refused) is merged into the target the same way. So the merging device pushes only the
      category and wallet ops (a handful), not one op per transaction, and pulls the moved rows
      back. It still moves its own rows locally in the same write, so the screen is right at
      once. (The other way, one op per moved transaction, would push thousands of ops for a
      big category, 100 per request, and leave a gap for a row the merging device never saw.)
    - **Why `mergedIntoId` at all**: two devices of one user both offline is the only way a
      merge meets a row it didn't move (B adds a transaction to "ค่าน้ำ" while A merges it).
      Later-edit-wins (offline-sync rule 12) can't settle that, since they are different rows,
      and without it transaction rule 10 would delete B's row. With both devices online the
      other one pulls the merge within a sync round and this doesn't happen.
    - **Follow-ups only follow a valid target**: a live category of the same book and type
      (if the target is itself a merged tombstone, follow its `mergedIntoId`, at most 5 hops).
      Otherwise the tombstone is a plain one (rule 6, transaction rule 10). Deletes still run
      no check (offline-sync rule 10): the server checks only the shape of `mergedIntoId` (a
      UUID or null).
    - **Late rows follow the merge**: a pushed **live
      transaction** whose `categoryId` is a merged tombstone is **moved to its target** by the
      server check instead of refused, and the push answers `applied` with the moved row, so
      the device shows it at once. A live **category** pushed under a merged parent (a child
      added offline: a round pushes before it pulls, so that device didn't know yet) is
      merged into the parent's target the same way, so its transactions pushed after it
      follow too and nothing is refused.
    - **Devices that pull a merged tombstone** move their local rows that still point at it
      (transactions to the target, children merged into the target) without new ops: the
      server did the same moves, and their rows arrive in the same pull. A row with a
      **pending op** has its op rewritten with the move instead (the op holds the values it
      pushes). The merging device does the same with its own rows.
    - **On the wire** the merged tombstone is an `upsert` with `deletedAt` and `mergedIntoId`
      set (a plain `delete` op carries only `id` and `updatedAt`); the delete-beats-edit rule
      treats it as a delete. A live row's `mergedIntoId` is stored as null.
    - **Outbox order**: the children's moves (with `moveOpLast`, rule 3's parent first), then
      the wallets, then the tombstones (children merged into the target first, the source last).
    - Merging never adds a category, so rule 11's limit doesn't apply. A rename of a
      child to dodge a clash isn't offered: the clash merges.
16. **Copy to the other type** (#26, owner's choices A1 / B2, mock-up
    [mockups/category-copy.html](mockups/category-copy.html)): a shown category can start a new
    one of the other type ("เพิ่มหมวดหมู่รายรับ" / "เพิ่มหมวดหมู่รายจ่าย", with "สร้างหมวดหมู่ใหม่
    ตรวจสอบแล้วบันทึก"). It **saves
    nothing**: it opens a plain create form with the same name, icon and colour, the other type,
    and every wallet on; the user checks it and saves, and the usual rules apply (a taken name
    gets the normal error, rule 2; the limit, rule 11).
    - **Parent** of a copied sub-category: the other type's shown top-level category with the
      same name as the source's parent (any case), otherwise none (top level).
    - **Sub-categories are not copied** (copying them too is in the backlog). A hidden category
      offers no copy.
    - After the save, Account › หมวดหมู่ shows the new category's type tab.

## Endpoints

None of its own (decided at the start of #7, like books and wallets). Rows travel through the
sync endpoints as table `categories` (OpenAPI `SyncCategoryRow`):

| Method | Path         | Auth   | What                                            |
| ------ | ------------ | ------ | ----------------------------------------------- |
| GET    | `/sync/pull` | Bearer | `categories` rows with the other synced rows    |
| POST   | `/sync/push` | Bearer | upsert / delete ops on `categories` (rule 1–11) |

Online `GET`s for members of shared wallets arrive with #16 if needed.

## Web screens

Glossary: หมวดหมู่ / Category, หมวดหมู่ย่อย / Sub-category, รายจ่าย / รายรับ (DESIGN.md §11).

- **Account › หมวดหมู่** `/account/categories` (decided at the start of #7), a row under
  "สมุด": the current book's categories. At the top, the current book (icon + name),
  tapping it opens the book switch sheet. Tabs รายจ่าย / รายรับ with every category counted
  (hidden ones too), then "หมวดหมู่ทั้งหมด" and the list: parents (40px badge, name, "รอ sync"
  on a pending row) with their children indented under them. A hidden one (rule 7) **stays in
  its place** (#27, owner's choice L1): its badge faded, its name muted and "ซ่อนอยู่", or
  "ซ่อนตามหมวดหมู่หลัก" for a child of a hidden parent. "หมวดหมู่ทั้งหมด" is the list toolbar (DESIGN.md §6, [mock-up](mockups/list-add.html)): ⇅ and ＋
  "เพิ่มหมวดหมู่" (the tab's type; gone at 200, with a line under the list saying why), sticking
  under the header as the list scrolls; with no category in the tab, "เพิ่มหมวดหมู่" is the empty
  state's button. Tap a row to edit it. The ⇅ button ("จัดลำดับ") or holding a row switches to
  the order mode (rule 10, DESIGN.md §8; [mock-up](mockups/reorder-mode.html)), hidden ones
  moving with the rest; ✓ in the same place leaves it.
- **Category form** (a compact sheet, DESIGN.md §6): row 1 the icon on its colour and the name;
  row 2 the type (รายจ่าย / รายรับ, segmented; read-only for a child, or for a parent with
  children); row 3 "หมวดหมู่หลัก" (none or a parent, opening a picker view in the same sheet with
  the type's top-level categories). The icon opens the "ไอคอนและสี" view (swatches, then the
  catalogue grouped by meaning). Save is the one button at the bottom. The header holds only ✕
  (‹ back in a copy, to the category it came from). In edit mode a "จัดการหมวดหมู่" group of
  **action rows** (#26, DESIGN.md §6) closes the form, each an icon, a label and one muted line;
  a row that can't apply is hidden:
  1. **Copy** (rule 16), "เพิ่มหมวดหมู่รายรับ/รายจ่าย"; not for a hidden one.
  2. **Move transactions** (export.md rules 7–10), while it is in use (it has transactions),
     "ย้ายธุรกรรม", with "ย้าย n รายการไปหมวดหมู่อื่น เลือกเฉพาะบางกระเป๋าได้".
  3. **Merge** (rule 15), "ผสานหมวดหมู่" ("ย้ายธุรกรรมทั้งหมดไปหมวดหมู่อื่น แล้วลบหมวดหมู่นี้"), while there is a target and it has
     transactions or children.
  4. **Hide** "ซ่อนหมวดหมู่" ("ไม่ให้เลือกในทุกกระเป๋า แต่ยังอยู่ในประวัติและรายงาน", or
     "ซ่อนพร้อมหมวดหมู่ย่อย n รายการในทุกกระเป๋า" for a parent) / **show** "แสดงหมวดหมู่" (rule 7).
     The form stays open, undo in the toast.
  5. **Delete**, always last and red (a confirm view). When it can't run it stays, faded, with
     the reason as its line: "ลบหมวดหมู่นี้ไม่ได้เพราะมีหมวดหมู่ย่อย n รายการ …" or "หมวดหมู่นี้มี
     ธุรกรรม n รายการ จึงลบไม่ได้ ซ่อนหรือผสานเข้าหมวดหมู่อื่นแทนได้".

  Every row is disabled while the device can't write (rule 14). "Fix" of a rejected op opens it
  (`FIX_ROUTES` → `/account/categories?fix=<opId>`). Closing never asks: unsaved input goes with the sheet.

- **Category picker** (#8.1): in the transaction form, the chosen wallet's used, shown
  categories of the chosen type, children in their parent's tinted panel (the same
  panel in Account › หมวดหมู่ and the wallet's "หมวดหมู่ที่ใช้", owner's choice "3+4").
- **Wallet form** (7.2): a "หมวดหมู่ที่ใช้" row under "ไม่รวมในยอดรวม" (create and edit), drawn
  like "หมวดหมู่หลัก": the label left, "ทั้งหมด" or "ไม่ใช้ n" right (n = the book's shown
  categories off here, children of an unused parent included), a ›. It opens a view in the
  same sheet (‹ back, no bottom button, no explanation line): tabs รายจ่าย / รายรับ, then the
  master switch "ใช้ทุกหมวดหมู่รายจ่าย" / "ใช้ทุกหมวดหมู่รายรับ" ("ใช้ n จาก m หมวดหมู่", or
  "ไม่ใช้หมวดหมู่ใดเลย" at 0; the tab shown only), then the wallet's book's shown categories,
  parents with their children indented, a switch each (on = used; a child of an unused parent
  shows off, locked, "ไม่ใช้ตามหมวดหมู่หลัก"). The choice is part of the form, saved with its
  one button.
- **Merge** (7.3, rule 15; mock-up: [mockups/category-merge.html](mockups/category-merge.html)): the
  "ผสานหมวดหมู่" action row (`lucideMerge`, #26), also the title of its views. Views in the same sheet:
  - `merge` ("ผสานเข้ากับ", ‹ back, no bottom button): the type's shown top-level categories
    with their shown children in the tinted tree (DESIGN.md §6); every row can be tapped except
    the source and its own children (left out). A sub-category's own parent sits first with
    "หมวดหมู่หลักของตัวเอง". Tapping a row goes to the confirm view.
  - The confirm step (‹ back, a destructive "ผสาน" button): "ผสาน “กาแฟ” เข้ากับ “ร้านอาหาร”
    หรือไม่", then one line per effect: "ย้ายธุรกรรม n รายการไปที่ “ร้านอาหาร”"; for a
    top-level source with children the segmented choice "ย้ายหมวดหมู่ย่อย" / "รวมทั้งหมด" with
    "หมวดหมู่ย่อย m รายการย้ายไปไว้ใต้ “X” (k รายการรวมกับชื่อเดียวกัน)" or "หมวดหมู่ย่อย m
    รายการรวมเข้า “X” ด้วย"; "“กาแฟ” จะถูกลบ การผสานนี้ย้อนกลับไม่ได้ และจะมีผลกับอุปกรณ์อื่นของคุณด้วยหลัง sync". After the write the sheet closes
    and the toast says "ผสาน “กาแฟ” เข้ากับ “ร้านอาหาร” แล้ว" (no undo).
- **Category form** (7.2): row 4 "ใช้ในกระเป๋า" (shown while the book has an open wallet):
  "ทุกกระเป๋า", "n จาก m กระเป๋า", "ไม่ได้ใช้ในกระเป๋าใด" (0) or "ซ่อนอยู่" (a hidden one,
  rule 7), opening a view with the master switch "ใช้ทุกกระเป๋า" ("ใช้ n จาก m กระเป๋า" or
  "ไม่ได้ใช้ในกระเป๋าใด"), then the book's open wallets with a switch each (a wallet that
  doesn't use the chosen parent shows off, locked, "ไม่ใช้ตามหมวดหมู่หลัก"). Saved with the
  category.

## Interactions

- **Book**: `categories.bookId`; the default set comes with a new book (rule 8); deleting
  a book takes its categories (rule 12).
- **Wallet**: `wallets.unusedCategoryIds` (7.2, rule 13).
- **Transaction (#8)** requires `categoryId`; the category's `type` decides whether the amount
  counts as income or expense. Reports and budgets group by category; a parent's total includes
  its children.

## Open questions

Settled at the start of 7.3 (owner; mock-up of the views:
[mockups/category-merge.html](mockups/category-merge.html)): a category merges into **any**
category of the same book and type (top-level or sub-category, except itself and its own
children), as in Money Lover; the **server** moves the transactions when the merged tombstone
lands (one op, no network needed to merge, rule 15); shared wallets (#16) stay on the roadmap,
since a merge only meets an unmoved row when one user's two devices are both offline.

Also settled (owner, at the start of 7.3): an archived source may merge, the target may not;
a clashing child merges into the same-named child, and one whose move is refused (a clash
another offline device made) is merged into the target by the server; merged ids leave the
wallets' lists and the target keeps its own hidden state; a confirm view, no undo. Moving one
wallet's transactions to another category (and hiding the old one there) is not a merge: it
is #15's move ([export.md](export.md) rules 7–10).

Settled at the start of #27 (owner, mock-up [mockups/archive-cleanup.html](mockups/archive-cleanup.html)):
one "ซ่อน" for a category, stored as a status on its row (`isHidden`) so it syncs like any
column; it is off in every wallet, and "not used here" stays per wallet under its own name
(ไม่ใช้). A hidden category keeps its name (a new one with the same name is refused) and counts
toward the 200. The list keeps hidden ones in place (L1). The columns were renamed rather than
kept under the old names, so the code reads the same as the UI.

Settled at the start of 7.2 (owner): rule 13's details (a parent's id only, archived ids kept,
a type may be hidden entirely, the row in create and edit), and the book delete confirm
counts categories too (rule 12). Settled while building 7.2 (owner, from mock-ups): no
explanation line in the categories view, the category form chooses its wallets too, the buffet
icon became a chafing dish (the other drawings kept as icons of their own).

Settled while building 7.1 (owner, from mock-ups): white glyphs on every user colour (DESIGN.md
§3); the Account tab became grouped rows that open pages (option A1), so หมวดหมู่ is one of
them. The default set's colours are the darker palette.

Settled at the start of #7 (owner): split into 7.1 / 7.2; the default set follows the app's
language at creation; manage screen at Account › หมวดหมู่ with the current book at its top;
hiding per wallet is a `wallets` column; a refused book create groups its child rows under one
sync-sheet item. Proposed with the revision (change on request): archived categories hold no
name (rule 2), 200 per book (rule 11), a pulled parent tombstone takes its children (rule 6),
unarchiving a parent brings its children back (rule 7). #27 changed rules 2, 7 and 11.
