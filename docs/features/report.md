# Report

> Status: **Built** (#10): every figure is computed on the device from the local database. The API
> has a part in sharing by link only (rule 19, `src/features/report-link`). Web: `core/report` (`ReportService`), `features/reports` (the tab,
> `/reports/category/:id[/:sub]`, `/reports/excluded`), the Transactions header in its
> `reports` view. Mock-up: `docs/features/mockups/report.html` (three rounds). The สุทธิ view
> (#30, rule 17): mock-ups `report-net.html`, `report-net-2.html`, `report-net-3.html`,
> `report-net-4.html`. Sharing a category report (rule 18): mock-ups `report-share.html`,
> `report-share-2.html`; by link (rule 19): `report-share.html` C1–C4, `core/report-link`, the public
> page `/s/:token` and Account › ลิงก์ที่แชร์ (`features/account/pages/links-page`).

## Purpose

The Reports tab answers "where did the money go?" for a period: how much came in and went out,
which categories took it, and how this period compares with the ones before. It reads the same
transactions as the Transactions tab and never stores a total (ROADMAP → Money & data).

## Out of scope

- Budgets (in the backlog since #10), events / trips (#14), the Excel export (#15, [export.md](export.md); search and filters were dropped).
- Converting between currencies (ROADMAP → Backlog "FX / multi-currency reports"): every figure
  is in one currency at a time.
- Shared wallets seen as a member (#16): the report covers the signed-in user's own wallets.
- A report by wallet or by note / payee, and charts of balances over time (later, if asked).

## Data model

A report has no table of its own and no column. It reads, for the current book:

- `transactions` (live, `excludeFromReport = 0`) joined to `categories` (`type`, `parentId`,
  name, icon, colour; archived ones included) and `wallets` (`currencyCode`);
- `transfers` only for ยอดเริ่มต้น / ยอดสุดท้าย (rule 9), never for income or expense
  (transfer rule 5).

A link (rule 19) is a row of **`report_links`** (migration `0026`), on the server only, never synced:

| Column      | What                                                                    |
| ----------- | ----------------------------------------------------------------------- |
| `id`        | uuid, used to list and cancel                                           |
| `userId`    | who made it; `onDelete: 'cascade'`                                      |
| `tokenHash` | SHA-256 of the token in the link, unique; the token itself isn't stored |
| `content`   | JSON: the report as the device sent it                                  |
| `createdAt` | epoch ms; the "ข้อมูล ณ" day                                              |
| `expiresAt` | epoch ms                                                                |

## Business rules

1. **What counts** is transaction rule 11: income = Σ amount of income-type rows, expense =
   Σ amount of expense-type rows, net = income − expense, over the chosen period and wallets.
   `excludeFromReport` rows and **transfers are left out** (transfer rule 5). Archived wallets
   and categories still count (wallet rule 6, category rule 7); categories hidden in a wallet
   too (hiding is for the picker only).
2. **Wallets**: "ทุกกระเป๋า" = the book's wallets without `excludeFromTotal`, and credit
   cards, archived ones included (transaction rule 11, [credit-card.md](credit-card.md) rule 2:
   so rule 9's balances include what the cards owe); one wallet can be chosen instead, an
   excluded one included.
3. **One currency at a time**: every figure, chart and percentage is in one currency, never
   added across currencies (ROADMAP → Money & data). See Q6 for how a view with several is
   shown.
4. **By category**: a **top-level category's total includes its sub-categories'**
   (transaction.md → Interactions). The breakdown lists top-level categories of one type
   (รายจ่าย or รายรับ), largest first, each with its amount and its **share** of the type's
   total for the period (shares are rounded for display; the amounts are exact).
5. **Recorded on the parent itself**: a transaction may be saved on a top-level category that
   has children. In the parent's breakdown that money is its own row, under the parent's own name (Q4),
   so the children's rows plus that row always add up to the parent's total.
6. **A category with nothing in the period** isn't listed. A merged category (7.3) is a
   tombstone whose transactions already moved to its target, so it never appears; its money
   shows under the target.
7. **Trend** (owner, 2026-11, replacing "the chosen period and the ones before it"): the
   chosen period **split into its months**, income and expense per part, same wallets and
   currency, so nothing on the tab comes from outside the chosen period. A quarter is 3
   months, a year 12; a custom range is split by month up to 12 months, by quarter up to 36,
   else by year, the first and last part cut to the range; "ทั้งหมด" and "อนาคต" like a custom
   range. A period inside one month (the month unit, a short custom range) and a day or a week
   (even one across two months) have **no trend**.
8. **Periods and dates** are the Transactions tab's (`period.ts`): weeks start on Monday,
   ค.ศ. in both languages, `occurredOn` is a calendar date with no time of day. Since 2026-11
   the two tabs share **one chosen period** (Q2): every unit of the Transactions tab, "อนาคต"
   too, and a period chosen on either tab is the other's.
9. **Balances** (E1): **ยอดเริ่มต้น** / Starting balance = the wallets in view's balance
   (transaction rule 12, transfers and `excludeFromReport` rows included) at the end of the day
   before the period, **ยอดสุดท้าย** / Ending balance = at the end of its last day. So ยอดสุดท้าย
   − ยอดเริ่มต้น = net + the view's transfer net + the `excludeFromReport` rows' signed sum. On
   "ทุกกระเป๋า" it's the wallets of rule 2 (archived ones too). Every report
   period has both ends (`closedRange`): "ทั้งหมด" runs from the book's first row to its last
   one or today, whichever is later; "อนาคต" from the 1st of next month to the last row, at
   least to the end of next month.
   They are named in the Finance tab's words (owner, 2026-12,
   [mock-up](mockups/report-balances.html) A). On "ทุกกระเป๋า": **ยอดรวม** (without the cards), and
   under it **หลังหักหนี้บัตร** (with them) while the cards aren't at 0 at either end. The second is
   the one that moves by สุทธิ. One wallet: **ยอดเงิน**; one card: **ค้างจ่าย** (up = owes more), or
   ยอดเงิน when it was paid more than it owed. The end is the Finance tab's figure when the period
   holds every row; หลังหักหนี้บัตร also differs from it with an overpaid card or an archived one that
   still owes, which that tab leaves out and a report can't without breaking the sum above.
10. **Average expense per day** (E3) = expense ÷ the period's days, rounded half up to the
    minor unit; for the current period, the days up to today. Shown for periods of more than
    one day with some expense, never for a period that starts after today ("อนาคต").
11. **Left out** (E5): when the period has `excludeFromReport` rows, a line "ไม่รวมในรายงาน n
    รายการ" with their signed sum opens a page listing them, so a low total is explained.
12. **Previous period** (E4): a category page compares with the same category in the period
    before (same unit and length, same wallets): the change in words, an amount, not a
    percentage ("มากขึ้น 900.00" / "น้อยลง …" / "เท่าเดิม"), over the period's dates ("จาก ก.ย.
    2026"), since "เดือนที่แล้ว" would clash with the chip of that name. None when the period
    before had nothing. The summary has **no** "% against the previous period" (E2, declined by
    the owner). Until rule 18 the card also said the earlier figure itself.
13. **A category page lists the rows it counts** (not `excludeFromReport` ones, which have
    their own page, rule 11), in the chosen currency, so its list adds up to its total.
14. **Empty**: the tab shows the empty state only when the period has no income, expense,
    left-out row or transfer in view; a wallet with only transfers (savings) still gets its
    summary, since its balances moved.
15. **Tag filter** ([tag.md](tag.md) rule 9): one or more tags (any of them) or "ไม่มีแท็ก" for the whole tab and its
    category and "ไม่รวมในรายงาน" pages; transfers and debts count 0 and the balances hide while
    it is on.
16. Nothing in this tab writes, except through the transaction sheet a row opens (its own rules
    apply). Works the same offline, on what the device has pulled.
17. **สุทธิ view** (#30, owner 2026-12): the breakdown shows รายรับ, รายจ่าย or **สุทธิ**. สุทธิ
    pairs the top-level income and expense categories of the **same name** (trimmed, case
    ignored; a friend paying back food goes in an income category also named "อาหาร") into one
    row of income − expense, both types in one list, furthest from 0 first; a category with no
    namesake is a row alone, a pair that nets to 0 isn't listed. The rows add up to the
    summary's สุทธิ. A row takes the name, icon and colour of its side with more money
    (expense on a tie) and opens that side's category page. The choice is a device setting
    kept in localStorage (`tpn-report-view`), รายจ่าย the first time.

18. **Sharing a category report** (owner, 2026-12): the category and sub-category pages make a
    **picture** (PNG) of the report, on the device, offline too. It is drawn from the data, not a
    screenshot, so it has no menus and a long list is whole.
    - It says the category, the period, the currency, the amount, the sub-categories with their
      shares, "ข้อมูล ณ <day>" and the app's name. **Never** the share of all spending or the
      change from the period before: with either, the reader could work out the owner's whole
      spending. Nor who shares it, nor the wallets.
    - **แสดงธุรกรรม** adds the transactions with their days and notes; **off every time** the
      sheet opens. At most the **50 newest**, then "และอีก n รายการ"; a day's net still counts all
      of its rows. Days go by weekday, never "วันนี้": the picture is read later.
    - It wears the theme and mode in use. A phone opens its share sheet, a computer saves the
      file (as the export, export.md rule 3); "คัดลอกรูป" where the browser can copy a picture.
    - Nothing to share, no button: a period without rows.
19. **Sharing by link** (owner, 2026-12): the same report as a page that anyone with the link reads
    without signing in.
    - **A snapshot**: the device sends the figures and the server keeps them as they were, so the
      page doesn't follow later edits ("แชร์เมื่อ <day>") and the API repeats no report rule.
    - It holds what the picture holds (rule 18) and **never** the share of all spending, the change
      from the period before, who shares it, or the wallets. The API refuses any other field.
      Without แสดงธุรกรรม (off every time) the transactions **aren't sent**, not just hidden.
      With it, the **500 newest**, cut at a whole day so each day's net is right, then "และอีก n
      รายการ" (a single longer day is cut).
    - It lasts **1, 7 (default) or 30 days**, at most **20 open links** per user, links to a book
      included (`REPORT_LINK_LIMIT`, [book-link.md](book-link.md) rule 3). Expired ones stop opening at once and are deleted by the daily
      cleanup (auth.md rule 20).
    - The token is random and only its **hash** is stored, so the link is shown **once**, when it is
      made. The page sends the token to the API in a request body, as its request logs keep addresses.
    - **Cancelling** (Account › ลิงก์ที่แชร์) deletes it at once. Expired, cancelled and never existed
      all read the same: "ลิงก์นี้ใช้ไม่ได้แล้ว".
    - Making, listing and cancelling need the network. A **demo** can look at the link side but not
      make one (demo.md rule 9). Deleting the account deletes its links.

## Volume

Up to tens of thousands of rows (transaction.md → Volume). Every figure is **one aggregate
query** through the (`book_id`, `occurred_on`) index, never a scan of every row into memory:

- summary: the existing `TransactionService.summary` (`GROUP BY currency, type`) plus one
  aggregate for the left-out rows and one per balance (`UNION ALL` of the transactions and both
  sides of transfers up to a day, `GROUP BY` currency);
- by category: `GROUP BY` the top-level id (`coalesce(c.parent_id, c.id)`) of one type and
  currency; a parent's split groups by `category_id` within it;
- trend: one aggregate over the covered span, each row put in its period by a `CASE` on
  `occurred_on` (any unit), `GROUP BY` period and type;
- a drill-down list is `TransactionService.list` with a filter (categories, counted or left
  out, currency), drawn 100 rows at a time like the Transactions tab.

**Checked in #10** with 20,000 rows over 3 years (Playwright, `npm run build`): the first pull
≈ 3.4 s, opening the tab ≈ 0.12 s, switching month or year 0.09–0.15 s, a whole year of one
category (3,283 rows) ≈ 0.28 s, back to the tab ≈ 0.06 s. The Transactions tab measured again
after #9: switching month ≈ 0.10 s, "ทั้งหมด" ≈ 0.47 s, the next 100 rows ≈ 0.08 s.

## Endpoints

The tab reads the local database only. Sharing by link (rule 19):

| Method | Path                 | Auth   | What                                                                                                                  |
| ------ | -------------------- | ------ | --------------------------------------------------------------------------------------------------------------------- |
| POST   | `/report-links`      | user   | `{ days, report }` → `{ id, token, createdAt, expiresAt }`; `403` in a demo, `409 REPORT_LINK_LIMIT`; body up to 1 MB |
| GET    | `/report-links`      | user   | their open links: name, period, with transactions or not, until when                                                  |
| DELETE | `/report-links/:id`  | user   | cancels it; `404` when it isn't theirs or is gone                                                                     |
| POST   | `/report-links/open` | public | `{ token }` → the report, `createdAt`, `expiresAt`; `404` for any that doesn't open                                   |

## Web screens

Owner's choices in #10 (mock-up rounds 1–3); how they look is under **Look** at the end.

- **Reports tab** (`features/reports`, lazy):
  - header: the Transactions tab's (book icon, the **wallet switcher** in the centre, sync
    icon), the same chosen wallet (Q3); the unit button at the right end of the period chips has the
    Transactions tab's units (Q2: วัน / สัปดาห์ / เดือน / ไตรมาส / ปี / ทั้งหมด / กำหนดเอง…),
    one choice for both tabs kept per book on the device; custom opens the shell's range sheet;
  - the **period chips** of the Transactions tab (`09/2026 · เดือนที่แล้ว · เดือนนี้ · อนาคต`),
    the same chosen period, a sideways swipe moves it on both tabs. Changing it slides everything
    under the first card in from that side, as the Transactions list (DESIGN.md §8; the category
    pages too, owner 2026-12); the first card stays and its figures roll;
  - **currency chips** (flag + code) right under the period chips, only when the view has
    more than one currency (Q6; on top since #23, mock-up `report-currency.html` B): the
    whole page below is the chosen currency, in the book's wallet order (currency rule 6);
    "ทุกสกุล ›" at the row's end opens the currency overview (#24,
    [currency-overview.md](currency-overview.md));
  - the **summary card** (H1, reordered by the owner in 2026-11: what came in and went out is
    what a report is read for), **one**, for the chosen currency: the period's name ("อนาคต" and
    "ทั้งหมด" by the chip's word), "·", the
    currency's flag and code (always, one currency too), and at its right the **tag filter**
    chip (tag.md → Web screens; owner 2026-12: in the card, not a row of its own), รายรับ / รายจ่าย as
    the headline in tiles tinted with the money colours (↙ / ↗ beside the word); the tiles
    show figures only since #30 (from #23 B until then they were buttons that chose the
    breakdown, which users didn't see as pressable), then
    "สุทธิ" on one line, the balances under a rule, ยอดเริ่มต้น › ยอดสุดท้าย a line each (rule 9; the
    two words for screen readers, 2026-12), then small chips only when they say something:
    "เฉลี่ยรายจ่าย 755.84/วัน", "โอนเงิน −5,000.00", "ไม่รวมในรายงาน 2 รายการ −1,500.00 ›" (a link to its page);
  - the **by category card** (Q1-B), right under the summary (what the money went on comes
    second): since #30 no heading (the summary already says the totals) and, across its top
    (full width since 2026-12, like every segmented track), a **switch of three icons**, ↙ รายรับ, ↗ รายจ่าย, ± สุทธิ (radios named for screen
    readers; the chosen one filled with its colour, green, red or the text colour). รายรับ /
    รายจ่าย: a thin bar split by category, then the top-level categories largest first: badge,
    name, amount, a bar of its size in its colour, the share, and "2 หมวดย่อย" / "เก็บถาวร"; a
    row opens the category page. สุทธิ (rule 17): "← จ่ายสุทธิ · รับสุทธิ →" over the rows,
    each with its signed amount in the money colour and a bar growing from the middle (left
    red, right green), and "จ่าย 1,300.00 · รับ 400.00" under a row only when both sides have
    money;
  - the **trend card** last, only for a period longer than a month, never a day or a week
    (rule 7): "รายเดือน"
    (รายไตรมาส, รายปี for a long custom range), a pair of bars per part, a compact scale
    (`50K`); tapping a pair **shows its figures** above the bars ("มี.ค. 2026 · รายรับ … ·
    รายจ่าย …", that pair full strength and outlined, the others faded) and never changes
    the chosen period; tapping it again clears it. Each pair is a button naming its part and
    both amounts;
  - an empty period: `app-empty-state` "ยังไม่มีธุรกรรมในช่วงนี้" with "เพิ่มธุรกรรม" (rule 14).
- **Category page** (`/reports/category/:id`, the header ‹ and the category's name; same
  period, wallet and currency; the chips and swipe work here too):
  - a card (the page's `tpn-hero`; H3 of three, owner 2026-12, replacing a centred one of six
    lines), lit from its badge's corner by the category's own colour (Liquid Glass: stronger in
    dark mode). **Top**: the 44px badge; beside it the category's name semibold ("อาหาร › กาแฟ" on a
    sub-category's page), and under it the total
    `text-3xl` in the type's colour, rolling when it changes (DESIGN §8). The currency is named
    beside the name only when it isn't baht (owner, 2026-12: the Reports tab's card says it, and
    the page reads lighter); a shared picture or page always names it; the **share** button in
    the top-right corner (rule 18; in the card, not the header, owner 2026-12). **Below** a
    hairline two parts side by side, a figure over what it is: "89.7%" / "ของรายจ่าย" and "↗ มากขึ้น
    900.00" / "จาก ก.ย. 2026" (rule 12); with the first alone, one line. The period isn't said: the
    chips above do;
  - the **share sheet** (`features/reports/components/share-sheet`): the preview is the very file
    that is sent, scrolling on its own; the แสดงธุรกรรม switch, which brings the transactions
    into the preview; คัดลอกรูป and แชร์รูป (บันทึกรูป on a computer), off until the picture matches the
    switch. The picture's card is the top half of the page's, with the period added. **รูป | ลิงก์**
    is the header switch (DESIGN.md → Sheets and forms; รูป first every time) and the content
    slides with it. **ลิงก์**: the preview is the page the reader will see, แสดงธุรกรรม, "ลิงก์ใช้ได้" 1 / 7 /
    30 วัน with the date it ends, and สร้างลิงก์; then a second view, "สร้างลิงก์แล้ว", with the link,
    what it holds, until when, คัดลอก and ส่งลิงก์ (where the browser can share). Offline or in a
    demo สร้างลิงก์ is off, with a line saying why;
  - for a parent with sub-categories: "หมวดหมู่ย่อย" as the same split list, with
    its own money as a row under its own name, with no hint line (Q4);
  - "ธุรกรรม n รายการ" and the day cards of the Transactions tab (rule 13); a row opens the
    transaction sheet.
- **Sub-category page** (`/reports/category/:id/:sub`, `sub` = a child's id or `direct`):
  "อาหาร › กาแฟ" over the total, its share of the parent, the rows; ‹ goes back to the parent's
  page. For `direct` (the parent's own money) the header and the line read the parent's name,
  with a tag "ไม่รวมหมวดหมู่ย่อย" / "Without sub-categories" under it in a tint of its colour, so
  it isn't taken for the parent's whole page (owner, 2026-12: option C of three in a mock-up).
- **Shared report page** (`/s/:token`, public, outside the app's shell): the report card
  (`shared-report-card`, the same as the preview) and the language switch; no link into the app.
  The total's card ends with one line, "แชร์เมื่อ <day>" and "ลิงก์หมดอายุใน <n> วัน": hours on the
  last day, then "ไม่ถึง 1 ชั่วโมง", counted when the page opens; two lines where one doesn't fit.
  "ลิงก์นี้ใช้ไม่ได้แล้ว" when it is gone; another failure offers ลองใหม่. Search
  engines are told not to index it (`vercel.json`).
- **Account › ลิงก์ที่แชร์** (`/account/links`): the open links, each with its category and period, รวม
  ธุรกรรม or เฉพาะยอด, until when, and ยกเลิกลิงก์ (at once, no confirmation). Links to a book are a
  group of their own above them ([book-link.md](book-link.md)).
- **Left out page** (`/reports/excluded`, "ไม่รวมในรายงาน"): one line on what the switch does,
  then the period's left-out rows in day cards.
- **Look** (moved from DESIGN.md, 2026-12-12):
  - summary: the period's name small; รายรับ / รายจ่าย `text-xl` bold in tiles tinted
    `bg-income/10` / `bg-expense/10`, the amount coloured only when not zero; สุทธิ on one line
    under them, then under a rule a line per balance (its name muted, the start muted, the end
    semibold; what a card still owes in the expense colour), then `bg-muted` chips, the daily
    average first;
  - trend: a pair of bars per part in the money colours (4px rounded tops), a three-line
    compact scale, the line above the bars a muted hint or the tapped pair's figures; the tapped
    pair outlined in `ring-brand`, the others at 40%;
  - split list: the thin bar split by category with 2px gaps; rows a 40px badge, name and
    amount, a 6px bar of its size in the category's colour, the share, one muted note, ›;
  - view switch: a full-width `tpn-segmented` capsule of three 36px-high ovals with icons only, each icon in
    its colour (`text-income`, `text-expense`, `text-foreground`), the thumb
    (`app-switch-thumb`) slides to the chosen one and takes its colour on the way, that icon in
    `text-background`; Liquid Glass tints the thumb from `--tpn-tint` (`data-tint`);
  - net list: "← จ่ายสุทธิ · รับสุทธิ →" in the money colours, a 6px track with a mid line, the
    bar growing left (`bg-expense`) or right (`bg-income`).

Glossary: รายงาน / Report, รายรับ / รายจ่าย, สุทธิ / Net, ยอดเริ่มต้น / ยอดสุดท้าย (Starting /
Ending balance), หมวดหมู่หลัก / ย่อย (DESIGN.md §11).

## Interactions

- **Transaction**: the source of every figure (rule 1); its sheet edits rows from a drill-down.
- **Category**: type, parent and colour decide the grouping and the badges.
- **Wallet**: currency and `excludeFromTotal` decide which rows count (rules 2–3).
- **Transfer**: never income or expense (transfer rule 5).
- **Budget** (backlog) would reuse the by-category aggregate.

## Decisions

**Settled at the start of #10** (owner, round 1 of the mock-up):

- **Q1** by category = **B**: a thin bar split by category over a ranked list (top-level
  categories, largest first), each row with a bar of its share in the category's colour; the
  badge + name carry identity (user colours may repeat). Charts are **our own SVG**, no chart
  library.
- **Q2** period: ~~month (default), quarter, year, custom, its own choice, remembered per
  book~~ (changed by the owner in 2026-11: a month chosen on Transactions wasn't the month on
  Reports, mock-up `summary-period.html`): **one period for both tabs** (`PeriodService`), the
  Transactions tab's units and chips, "อนาคต" too (its rows counted like any month's, the
  empty state when it has none; no average per day, no previous period), the unit remembered
  per book, the chosen period kept while the app is open. Trend: ~~the last 6 months, 4 quarters or
  5 years ending at the chosen one; a tap on a bar chooses that period~~ (changed by the owner
  in 2026-11: data from outside the chosen period confused the month view, and a tap that
  moved the period shifted the bars under the finger): the chosen period's own months, none
  for a month; a tap shows a bar's figures (rule 7).
- **Q3** wallet: the same switcher and the **same chosen wallet** as the Transactions tab.
- **Q4** money on a parent itself: a row with the parent's name and badge (until 2026-12 it
  read "ไม่ระบุหมวดย่อย" / "No sub-category" with a hint; the owner found the parent's name
  clearer), among the children by amount, only when not zero; it opens those rows only.
- **Q5** drill-down: a **page in the tab** (‹ back); parent → sub-categories + all its
  transactions; sub-category → its transactions; a row → the transaction sheet.
- **Q6** currencies: the trend and breakdown one currency at a time with currency chips
  shown only when the view has more than one. Changed in #23 (owner, mock-up
  `report-currency.html`, B): the chips moved to the top and the summary is **one card**, of
  the chosen currency (several cards had no way to say which was which); the card names its
  currency; its income / expense tiles replace the breakdown's tabs (until #30, whose switch on
  the breakdown card took over the choice). Every currency side by
  side (option C) is the page **ภาพรวม** since #24 ([currency-overview.md](currency-overview.md)).
- **Q7** no API: computed on the device.
- **Extras**: E1 balances (labels **ยอดเริ่มต้น / ยอดสุดท้าย**, owner's wording, not
  ต้นงวด / ปลายงวด), E3 average per day, E4 the previous period on a category page (none for
  "ทั้งหมด" or "อนาคต"), E5 the
  "ไม่รวมในรายงาน" line. **Not** E2 (% against the previous period).

**Summary card**: round 2 (S1 a statement that adds up, S2 the balances on
their own card, S3 the net as the headline with paired tiles): the owner liked S3's look but
not its finish, and found S1 clear but long. Round 3 combines them: **H1** S3's headline and
tinted income / expense tiles, the balances as one line (ยอดเริ่มต้น → ยอดสุดท้าย), and small
chips for the average per day, โอนเงิน and ไม่รวมในรายงาน (only when not zero); **H2** the same
head with a "ยอดเงิน 61,200 → 71,250" row that unfolds S1's statement in place. The owner
chose **H1**.

**สุทธิ view** (#30, owner 2026-12, four mock-up rounds): users didn't see that the summary's
tiles chose the breakdown. Round 1 (`report-net.html`): A a ± toggle and one mixed list, B a
third "สุทธิ" tile with two groups, C a "หักเงินคืน" switch inside one type. Round 2
(`report-net-2.html`): C's list with the switch in the summary card; dropped, the netted list
read oddly. Round 3 (`report-net-3.html`): one choice of three with A's list; N1 a narrow third
tile, N2 a pill on the สุทธิ line, **N3** icons on the breakdown card. Round 4
(`report-net-4.html`): N3 with no heading, S1 icon + word or **S2 icons only**, both styles.
Chosen: N3 / S2, then (from the app) ovals on the top right; pairing by name only; the cross
link "รับคืน ฿1,000 · อาหาร (รายรับ) ›" on a category page was dropped.

**Sharing by link** (owner, 2026-12): a random token, not a JWT, so one link can be cancelled. In a
demo the link side was first hidden; the owner didn't find it and asked for it shown with the
button off, like Account's rows. รูป | ลิงก์ was first a full-width tab row; it became the ➕ sheet's
header switch, which takes no room from the preview. On the page the reader opens, the dates were
two lines above the report, then a card of their own, which read as a second heading; they became
the last line of the total's card (`report-share-3.html`, B of three), without the times.

**Decided while building** (owner, from the Playwright screenshots): the previous period is
named by its dates (rule 12); a wallet with only transfers shows its summary, not the empty
state (rule 14); a category page lists only counted rows (rule 13); every category is listed,
no "อื่น ๆ" fold; the report pages keep the chips; the average per day of the current period
counts up to today.

**Known**: until #23 several currencies were built but only seen in specs (only THB was
active); #23 switched on 25 and reworked the page for them (Q6).
