# Book link

> Status: **Built** (#34) — API `src/features/book-link/`; web `core/book-link`,
> `features/book-link` (the public page `/b/:token`), `features/account` (`book-link-sheet`,
> `book-link-range`, `book-link-row`, on Account › แชร์กระเป๋า and Account › ลิงก์ที่แชร์).
> Mock-ups: [book-link.html](mockups/book-link.html) (S1–S5), [book-link-2.html](mockups/book-link-2.html)
> (the page, C1), [book-link-3.html](mockups/book-link-3.html) (its period, A),
> [book-link-4.html](mockups/book-link-4.html) (the owner's range, B).

## Purpose

"ลิงก์ดูสมุด": one person keeps the money of a group (a trip's pool, a house) and everyone else
follows it from a link, without the app or an account. Unlike a report's link ([report.md](report.md)
rule 19), which keeps the figures as they were sent, this one reads the book each time it opens.

## Out of scope

- Writing anything, or seeing who shares: that is sharing with a member ([sharing.md](sharing.md)).
- Working offline, or keeping anything on the reader's device.
- Transfers and debts as rows: their money is folded into the opening (rule 4).

## Data model

**`book_links`** (`api/src/core/database/schema/book-link.ts`, migrations `0027`–`0029`), on the
server only, never synced: the owner, the book, the token's hash, `walletIds`, `showTransactions`,
`showNotes`, `showFrom` / `showTo` (`YYYY-MM-DD`, null = no limit), `createdAt`, `expiresAt`. Rows go
with the account and the book, and when cancelled or expired.

## Business rules

**The link**

1. Only the book's owner makes one, with at least one **open** wallet of that book (all ticked at
   first). A wallet made later isn't added by itself; one archived or deleted since is left out, and
   with none left the link stops opening.
2. It lasts **1, 7 (default) or 30 days**. While it still opens, its owner can **renew** it (so many
   days from now) and change what it shows; the address stays the same. An ended link can't be
   renewed.
3. At most **20 open links** per user, report links included (`BOOK_LINK_LIMIT`). The token is
   random and only its hash is stored, so the address is shown **once**, as it is made. Expired,
   cancelled and never existed read the same. Expired rows are deleted by the daily cleanup
   ([auth.md](auth.md) rule 20). A demo can't make or change one ([demo.md](demo.md) rule 9).

**What it shows**

4. Per currency, over the days read: opening + income − expense = what is left. The opening holds
   the wallets' starting balances, everything before those days, and transfers and debt entries up
   to their end. So a month's opening is the month before's balance plus that month's own transfers.
   Rows left out of reports count here: what is left has to add up.
5. Categories are top level, sub-categories' money included. Transactions are the **500 newest** of
   the days read, cut at a whole day, with how many more there are.
6. **Never** sent: who the owner is, the wallets' names, ids. Without แสดงธุรกรรม the transactions
   aren't sent at all, and without แสดงโน้ต their notes aren't; neither is just hidden.
7. **ช่วงที่ให้ดู** (`showFrom` – `showTo`): transactions outside it aren't sent. Money from before it is
   in the opening as one figure; money after it isn't told at all, so the balance is that of the last
   day. The API keeps every request inside the range, whatever days are asked for.
8. The ready-made ranges (เดือนนี้, 3 เดือนล่าสุด, ปีนี้) are saved as **their first day** and don't move on
   with the months. They have no last day; only กำหนดเอง can have one.

**The reader's period**

9. The reader picks a period as in the app (day, week, month, quarter, year, all, custom). It opens on
   **this month**; on **ทั้งหมด** when the transactions fit in 31 days (a trip over a month's end would
   be cut in half) or when the link has a last day (its owner picked the days to look at).
10. Only periods that can hold something are offered: from the first day with a transaction, up to
    the link's last day, and อนาคต only with transactions ahead.

## Endpoints

| Method | Path               | Auth   | What                                                                                                                          |
| ------ | ------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/book-links`      | user   | makes one → `{ id, token, createdAt, expiresAt }`; `403` in a demo, `409 BOOK_LINK_LIMIT` / `BOOK_LINK_WALLETS_INVALID`       |
| GET    | `/book-links`      | user   | their open links, newest first, with what each shows                                                                          |
| PATCH  | `/book-links/:id`  | user   | `{ days }` renews; the whole view (`walletIds`, `showTransactions`, `showNotes`, `showFrom`, `showTo`) changes what it shows |
| DELETE | `/book-links/:id`  | user   | cancels it; `404` when it isn't theirs or is gone                                                                             |
| POST   | `/book-links/open` | public | `{ token, range, wholeIfShort }` → the book on those days; `404` for any that doesn't open. Never cached                      |

The token goes in the body, as request logs keep addresses.

## Web screens

- **Account › แชร์กระเป๋า** ([sharing.md](sharing.md)): the card "สร้างลิงก์" makes one; the book's links are
  the last rows of "ใครเข้าถึงสมุด … ได้บ้าง", told apart by their days ("สร้าง 24 ธ.ค. · ถึง 31 ธ.ค. 2026").
  A link's icon is teal (`--book-link`) wherever it is listed. **Account › ลิงก์ที่แชร์** lists the links of every book beside the report links.
- **The sheet**: ช่วงที่ให้ดู first, then the wallets, แสดงธุรกรรม / แสดงโน้ต, how long it lasts. The range is
  one row (its name, its days, how many transactions, counted on the device) that **slides open** to
  the choices, each with its first day, and folds up once one is chosen. กำหนดเอง slides out ตั้งแต่ and
  ถึง; ถึง reads "ล่าสุด" until a day is set, and ✕ clears it. A click anywhere on a date opens the
  calendar, with a mouse too. Once made: the address, คัดลอก and ส่งลิงก์. An existing link adds until
  when, renewing (at once, apart from บันทึก) and ยกเลิกลิงก์, asked once more.
- **The page** (`/b/:token`, public, outside the shell, no way into the app): the period strip and its
  unit button on top, a sideways swipe moves it; a card with the book, what is left and how much of
  the money was spent ("ใช้ไป x จาก y"), one part per currency; when it was last updated and how long
  the link lasts; then ธุรกรรม | หมวดหมู่. A period that is over reads "คงเหลือ ณ 30 พ.ย.". While another
  period loads, the one on show stays, dimmed; if it fails, the strip goes back to it. Search engines
  are told not to index it (`web/vercel.json`).

## Interactions

- Reads books, wallets, categories, transactions, transfers and debt entries through
  `@/core/database`; `other-money.ts` (transfers and debts per wallet) is shared with sharing, and
  `link-count.ts` (the limit) with report links.
- The strip, its unit menu and the custom sheet are the app's own (`shared/components/period`), but
  not `PeriodService`: that one belongs to the book in use on the device.

## Decisions

- **Read live, not a snapshot** (owner, 2026-12): nothing is kept on the reader's device.
- **The page is C1** (owner, 2026-12): name left, balance right; the first card was too tall.
- **The app's own period picker** (owner, 2026-12), month first, in place of a ‹ month › switch. On top,
  so the whole page follows it, not under a balance that stands still (B).
- **One row that slides open for the range** (owner, 2026-12, B), not a row of chips (A), and a last day
  beside the first. Two buttons and a day-by-day arrow were hard to use.
