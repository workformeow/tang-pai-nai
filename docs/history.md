# Tang Pai Nai — History

What was built and decided, one section per feature or change, newest first. Moved out of
[`ROADMAP.md`](../ROADMAP.md) on 2026-12-11 so the roadmap stays short: it says what is built
and what comes next, and links here for the details. A section is written when its work lands
(ROADMAP → "How we build a feature", step 4) and isn't rewritten afterwards: where a later
change contradicts an older section, the newer section, the feature's doc and the code are
right. The step-by-step refactor plans of 2026-12 (`docs/plans/`) were removed once done; what
they kept on purpose is in `api/AGENTS.md` §1 and `web/AGENTS.md` §5 (Lint), and git has the
rest. Sections older than 2026-12-24 point at a feature doc's "Open questions" for what the
owner settled: that heading is now "Decisions" ("Open questions" keeps only what's still open).

This file holds 2026-12 on; sections up to the end of 2026-11 are in
[`history-before-2026-12.md`](history-before-2026-12.md). When this file passes ~1,000 lines,
the oldest month moves out the same way (`history-before-<yyyy-mm>.md`).

---

## Done: โปรด, never กรุณา (2026-12-26)

The sign-in e-mail said both in one paragraph and the boot page said กรุณา. Text only.
The rule: [thai-style.md](thai-style.md) → Tone.

- **โปรด in e-mails and on the boot page** (owner): shorter, and it suits a notice from a system.
- **Neither inside the app**: its lines are short and seen often.

## Done: One guide for Thai text (2026-12-26)

The Thai rules sat inside `web/DESIGN.md` §11, though e-mails, mock-ups and replies need them too.
Docs and two lines of text. The guide: [thai-style.md](thai-style.md).

- **Moved, not copied**: §11's Thai rules, set phrases and glossary live there now; §11 keeps the
  English rules and what stays English.
- **Added** general rules for natural Thai (from the owner's guide for another project, with this
  app's own phrases and examples) and a table of the shape of each kind of text.
- **Two texts fixed** to match (กรุณา on the signed-out page, สามารถ on the install page).

## Done: HC, the hero card on events and debts (2026-12-26)

The last two pages with the older centred card. Web only.
Specs: [event.md](features/event.md), [debt.md](features/debt.md); the look: `web/DESIGN.md` → Hero card.

- **One card, `app-hero-card`**: the category report, its shared picture and a shared book had three
  copies of the glow; they use it too, and the event and debt pages join them.
- **An event** shows its own icon and colour again. Income and net only with income; the wallet
  count is gone.
- **A debt** puts what is paid and when it is due side by side, the days left first, red once late.
- **Fewer explanations** (owner): the lines on how a debt counts were read as more confusing than
  helpful, so the debt page has none.
- **Wording** (owner): "เพิ่มเข้า / ไม่มี" replaces "ผูก / ไม่ผูก" for a row's event. The events and tags
  pages say, when empty, which of the two to use.

## Done: More events and debts in the demo (2026-12-26)

The demo had one event and one debt, too few to judge those pages by. API only, no migration.
Spec: [demo.md](features/demo.md) (rule 6, The seed).

- **Five events and six debts**, one of each shape their pages can have (income or not, a net above
  0, two currencies, still to come; on instalment, overdue, no due date, closed).
- **No event holds the day the demo starts**: every row the visitor adds would take it by itself.
- **Checked**: cash, the bank and savings never go below 0 for any start day of the year.

## Done: One template for the mock-ups (2026-12-26)

58 mock-ups had each drawn their own header, their own theme buttons and their own copy of the
colours. Docs only; no app code. How to make one: [mockups/README.md](features/mockups/README.md).

- **One template** (`_template.html`) and a shared `_kit/`: the same bar (mode, theme, style), header
  and order of sections everywhere; the body stays free. The choice of look is kept across mock-ups.
- **Colours and glass are linked from `web/src/styles`**, not copied, so a new mock-up looks like the
  app. The price: an old one follows a later change of colour, and a file can't be sent on its own.
- **46 older mock-ups have the shared bar and header**; their screens are as they were drawn. Each
  shows only the controls it was drawn for.
- **12 deleted** (git has them): rounds that were turned down or replaced by a later one, whose
  decisions are in the docs. This changes the rule of 2026-12-11 that every mock-up stays.

## Done: Solid primary buttons in Liquid Glass (2026-12-26)

Next to Classic, a page's main button looked washed out. Web only.
Spec: [style.md](features/style.md) (rule 6).

- **Primary buttons are the solid accent with a glossy top**, the look the keypad's ✓ already had.
  This replaces the 35% tinted glass; ➕ and the accent buttons stay glass.
- **Turned down** (mock-up `liquid-glass-9`): 50% tinted glass. Gold hardly changed in light mode
  and went muddy in dark mode.

## Done: A stronger backdrop (2026-12-26)

On a real iPhone the mist from the section below couldn't be told from a plain page. Web only.
Spec: [style.md](features/style.md) (rule 4).

- **From the light to the middle strength** of the mock-up (42% to 70%), the same in every theme.
- **It stops there**: small labels sit right on it, and in light mode they are at 4.5:1 (Plum, Gold
  Coin). An end-to-end test (`web/tests/backdrop.spec.ts`) fails if a theme or the strength goes past
  AA.

## Done: A calm backdrop for Liquid Glass, one back button (2026-12-26)

The gold glow in the top left corner of every page pulled the eye from the numbers. Web only, no
migration. Spec: [style.md](features/style.md) (rules 3 and 4).

- **The backdrop is a faint mist** in the theme's own shade (`--shade`, new), gone behind the list. The
  accent's glow stays on the sign-in pages only. The summary card dropped its gold corner too.
- **Midnight Gold and Indigo Night share one navy** (`--shade` and `--tint`) and differ by their accent
  only (owner): a violet backdrop for Indigo Night stood out too much.
- **The header is clear at rest and frosts once scrolled** (`tpn-scrolled`). This replaces the solid
  colour above the header from the fix below.
- **Turned down** (four mock-up rounds, the last is `liquid-glass-8`): a plain page, a fade from the foot (tried: too
  bright, then too faint to see), slanted panes of glass (tried), a plain fade from the top (tried:
  flat), a slanted fade (it brought the gold corner back to mind).
- **One back button**: the security, password, phone, PIN and delete pages had their own "‹" pill under
  the header's ‹, doing the same thing. Removed ([auth.md](features/auth.md)).
- **Not checked**: the iOS bounce on a real iPhone.

## Done: No glow box above the header on iOS bounce (fix, 2026-12-25)

In Liquid Glass, pulling a page down past its top on an iPhone showed a bright box above the header.
Spec: [style.md](features/style.md) (rule 4).

- **Cause**: the page's glow is fixed to the screen, while the bounce moves the header down; the
  header's solid top edge then cut the glow off in a straight line. Classic has no glow.
- **Fix**: the header's solid colour reaches up over the gap (`app-header::after` in
  `liquid-glass.css`). Off the screen at rest; Classic is untouched.
- **Turned down**: `overscroll-behavior-y: none`, which would lose the iOS bounce.

## Done: A new feature starts with a draft spec (docs, 2026-12-25)

Until now a feature was agreed in chat or on a mock-up, and its spec was written after the OK.

- **New feature without a doc** (owner): draft spec → HTML mock-up → code in rounds → the owner tests
  by hand → tests → docs. The draft settles scope and rules before anything is drawn.
- **Unchanged**: a change to an existing feature is agreed in chat or on a mock-up, and its doc is
  updated at the end; tests and docs still wait for the owner's OK.
- Steps: ROADMAP → "How we build a feature". Docs only, no code changed.

## Done: The sharing page is แชร์กระเป๋า again (fix, 2026-12-24)

"การแชร์" read as an abstract noun beside กระเป๋า, หมวดหมู่ and แท็ก, and didn't say what is shared. Wording
only, in the web and the API's invitation email; no migration. Spec: [sharing.md](features/sharing.md)
(Web screens).

- **The row and the page are แชร์กระเป๋า / Share wallets**, and so are the texts that send people there
  (no open links, the invitation email). This turns round the name given in "One page for sharing" below:
  a member and a link both open only the wallets ticked, and a new wallet isn't shared by itself.
- **Turned down**: "แชร์" alone (in a money app it can read as a วงแชร์, a savings circle) and "แชร์สมุด"
  (it promises every wallet of the book).
- **Unchanged**: "ใครเข้าถึงสมุด … ได้บ้าง" and "ออกจากการแชร์", which read well in a sentence.
- **Checked**: 809 API and 1,108 web specs, the build. **Not checked**: the end-to-end tests, the page by
  hand in the app.

## Done: A transfer's incoming row on top (fix, 2026-12-24)

"ทุกกระเป๋า" shows a transfer as two rows recorded at the same moment, the outgoing one on top (#9,
Q5). In a list that runs newest first, that read as the money arriving before it left. Web only, no
migration. Spec: [transfer.md](features/transfer.md) rule 10.

- **"ได้รับจาก" now shows above "โอนไปยัง"**, for transfers already recorded too: only the sort changed.
- **The export keeps the outgoing row first**: its rows run oldest first, so it is the same order.
- **Turned down**: one "K Bank → Line" row in "ทุกกระเป๋า", a new kind of row for a sorting problem.
- **Checked**: 1,108 web specs and the build. **Not checked**: the end-to-end tests (none covers a
  transfer), the list by hand in the app.

## Done: One page for sharing (SP, 2026-12-24)

The links to view a book (#34) gave แชร์กระเป๋า a second ＋ that looked just like the first, and up to
five headings of equal weight. Web, plus two words in the API's invitation email; no migration. Specs:
[sharing.md](features/sharing.md), [book-link.md](features/book-link.md) (Web screens). Mock-ups:
text buttons, three layouts, then
[sharing-add-3.html](features/mockups/sharing-add-3.html) (the colours).

- **Two cards, then one list** (layout 1): each card says what it gives before it is tapped, and members,
  pending invites and links answer one question, who can open this book. Turned down: a card per
  way (still many headings), tabs (an open link is easily forgotten behind one).
- **Plain cards, colour in the icons only** (1C): two gold cards shouted equally. A link is teal, a new
  token that is the same in every theme. Turned down: one gold card (1A), a gold and a teal one (1B).
- **The page is now การแชร์ / Sharing**: a link shares the book, not a wallet. The invitation email
  named the old page, and the tab by its old name; it now says ตั้งค่า › การแชร์.
- **"มีแค่คุณคนเดียว" waits for both reads**, so it never shows while a link is still loading.
- **Checked**: 809 API and 1,108 web specs, the build, the 30 end-to-end tests in Chromium and WebKit; by
  hand at 375 px in Thai: dark Liquid Glass and light Classic, empty, full and offline, with members and
  invites made up. **Not checked**: a real phone, English on screen, Indigo Night and Plum in the app.

## Done: A lost refresh answer and the blank start (fix, 2026-12-24)

The owner's dev app showed only its background, and Ctrl+F5 didn't help. Two bugs in a row; both could
happen in production. API and web, no migration. Specs: [auth.md](features/auth.md) (Tokens &
session), [loading.md](features/loading.md) rule 1.

- **A lost answer looked like theft**: a reload cut `/auth/refresh` off after the API had rotated the
  token, so the browser sent the old one again; the family was revoked and the local data wiped,
  unsynced entries included. The old token now gets another replacement for 60 seconds while the first
  one is unused.
- **The splash left too early**: the ended session cancelled the first navigation for sign-in, and the
  splash went with the cancelled one. With sign-in's chunk slow or failing, nothing was left on screen.
  It now waits for a page, and offers a retry at once when that page can't load.
- **Left as is**: an answer lost for more than 60 seconds (the app closed, reopened later) still ends
  the session; a chunk that fails after the start still leaves the user on the page they were on.
- **Checked**: 809 API and 1,107 web specs, the build; both bugs reproduced in Chromium before the fix and
  gone after it. End-to-end: 29 of 30; WebKit's sign-out test fails now and then on finding the
  deleted vault, on `develop` too (3 of 16 runs, 4 of 16 with the fix). **Not checked**: a real phone,
  the tunnel.

## Done: Looking at a book by link (#34, 2026-12-24)

One or two people keep a trip's pooled money and the other ten want to see it. Sharing a wallet needs
the app and an account, and a report's link is one category, frozen. API and web, migrations
`0027_book_links`, `0028_book_link_show_from`, `0029_book_link_show_to`. Spec:
[book-link.md](features/book-link.md). Mock-ups: [book-link.html](features/mockups/book-link.html)
(the ways and the owner's screens), [book-link-2.html](features/mockups/book-link-2.html) (the card),
[book-link-3.html](features/mockups/book-link-3.html) (the reader's period),
[book-link-4.html](features/mockups/book-link-4.html) (the owner's range).

- **Read live**, unlike a report's link: the reader has nothing on the device to go stale. So the API
  adds the money up itself, for the first time outside sharing.
- **C1**: name left, balance right, "ใช้ไป x จาก y" under a bar. The first card took half the screen.
- **A year's book raised two questions**: the reader needs a filter, and the owner a first day. A
  ‹ month › switch came first; the owner wanted the app's own picker, month at first. It sits on top
  (A), so the whole page follows it. Turned down: under a balance that stands still (B).
- **Short books and links with a last day open whole**: by month, a trip from 28 Nov to 2 Dec opened on
  its last two days.
- **ช่วงที่ให้ดู is one row that slides open** (B), with a last day. The first form (ทั้งหมด | เลือกวันที่ and an
  arrow per day) took dozens of taps for "three months", and a mouse click didn't open the
  calendar. Turned down: a row of chips (A).
- **What is outside the range is never told**: the days asked for are clamped to the link's before
  any query, balances included. A ready-made range is saved as its first day; it doesn't roll.
- **Report links changed a little**: one limit of 20 for both kinds, two groups on ลิงก์ที่แชร์, and
  "ลิงก์นี้ใช้ไม่ได้แล้ว" when one is gone.
- **Checked**: 805 API and 1,104 web specs, the 30 end-to-end tests in Chromium and WebKit (one new: share
  some days, open as a guest, a later change, cancel); the flow by hand at 375 and 320 px on a
  12-month book and a trip over a month's end. **Not checked**: a real phone (the date pickers, how
  smooth the slide is), a link running out in real time.

## Done: The language switch and the shared page's dates (LS, 2026-12-24)

Two things the owner saw on a report opened by link. Web only. Mock-up of the second:
[report-share-3.html](features/mockups/report-share-3.html).

- **TH | EN slides too**: SW had missed it. It is on the sign-in pages and the shared report, and
  now looks like the sheets' header switch (รับ/จ่าย | โอนเงิน), the accent thumb included. First
  tried with a white thumb; the owner preferred this one.
- **The link's dates are the last line of the total's card** (B of three): "แชร์เมื่อ 24 ธ.ค. 2026" and
  "ลิงก์หมดอายุใน 7 วัน". What is left is said instead of a date to count from. In a card of their own
  above the total they read as a second heading.
- **Checked**: 1,059 specs and the 28 end-to-end tests (Chromium and WebKit); both pages at 375 px and
  the shared page at 320 px, Liquid Glass and Classic, light and dark, Thai and English; the share
  sheet's preview in a demo. **Not checked**: a real iPhone.

## Done: Motion on the report pages (RM, 2026-12-24)

Changing the month rolled the first card's figures and swapped everything under it at once, so the
change was easy to miss. Web only, no mock-up (tried in the app).

- **Everything under the first card slides**, with the Transactions list's own motion
  (`appSlide`), on the Reports tab and the category pages. The element that slides is always
  there, so going to or from a month with no rows slides too.
- **THB left the category pages**: the Reports tab's card says it. Another currency is still named,
  as its amounts would read as baht, and so is any currency in a shared picture or link, whose
  reader sees no other page.
- **Checked**: 1,055 specs and the 28 end-to-end tests; back, forward and an empty month on both
  pages in Chromium and WebKit. **Not checked**: a real iPhone.

## Done: Sliding switches (SW, 2026-12-24)

The share sheet's switch slid and every other one jumped. The owner asked for one behaviour across
the app. Web only. Mock-up, before and after for each place:
[switches.html](features/mockups/switches.html).

- **A new debt's ยืมมา | ให้ยืม moved to the sheet's header**: two short modes that change the whole
  form, as รับ/จ่าย | โอนเงิน. A debt that failed to save keeps its title, which says so. Tapping the
  switch keeps the focus on the name, as leaving it empty showed its error at once.
- **The other 14 stay where they are** and slide: they sit on pages with no sheet header, have three
  options or a count, or are one value of a form. They keep their colours, since the accent
  everywhere would compete with the save button.
- **One thumb, `app-switch-thumb`**, for all of them, so the motion is changed in one place. The text
  is semibold on every option, so nothing shifts when one is chosen.
- **Checked**: 1,052 specs and the 28 end-to-end tests; categories, debts, a new debt, Reports and
  the display settings in Chromium and WebKit, and reduced motion; Liquid Glass and Classic on
  the settings page. **Not checked**: the other places on screen (same components), a real iPhone.

## Done: Sharing a report by link (#33, 2026-12-24)

The second round of RS: the same category report as a page that opens without an account. API and
web, migration `0026_report_links`. Mock-up:
[report-share.html](features/mockups/report-share.html) (C1–C4).

- **A snapshot from the device**, not a live view: the API repeats no report rule, and a reader
  never sees later spending. Transactions are sent only when they are shown.
- **A random token kept as a hash**, not a JWT: a link can be cancelled at once. So the link is
  shown once. It is opened with a `POST`, which keeps the token out of request logs.
- **1, 7 or 30 days, 20 open links, 500 transactions** cut at a whole day, so no day's net is wrong.
- **In a demo** the link side opens and only สร้างลิงก์ is off. It was hidden first, and the owner took
  it for missing.
- **รูป | ลิงก์ is the ➕ sheet's header switch**, now `app-sheet-switch`, not a full-width tab row. The
  owner asked for an oval, one text size and weight, and a thumb that slides like the tab bar's
  lens, in the accent colour. The sheet's content moves with it. Whether the other switches should
  follow is in the Backlog.
- **`periodName`** moved to `core/transaction`: Account's list of links needs it, and importing it
  from Reports made a cycle.
- **Checked**: 769 API and 1,049 web specs, 28 end-to-end tests (one new: share, open as a guest,
  cancel); the flow, the demo and reduced motion in Chromium and WebKit at phone size. **Not
  checked**: a real phone (copying, sending to LINE, how smooth the slide is on an iPhone), a link
  running out in real time, the new screens in dark mode and Classic.

## Done: Sharing a category report (RS, 2026-12-24)

The owner wanted to send someone one category's figures. Sharing a wallet shows all of its
transactions and no report, and a screenshot has the app's menus in it. Web only. Mock-ups:
[report-share.html](features/mockups/report-share.html) (the ways to share),
[report-share-2.html](features/mockups/report-share-2.html) (the card).

- **A picture first, a link later**: the picture needs no API and works offline. The link is agreed
  and waits in the Backlog. Turned down: a mode that hides the menus for a screenshot (a long
  list takes several), a text copy.
- **One choice, แสดงธุรกรรม**, off each time. The share of all spending and the figure before were
  switches in the first idea; now they are never in the picture, since 8,612 as 42.1% tells the
  whole month's spending.
- **Q1–Q4**: notes go with the transactions; no name of who shares; the theme in use, not always
  light; at most 50 rows, then how many are left, not several pictures.
- **The category card is H3**: badge, name and amount on top, two figures below, share in its corner
  (the first mock-up had it in the header; the owner: it belongs to the content). The share bar
  and the earlier figure went. Turned down: H1 (all left, one line of context), H2 (centred, near
  the old one). The owner wants H3 as the model for other pages: DESIGN.md → Hero card.
- **Painted on a canvas by hand**, no library: the preview is the file itself. A long picture is
  drawn at less than 3x, as Safari has a limit on a canvas.
- **`deliverFile`** came out of the Excel export, for both. Its download link closed the open sheet
  (a click outside it), so it sits outside `<body>`.
- **Checked**: 1,021 specs and the 26 end-to-end tests; the flow in Chromium and WebKit at phone size
  with Liquid Glass, dark and light, 64 transactions, a long Thai name. **Not checked**: a real
  phone's share sheet (it was simulated), "คัดลอกรูป", English and Classic on screen.

## Done: Report balances (RB, 2026-12-24)

The Reports end balance was already less what the cards owe, without saying so, so it didn't match
"ยอดรวม" on the Finance tab. Web only. Mock-up:
[report-balances.html](features/mockups/report-balances.html).

- **A, chosen**: ยอดรวม and หลังหักหนี้บัตร a line each, start › end, in the Finance tab's words; the
  daily average moved to the chips. Turned down: B, the end total large (the start of the second
  figure is lost); C, total − owed = after (no start at all, and a line taller).
- **One wallet in view** is ยอดเงิน, **one card** ค้างจ่าย, as on the Transactions tab; no card debt
  leaves ยอดรวม alone.
- **An overpaid card or an archived one that still owes** counts in the report's หลังหักหนี้บัตร and
  not in the Finance tab's: a report's balances must still add up with สุทธิ (report.md rule 9).
- **The currency overview** says the same two, and its income · expense got a line of its own: beside
  the net, "-28,439.00" was cut to "-28,4…".
- **Checked**: 1,009 specs and the 26 end-to-end tests; tried with Demo at 375px in Thai with Liquid Glass light (every wallet,
  one card, one wallet, last month, a tag filter, the overview) and English with Classic dark. **Not checked** on
  screen: amounts in the millions in the app, a book with no card debt.

## Done: Finance tab (FT, 2026-12-24)

After AW, wallets opened from two places (the Wallets tab and Account › กระเป๋า, one page), and ‹
and the lit tab didn't match where the user came from. The owner asked where wallets belong and
what the second tab is for then. Web only. Mock-ups:
a first round (turned down), then
[finance-tab.html](features/mockups/finance-tab.html) (chosen: F1, H1, B3, D1).

- **Wallets are managed in Account only**, `/account/wallets`: add, edit, order, archive. A first
  version left the balances off; the owner found it too bare, so they are back (cards: what they
  owe). ชำระ isn't there.
- **The second tab is การเงิน / Finance** (`/finance`): the total and "หลังหักหนี้บัตร", the cards with
  ชำระ, and "ติดตาม": ยืม-คืน, รายการซ้ำ, อีเวนต์, กิจกรรม. Turned down: a wallet list there with
  "จัดการ ›" (a tap on a wallet had to go somewhere, and to its transactions repeats the wallet
  switcher), and three tabs instead of four. รายการซ้ำ left Account: it is data, like debts.
- **No ⋮ in the header**: its rows are on the Finance tab, "ดูตาม" is a calendar button at the end
  of the period chips, and the currency overview is "ทุกสกุล ›" by the Reports currency chips.
- **Transfer is in ➕** (D1): [รับ/จ่าย | โอนเงิน] at the right of the sheet's header, in the title's
  place, so the form is no taller. The two forms stay two sheets; `FormSwap` swaps the drawers in
  place, carrying the wallet, amount, date and note, and the category and the rest come back. Turned
  down: a transfer icon in the header, a button on the Finance tab, tabs on a row of their own.
- **The wallet switcher only switches**: its "เพิ่มกระเป๋า" went.
- **Addresses**: `/wallets…`, `/account/recurring`, `/transactions/events…` and
  `/transactions/activity` redirect, the rest of the path and the query kept.
- **Code**: `features/wallets` became `features/finance`; `features/recurring` and
  `features/activity` left `account` and `transactions`; `layout/report-unit-menu` became
  `shared/components/period/period-unit-menu`.
- **Found, left for the next PR**: the Reports end balance is less the cards' debt without saying so
  (ROADMAP → Next).
- **Checked**: 1,005 specs and the 26 end-to-end tests; tried with Demo at 375px in Thai with Liquid Glass light and
  in English with Classic dark: the switch both ways, a saved transfer, the Finance rows, ‹ after a
  reload, the old addresses. **Not checked** on screen: a shared book, กิจกรรม with real data, a real
  iPhone, the wallets page in English or dark.

## Done: Recurring add (RA, 2026-12-24)

The rules page (Account › รายการซ้ำ) still had two buttons under its list after LT,
"เพิ่มรายการซ้ำ" and "โอนเงิน". The owner found "โอนเงิน" unclear: it is the Wallets tab's
"transfer now" label, so here it didn't read as a recurring transfer, and "เพิ่มรายการซ้ำ" sounded
like every kind of rule while it opened only the transaction form. Web only.

- **One ＋, then the kind**: "ใช้อยู่ (n)" became the list toolbar with ＋ "เพิ่มรายการซ้ำ", which
  opens a pick sheet `app-recurring-add-sheet` (beside the page): "รายรับ / รายจ่าย" and
  "โอนระหว่างกระเป๋า", each with a line of examples. Fewer than two open wallets: ＋ opens the
  transaction form at once. The empty page has a filled "เพิ่มรายการซ้ำ" under its empty state.
  Turned down: only renaming the two buttons (still at the end of the list, against LT), and a
  โอน tab inside the transaction sheet (the sheet is shared by many screens).
- **No "เริ่ม" over the date**: with "ทำซ้ำ" set, the transaction and transfer forms' date row
  read "เริ่ม" over the date. The owner found it wedged into the date; the "ทำซ้ำ" row ("ทุกเดือน
  วันที่ 24") and its line (the first or next date) already say it, so it went
  (`recurring.start` removed).
- **DESIGN §6**: a list of several kinds keeps one ＋ that asks for the kind in a sheet, never a
  second add button.
- **Checked**: specs (rules page, transaction sheet); tried with Demo at 375px, Liquid Glass
  light, Thai: ＋ → the sheet → โอนระหว่างกระเป๋า → the transfer form with "ทำซ้ำ" set.

## Done: List toolbar (LT, 2026-12-24)

In use the owner found adding to a long list awkward: "เพิ่มหมวดหมู่" and the other add
buttons sat at the end of their lists, a long scroll away once a book had many categories.
Web only.

- **Not in the app header** (a mock-up, turned down):
  ＋ on the header beside the sync status. The owner's reasons: the header belongs to the app,
  not to the page's content; two icons there (＋ and sync) confuse; the Wallets tab has two
  actions (add, transfer) and the header has room for one. Moving the sheets' save button to the
  top right was discussed too and left out: the sheets' button is already pinned at the bottom,
  so it never needed a scroll, and several sheets have two buttons.
- **The list's own heading** ([list-add.html](features/mockups/list-add.html), chosen):
  `app-list-toolbar` (`shared/components/list-toolbar`) is the list's heading with its
  actions, ⇅ then ＋ (main action last), used by หมวดหมู่, สมุด, แท็ก, แชร์ (＋ invites), อีเวนต์,
  หนี้ and the Wallets tab. It sticks under the header while its list scrolls
  (`--tpn-header-h`, kept by a `ResizeObserver` in `AppHeader`): Classic gives it a solid
  background and a line once stuck, Liquid Glass a blurred fade. An empty list has no toolbar;
  its empty state carries the filled add button.
- **B1, transfer on the total**: on the Wallets tab "โอนเงิน" moved onto the total card, since it
  acts on the whole page; B2 (⇄ as a third icon in the toolbar) was turned down: three icons
  side by side were hard to tell apart.
- **Motion** (the owner asked for it to feel smooth): in order mode ＋ shrinks away as its slot
  folds and ⇅ slides into its place, turning into ✓; the order hint and the transfer button
  fade in and out (`tpn-hint-enter` / `-leave`). Reduced motion keeps only the fades.
- **Names**: the order button's words are one pair, `listToolbar.order` / `.orderDone`, instead
  of a copy per page; "ยังไม่ปิด (n)" (`debts.openGroup`) heads the open debts.
- **Checked**: specs (the toolbar's own, the pages'); tried with Demo at 375px in Liquid Glass
  light and dark and Classic dark, Thai: categories, wallets, books, tags, events, debts.
  **Not checked** on screen: Classic light, English, the sharing page (not in a demo).

## Done: Wallets in Account (AW, 2026-12-24)

In use the owner was confused: Account › ข้อมูลของฉัน listed หมวดหมู่ but no wallets, so a
category read as a part of a wallet and there was nowhere there to manage wallets. In the data
a book holds both side by side; a wallet only lists the categories it doesn't use. Agreed from a
mock-up ([account-wallets.html](features/mockups/account-wallets.html)). Web only.

- **A1, the groups**: "สมุดที่ใช้อยู่" holds the current book alone (its badge, its name,
  "ทั้งหมด n สมุด"), then "ข้อมูลในสมุดนี้" starts with **กระเป๋า** and goes on with หมวดหมู่,
  แท็ก, แชร์กระเป๋า, รายการซ้ำ and ส่งออก. The hints now count ("ใช้อยู่ 5 ใบ · เก็บถาวร 1",
  "รายจ่าย 26 · รายรับ 6") instead of repeating "ของสมุด …". The first try titled the second
  group "ในสมุด ส่วนตัว"; the owner found it odd with a book name that is an ordinary word,
  and chose these two titles from a list.
- **B2, one wallets page**: the row opens the Wallets tab itself. B1, the same `WalletsPage` at
  `/account/wallets` without the total, was dropped as unneeded.
- **C, "หมวดหมู่ที่ใช้" from a wallet**: already in the wallet form since 7.2, so nothing new.
- **Checked**: the page's spec; tried with Demo at 375px in light and dark, Thai. **Not
  checked** on screen: English, a book shared with me ("สมุดที่คนอื่นแชร์ให้" on the sharing
  row).

## Done: Reorder mode (RO, 2026-12-24)

The owner found the order mode of categories, wallets and books hard to use: "จัดลำดับ" / "เสร็จ"
were ghost text buttons that read like a label, "เสร็จ" had no context, and they asked whether a
long press should sort at once. Agreed from a mock-up
([reorder-mode.html](features/mockups/reorder-mode.html)): keep the mode, make the way in
visible, and add a long press as a shortcut. Web only.

- **Not a drag on long press**: a tap on a row already opens its form, a long touch fights the
  scroll, it can't be seen, and a category's children would come loose; DESIGN.md §8 already
  said long-press is never the only way.
- **Button**: an outlined ⇅ (`lucideArrowUpDown`) at the end of the list's heading; in the mode
  a primary ✓ (`lucideCheck`) in the same place. The mock-up first had a banner "ลากที่ ≡ เพื่อ
  เรียงลำดับ" with "✓ เสร็จ"; the owner asked for no banner text and the check alone. The names
  stay for screen readers (`orderDone` is now "เสร็จสิ้นการจัดลำดับ" / "Finish reordering").
  Liquid Glass draws the ✓ as its glass primary, not solid gold.
- **Long press** (`LongPress`, `shared/components/long-press`): ~0.5 s held still on a row
  enters the mode, buzzes once (`navigator.vibrate`, not on iOS) and swallows the click that
  ends it; a move over 10px cancels. Off where the button is (one book, a shared book, no
  writes).
- **Also**: wallet rows end in ›; the mode hides the wallets' add / transfer and the books' add,
  as categories already did. An archived wallet's row holds too (it shares the row template).
- **Checked**: specs for the directive and each page; tried with Demo at 375px (wallets,
  categories). **Not checked**: books with several books (Demo has one), a real phone's buzz
  and the iOS long touch.

## Done: Excel export (XL, 2026-12-23)

The owner exported a book and found **TRUE** in the wallet column: their TrueMoney wallet is named
"True", and Excel / Google Sheets read a CSV cell `True` as a boolean, quoted or not. CSV can't
say a cell is text, so the same happens to `1/2` (a date), `00123` (zeros lost) or `1e5`. They
also asked for the categories in a sheet of their own, which CSV can't hold. Agreed: the export
becomes an .xlsx file (they open it from Google Drive), with a wallets sheet too. Web only.

- **Writer**: `workbook.ts` writes the Office Open XML parts by hand (shared strings, a style
  sheet of bold header / date / 0–3 decimal amounts, frozen header, filter) and zips them with
  `fflate` (~8 kB, only in the export page's lazy chunk). Chosen over SheetJS / ExcelJS: we need
  three typed cell kinds, not a library of hundreds of kB. `csv.ts` and its formula guard are gone:
  a text cell is never a formula, so a note `=1+1` is shown as written, without a `'`.
- **Sheets** (export.md rule 6, kept as one rule so the move rules 7–10 keep their numbers):
  รายการ as the CSV's columns, now with real dates and numbers; หมวดหมู่ (every live category,
  hidden ones marked); กระเป๋า (every live wallet: currency, starting balance, today's balance,
  credit card, not in the total, archived). The two lists ignore the page's choices: they are the
  book's reference lists.
- **UI**: "ส่งออก CSV" is now "ส่งออกไฟล์ Excel" / "Export to Excel"; the intro names the three
  sheets. The mock-up still shows the CSV (noted in export.md).
- **Checked**: specs read a file back (`workbook-testing.ts`: unzip + DOMParser); a sample file's
  XML parts parsed. **Not checked**: Chrome on Android may refuse to share an .xlsx through Web
  Share (its list of shareable types); the page then downloads it, as on a computer.

## Done: Optimistic start and the session-ended page (#32, 2026-12-15)

The owner found the installed app slow to open: every start waited on `/auth/refresh` (a
serverless cold start plus the database) behind the splash, where Money Lover opens at once. Their
first idea was to skip the check on an installed app and rely on the refresh token alone; that
can't work (the API needs an access token on every call, and the token is in memory only), and
keeping the access token in storage would trade XSS safety and prompt revocation for it. Agreed
instead: open at once, check in the background. Web only, all modes (installed or not).

- **Optimistic start**: `AuthService` keeps the last user in `localStorage['tpn-auth-user']`
  (the profile, never a token) while signed in and removes it when the session ends.
  `restore()` with a remembered user calls `AuthStore.resume(user)` and answers `signedIn` at
  once, the refresh running in the background; without one it waits as before. Early calls get a
  `401` and share that refresh through the interceptor. `shellGuard` reads `AuthStore.status()`
  again instead of the value `restore()` gave, as the background refresh may end the session
  while the guard opens the vault.
- **Session-ended page** `/auth/session-ended` (copy checked by the owner in a mock-up: two forms,
  expired keeps the data, revoked says it was deleted; "เซสชันหมดอายุ" without "แล้ว"; no third
  form for a disabled account). The interceptor, `OfflineService` and `shellGuard` go there
  through `signedOutUrl(endedBy)`; no reason from the API → sign-in as before. A demo that ran
  out still goes to sign-in (its message is there); a reload of the page goes to sign-in.
- **Found on staging**: a browser that never signed in (another browser, a private window) went to
  "session expired", because the API answers `SESSION_EXPIRED` to a missing cookie as well.
  `AuthService.endOf()` now counts an expiry only on a device that knew a user (remembered, or
  in memory); otherwise it is plain sign-in. No API change: the web would still need to know
  whether the device had a user.
- **Checked** by the owner on staging with the Demo: a reload opens the app with no splash wait; a
  new browser goes to sign-in. **Known**: a device's first start after this change has no user
  remembered yet, so it waits once, and an expiry then goes straight to sign-in; a revoked
  session shows the first screen for a moment before the session-ended page.

## Done: Rolling numbers, the report category hero, a parent's own money by its name (2026-12-12)

The owner asked for numbers that animate when they change (pointing at a "number pop-in": digits
swapping on a 3D drum with a bounce), a clearer name for the "ไม่ระบุหมวดหมู่ย่อย" row, and a
better top card on a report category's page in both styles. Checked with Playwright (Demo,
375×812, both styles, light and dark).

- **`app-rolling-number`** (`shared/components/rolling-number`, our own, no library): the
  changed digits roll in from below with an overshoot and the old ones roll out over the top,
  staggered left to right (30ms, capped), 460ms; places count from the right so a longer number
  rolls in its new digit; the first value shows still; reduced motion is a cross-fade. On the
  Transactions balance, the Wallets total, the Reports summary and a category's total. Found:
  the visible digits and the screen-reader copy doubled `textContent` (and a copy-paste), so
  the glyphs are drawn from `data-char` in CSS. The 460ms is past DESIGN §8's range on purpose.
- **Category hero**: it wasn't marked `tpn-hero`, so Liquid Glass never restyled it. Now lit
  from the top by the category's colour, the badge (the sub-category's own on its page) in a ring
  of it, the total `text-4xl`, a share bar, and under a hairline E4 as a change chip
  ("มากขึ้น 900.00") plus "เทียบกับ …" on one line (a first try put both in one chip; it wrapped
  to two lines). Liquid Glass: glass ring and chip, a recessed bar, a stronger light.
- **A parent's own money**: the row is the parent's name with no hint line. Its page: three
  options in a mock-up (keep "ค่าบริการ · ไม่ระบุหมวดหมู่ย่อย"; the parent's name alone, which
  looks the same as the parent's whole page; **the name plus a "ไม่รวมหมวดหมู่ย่อย" tag**), C
  chosen. `reports.direct` / `directHint` went, `reports.directOnly` came.
- **Not seen in the app**: the Demo has no money on a parent itself, so the row was checked by
  spec only and the tag on a page of 0.00; the CSS-drawn glyphs were checked by spec only (the
  Demo's limit of five starts an hour was reached).

## Done: Design polish: Transactions, Reports, several tags, card corners (2026-12-12)

The owner asked what in the web UI could look better or be easier. The real screens were
captured with Playwright (Demo, 375×812) and compared with mock-ups in three rounds:
`mockups/design-polish.html` (five ideas on Transactions, the add sheet, Reports),
`design-polish-2.html` (what was kept, the Reports switch full width or on the right, several
tags) and `design-polish-3.html` (how to tell a card's rows without the mark before the
amount). Kept:

- **Transactions**: the first currency of the balance large, the others small chips with their
  flag; the ถึงกำหนด and card-owed banners as one 44px line (DESIGN §6 notice strip). Not kept:
  a three-column summary card, a sticky day header, the add sheet with the amount on top (the
  owner preferred them as they were).
- **Credit-card rows**: the card mark before the amount went (amounts didn't align and it
  repeated the corner). The real problem was the corner: at 20px its glyph can't be read and
  the owner's cash and card wallets were both green. A card's corner is now a **rounded square
  the same size** as the circle (the owner asked for the same size, only the shape differing),
  in every list with wallet corners through one shared `app-wallet-corner`. The card's name
  in the subtitle (B) was offered and not taken.
- **Reports**: the tag filter moved into the summary card's header; ยอดเริ่มต้น › ยอดสุดท้าย and
  the daily average on one line (the average wraps when it doesn't fit, rather than cutting the
  figures); the view switch full width (A over B: every other segmented track is full width).
  The switch stays icons, not words (owner).
- **Several tags** (tag rule 9 changed): a transaction carries several tags, so the filter takes
  several; a row with any of them counts once (OR, not AND, so adding a tag never makes the
  total smaller). The chip shows "n แท็ก" with up to three dots instead of every name; the
  sheet has tick boxes, "ไม่มีแท็ก" alone in its own card, and ล้าง / ดูรายงาน.
- **Button order** (new DESIGN §6 rule): the owner asked whether the main button should lead.
  The app already put a pair's alternative left and its main action right (tag delete, category
  move, sign out a device), as iOS and Android do; the due sheet was the one pair the other way
  round, and now has ข้าม left, บันทึก right, at the row's end. A hero card's row of peers still
  leads with its main action.

Checked in the app in light, dark and Classic. Zero income stays "0.00" uncoloured (it has no
direction), though the first mock-up showed "+0.00".

## Done: Sheet buttons above the iOS home indicator (2026-12-12)

Found in real use: on an iPhone with the app on the home screen, a sheet's save button sat on
the home indicator, so a tap could turn into the swipe home. The drawer's `p-4` gave 16px under
the footer and nothing for `env(safe-area-inset-bottom)` (~34px). Mocked three ways (raise the
footer above the safe area; the same with the sheet flush to the screen edge; save moved to the
header, iOS style), and the owner picked the first: the change is one rule and nothing else
moves. Every drawer's bottom padding is now `--tpn-sheet-pb` =
`max(1rem, safe area + 0.5rem)` in `styles.css`, so Android and desktop keep 16px. The four
amount keypads (transaction, transfer, debt, debt entry) were pinned 16px below the footer and
now use the same variable, so they still reach the sheet's bottom edge. It only shows in the
installed app: on a PC the safe area is 0, and in a Safari tab the bottom toolbar covers the
home indicator.

## Done: Docs refactor: DESIGN.md and auth (2026-12-12)

Docs only. `web/DESIGN.md` had grown to 678 lines by being added to feature by feature: it still
read as Classic with Liquid Glass as a footnote (➕ "in the centre", a 64px tab bar), about 40%
of it was one screen at a time (Reports, Recurring, Debts, Events, Sharing, the transaction and
transfer forms), and its rules carried their history ("owner's choice in #8", dates, mock-up
names). Rewritten to 468 lines with the same twelve sections, so the `DESIGN.md §n` references
in the code and the specs still hold: rules and shared patterns only, both styles side by side
(the shell, the tab bar, motion), screen-by-screen looks moved to a **Look** item in each
feature's Web screens (report, recurring, debt, event, sharing, transfer, transaction), the
`tpn` icon catalogue left to `user-icons.ts` / `tpn-icons.ts`, history left here. Two rules
changed with it: an arbitrary Tailwind value is allowed where the scale has no step (the
keypad's grid, the tab bar label), and the PR checklist checks both styles. `nav-history.ts`
pointed at §7 for back navigation, which is §8.

`docs/features/auth.md` lost its "Changes vs tripsurance" table (what the auth design changed
from the project it was adapted from, kept below) and an open question settled in 4.4a (mail on
credential change, rule 31). The other docs were checked and stay as they are: `web/AGENTS.md`
and `api/AGENTS.md` were refactored before, `ROADMAP.md` was trimmed on 2026-12-11, and this
file is append-only by design.

| tripsurance-be                               | Here                                                         | Why                                                  |
| -------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------- |
| `User.password` column (bcrypt, cost 10)     | `password_credentials` table, Argon2id                       | User holds no secrets; OWASP's preferred algorithm   |
| Password: 8+ chars, upper/lower/digit/symbol | Same rule, plus a breach check and "not the email"           | Owner's choice (rule 11); breach check per OWASP     |
| Refresh token is a JWT                       | Opaque random token                                          | Nothing to decode; it's only ever looked up by hash  |
| Rotation rejects a reused token              | Reuse **revokes the whole family**                           | Stops the thief as well as the replay                |
| `SameSite=Lax` + shared `COOKIE_DOMAIN`      | `__Host-` cookie, `SameSite=Strict`, same origin via rewrite | `*.vercel.app` is a public suffix                    |
| No limit on sign-in; in-memory limits        | DB-backed limits on sign-in, OTP start/verify                | Brute force; serverless instances don't share memory |
| Forgot/reset-password token flow             | Sign in with email code, then set a password                 | One fewer token type to secure                       |
| `setInterval` cleanup                        | Vercel Cron                                                  | Serverless                                           |

---

## Done: Amount keypad in Liquid Glass (2026-12-12)

Web only, a fix to #29. In Liquid Glass the keypad's keys were plain `bg-card` on the sheet's
glass, with no edge or shadow: in dark mode the sheet is the card colour itself, so the keys
vanished and only the figures floated. The owner chose from a mock-up
([keypad-glass.html](features/mockups/keypad-glass.html)): A (glass keys) felt too soft, B
(iOS-keyboard tray) the easiest on the eye but close to Classic, C (round dialer keys) didn't
fit; **D** keeps B's tray and solid keys and lights them like glass (white rim on top, faint
sheen, crisp 1px foot), ⌫ / C a pale accent tint, ✓ the solid accent with a glossy top, a held
key dips to 96% (style.md rule 9; `liquid-glass.css` only). After trying it the owner found the
keys a little tight: the gaps between keys and chips went from 6 to 8px, in both styles.
Checked in the app (Demo, 375×812, light and dark, Midnight Gold) with Playwright.

---

## Done: #31 Live updates of sharing (2026-12-12)

API + web, from the Backlog. Invites and changes to a share now reach an open app at once instead
of on its next open. The API sends a second kind of live message, `sharing`, on the existing
`user:<id>` channel after an invite, cancel, accept, decline, leave, role or wallet change, or
removal (`sharingPokes`; Ably's message name, the `local` stream's `event: sharing`). Like a
poke it carries nothing, not even a `seq`: the device reads `GET /sharing/with-me` again (and
the owner's view of each book it read this session) and compares the two reads
(`core/sharing/sharing-changes.ts`). The Account tab's dot follows; a toast says a new invite
("… เชิญคุณเข้าสมุด …", ดู for 8 s), an accepted invite on the owner's side, a new role, or a
removal from the book in use (back to an own book). Decline, leave, cancel, wallet changes and a
removal from a book not in use update quietly (owner's picks from the mock-up,
`sharing-live.html`). Never opens a page by itself, no web push. `/sharing/with-me` invites now
carry their `book`, for the toast's name.

Found while testing: a new user with no book who accepted an invite couldn't reach the shared
book, because the switcher showed only once there was a book. It now shows an empty book icon
("เลือกสมุด") that opens the usual sheet (owner: in the switcher, not a second button on the
create step), and the accept toast has "เปิดสมุด". Checked in the app with Playwright on fresh
accounts (`local` provider). Also: the web's initial bundle warning moved from 850 to 900 kB,
with a Backlog item to audit `main`.

---

## Done: #30 Net view in Reports (2026-12-11)

Web only, from the Backlog. Users didn't see that the summary's income / expense tiles chose
the breakdown, and a friend paying back food showed apart from the food it paid for. The tiles
now show figures only; the by category card lost its heading ("ตามหมวดหมู่ · รายจ่าย ฿…",
which repeated the summary and went unread) and gained a switch of three oval icons on its top
right: รายรับ, รายจ่าย, สุทธิ. สุทธิ pairs top-level income and expense categories by name
(`netShares` in `core/report`: trimmed, case ignored) into one list, furthest from 0 first,
each bar growing left (spent) or right (received) from the middle, with "จ่าย … · รับ …" under
a pair (report.md rule 17). The choice is kept on the device (`tpn-report-view`), รายจ่าย at
first. Four mock-up rounds (the last is `report-net-4.html`; decisions in report.md → Open questions);
checked in the app with Playwright on a demo, Classic and Liquid Glass, light and dark. Liquid
Glass tints a segmented option's thumb from `label[data-tint]` (style.md rule 4). Dropped on
the way: a "หักเงินคืน" switch inside one type, a third tile, and a link from a category page to
its namesake.

---

## Done: Two complex functions made plain (2026-12-11)

A refactor in its own commit (owner), behaviour unchanged. `SyncSheet.summary` (lint complexity
31 → under 15): its three copies of "wallet → minor unit → amount → note → join" became
`amountOf` and `summaryLine`, and `isDebtEntry` names its first test. `RecurringService.toItem`
(38 → under 15): what a rule's row shows moved beside it as pure functions in
`core/recurring/rule-item.ts` (`ruleState`, `ruleDueOn`, `ruleLook`). Pinned first by
`sync-sheet.spec.ts` (every kind of summary, written against the old code) and
`rule-item.spec.ts`; the rules page's HTML in the app was the same before and after. Left on
purpose (`??` chains that read fine): the transaction and transfer sheets' `save` /
`startCreate`, `writeOccurrence`, the entry sheet's `save`.

---

## Done: Docs cleanup (2026-12-11)

Docs only. The roadmap's "Done" sections (about 1,940 of its 2,228 lines) moved here unchanged,
and the two Deploy (#17) sections became one; the roadmap keeps the status table (one line per
feature), the next step, locked decisions and the backlog. Stale lines fixed on the way: the
end-to-end tests were still "next" and "🚧" though done (row E2E), locked decisions still said
"only THB" and "until #17", the feature index had old statuses, and a few docs named code that
moved (`env.schema.ts`, `core/middleware`, the category sheet's `confirmMerge` view). The
mock-ups all stay ([mockups/README.md](features/mockups/README.md)): every one is still cited
by its feature's doc.

---

## Done: One shared tab row (after #29, 2026-12-11)

A refactor in its own commit (owner): the four tab rows drawn like the segmented field are one
shared component, `app-tab-row` (`shared/components/tab-row`, `TabRowOption<T>`: options in with
their counts in the label, the chosen id out, an `aria-label`, `tpn-segmented`): ยืม-คืน,
Account › หมวดหมู่, the wallet's "หมวดหมู่ที่ใช้" and the export picker (the fourth copy, found
while moving them). `app-segmented-field` stays apart (a form control). Owner's choices: one
look, so the debts tabs went 36 → 40px with the chip's shadow; หมวดหมู่ and the export picker got
the "ประเภทหมวดหมู่" `aria-label`; the export picker got `tpn-segmented` (its Liquid Glass
capsule) and the shared corners. Checked at 375×812 in both styles, four themes, light / dark
and TH / EN; `tab-row.spec.ts`.

---

## Done: #29 Style (Liquid Glass) (2026-12-11)

Web only. Owner, 2026-12: an iOS 26 "Liquid Glass" look as a choice of its own, without touching
the existing look, and every theme and mode still working in it. Four mock-up rounds
(the last two:
[liquid-glass-3.html](features/mockups/liquid-glass-3.html),
[-4](features/mockups/liquid-glass-4.html)). Spec: [style.md](features/style.md);
`web/DESIGN.md` §2, §3 → Styles, §6 (tab bar, การแสดงผล, segmented), §8.

- **Style** (สไตล์): `ThemeService.style` / `setStyle`, `tpn-style`, `data-style` on `<html>`
  (also before boot in `index.html`). **Liquid Glass is the default** (owner: no users yet, and
  it is the newer look); Classic is opt-in and renders as before.
- **Liquid Glass** lives in `src/styles/liquid-glass.css` only, every rule under
  `:root[data-style='liquid-glass']`: glass header buttons with no bar, gradient cards with a
  stronger `tpn-hero` per page, glass segmented tracks (`tpn-segmented`, four of them), chips,
  menus, sheets and keypad; outline / accent / primary buttons and ➕ as glass tinted 20% or 35%;
  the page glows with a new `--tint` token per theme.
- **Tab bar** (option E): icon-only tabs in a floating capsule (`aria-label` names), a lens that
  springs to the lit tab and squeezes as it moves, ➕ a tinted glass disc on the right. Classic's
  bar is unchanged.
- **Account › การแสดงผล** (both styles): two cards, หน้าตา (style previews, the theme as one row of
  swatches, mode) and ทั่วไป (language, quick amounts).
- **Motion** kept light (owner): `transform` / `scale` only, none under reduced motion;
  `prefers-reduced-transparency` makes the glass nearly solid.
- **Fix on the way**: `ThemeService` no longer fails where `matchMedia` is missing (the test DOM;
  the tab bar now reads it).
- **Tests**: `theme.service.spec.ts` (default, saved, unknown value, picker order),
  `style-picker.spec.ts`, `palette-picker.spec.ts`, `bottom-tab-bar.spec.ts` (➕ and the dot in
  both styles, icon-only names, the lens), `app.spec.ts` (tabs by accessible name).
- **Checked**: Playwright at 375×812 with the demo, Thai, light and dark (Midnight Gold, Plum),
  both styles: every tab, การแสดงผล, the add sheet with its keypad, ยืม-คืน, รายการซ้ำ,
  หมวดหมู่; the owner tried it by hand. Not checked yet: a real iPhone / older Android for blur
  cost, English.
- **Left for later**: the three copied tab rows become one shared component (Backlog → "One
  shared tab row").

---

## Done: #28 Tags (2026-12-11)

API and web. Owner, 2026-12: going to work costs fares and lunches that sit in their own
categories; splitting each category into "work" and "other" would double them, so a label on the
rows is better. Mock-ups: [tag.html](features/mockups/tag.html) (R1 for Reports) and
[tag-keypad.html](features/mockups/tag-keypad.html) (K2, then note and tags in one view).
Spec: [tag.md](features/tag.md); transaction.md (the form), event.md (the trip row under
"เพิ่มเติม"), report.md rule 15, currency-overview.md rule 8, export.md rule 6, recurring.md
rule 2, sharing.md; DESIGN.md §11 (แท็ก / เพิ่มแท็ก).

- **Data**: `tags` (synced, per book, name 1–30 unique case ignored, colour, 50 a book);
  `tagIds` (JSON, at most 5) on transactions and recurring rules, no FK: the server drops ids
  gone or of another book (`core/database/tag-link.ts`). Migration `0025_tags`, device step 18.
  No CHECK constraints (owner): the forms and zod bound every text.
- **Form**: the note row became "บันทึกช่วยจำและแท็ก", one view for both (the tag row was
  half-covered by the keypad); leaving the text no longer closes that view (`doneOnBlur`).
  The trip row moved under "เพิ่มเติม", which opens by itself when the row has one.
- **Reports**: a whole-page filter (one tag or "ไม่มีแท็ก"), on the overview too; balances hide
  and transfers / debts count 0 while it is on. The normal report still counts every row.
- **Elsewhere**: list chips (2, then "+n"), Account › แท็ก (counts, edit, delete = tombstone
  only), a CSV column, rules and copies keep tags, shared books show none and keep the stored
  ids on an editor's edit, demo seed "งาน" and "เบิกได้".
- **Dev console** (with it, owner): the console mail and SMS print the code and link first,
  and the dev log prints meta on one line without winston's symbols.
- **Tests**: API `tag.repository.test.ts` (the handler, `tagIdsOf`, `keepLiveTagIds`), the
  transaction and recurring schema / repository tests (tag rules 4–6, 8),
  `console-writer.test.ts`, the demo seed size. Web: `tag.service.spec.ts`,
  `local-database.spec.ts` (step 18), the report filter, the transaction sheet's tags (note
  view), the export column.

---

## Done: Shared action rows (after #27, 2026-12-03)

A refactor in its own commit (owner): the category and wallet forms' action rows are one shared
component, `app-action-rows` (`shared/components/sheet/action-rows.ts`, `ActionRow<T>`: rows in,
the chosen id out), behaviour unchanged; `action-rows.spec.ts`.

---

## Done: #27 Archive cleanup (2026-12-03)

API and web. Owner, 2026-12: archive, "ปิดใช้งาน" and "hidden per wallet" were three words for
two things. Mock-up: [archive-cleanup.html](features/mockups/archive-cleanup.html)
(owner's choices L1 and W2). Spec: category.md rules 2, 7, 11, 13, 15, 16 and Web screens;
wallet.md rules 6–7 and Web screens; offline-sync.md (device step 17); DESIGN.md §6 and §11.

- **Categories: one "ซ่อน"** (category rule 7): a status column on the row, renamed
  `isArchived` → `isHidden`, so it syncs like any other column. Hidden = off in every wallet,
  still in history and reports; "แสดง" brings it back. The action row acts at once, keeps the
  form open and toasts with undo (`CategoryService.setHidden`, one row written). A hidden parent
  hides its children through it ("ซ่อนตามหมวดหมู่หลัก"), so the old "archive the children too"
  and "a child can't come back under an archived parent" are gone (`PARENT_ARCHIVED` removed).
  Recurring rules of a hidden category, or of a child of a hidden parent, stop.
- **Names and the limit** (rules 2, 11, owner): a hidden category keeps its name; a new one with
  the same name is refused ("ชื่อซ้ำกับหมวดหมู่ที่ซ่อนอยู่") with a link "แสดง “x”" that shows the
  hidden one and opens it (`nameHolder`, `showHolder`). Hidden ones count toward the 200.
  Hidden categories can be merge sources, not targets.
- **Per wallet: "ไม่ใช้"** (rule 13): `wallets.hiddenCategoryIds` → `unusedCategoryIds`,
  `core/wallet/hidden-categories.ts` → `unused-categories.ts` (`isUnusedIn`, `cleanUnused`).
  The derived "ปิดใช้งาน" (off in every open wallet) is gone; a category used in no wallet
  says "ไม่ได้ใช้ในกระเป๋าใด" in its form.
- **Account › หมวดหมู่** (L1): "หมวดหมู่ทั้งหมด", hidden ones in their place, faded, "ซ่อนอยู่" /
  "ซ่อนตามหมวดหมู่หลัก"; the folded "เก็บถาวร" group is gone; tab counts include hidden ones
  (`fullTree`, `count`, `hiddenBy`). Reports and the export picker say "ซ่อนอยู่".
- **Wallets: archive only hides** (wallet rules 6–7): the total follows `excludeFromTotal`
  alone, archived wallets included (`WalletService.totals`, `archivedTotals`). The folded
  "เก็บถาวร (n)" header shows "นับในยอดรวม ฿x" (W2) and its rows show balances. Archived wallets
  still stop their recurring rules (owner) and stay invisible to members of a shared book
  (sharing rule 8, unchanged).
- **Wallet form**: the header's archive and delete icons became "จัดการกระเป๋า" action rows
  (`WalletSheet.actions`), delete faded with "ลบไม่ได้: กระเป๋านี้มีธุรกรรมแล้ว เก็บถาวรแทนได้".
- **Migration** `0024_archive_cleanup`: renames both columns; siblings that shared a name
  (an archived one held none) are renamed " (เดิม)", " (เดิม 2)", … (the open one, then the
  oldest, keeps it); a child archived with its archived parent is un-flagged. Each changed row
  takes the next `changeSeq` so devices pull it. The row schemas still accept `isArchived` and
  `hiddenCategoryIds` from devices not yet updated. **Device step 17** renames the local
  columns and rewrites the old names in outbox rows and sync notices.
- **Tests**: API `category.repository.test.ts` (hidden parents allowed, hidden names taken,
  hidden counted in the limit, both data steps of 0024), the schema tests (legacy fields).
  Web: `category.service.spec.ts` (full tree, `hiddenBy`, `nameHolder`, `setHidden`, the
  limit, moving among hidden siblings, hidden merge targets and sources),
  `categories-page.spec.ts` (marks in place), `category-sheet.spec.ts` (hide / show and undo,
  a name a hidden one holds and its link), `wallet-sheet.spec.ts` (action rows, delete's
  reason), `wallet.service.spec.ts` / `wallets-page.spec.ts` (totals with archived wallets,
  the W2 header), `local-database.spec.ts` (step 17), `recurring.service.spec.ts`,
  `export-data.spec.ts`, reports; every fixture renamed.

---

## Done: #26 Category actions and copy to the other type (2026-12-03)

Web only, no API change. Owner, 2026-12: paying for friends' food (expense อาหาร 500) and
getting 400 back needs an income category for the same thing; making it by hand means picking
the icon and shade again. Mock-up: [category-copy.html](features/mockups/category-copy.html)
(owner's choice E2, A1, B2; round 3). Spec: category.md rule 16 and Web screens.

- **Actions as rows** (E2): the edit form's header keeps only ✕; copy, move, merge, archive and
  delete are labelled rows with a short line under each, in a "จัดการหมวดหมู่" group under
  "ใช้ในกระเป๋า" (`CategorySheet.actions`). Rows that can't apply are left out; delete is the
  last row, and when it can't run it is faded with the reason (has sub-categories, has
  transactions), replacing the grey note and its "ผสาน" / "ย้าย" links. Archive stays a row
  until #27. `app-sheet-frame` lost its `actions` input (the header is always 5.5rem a side).
  The pattern is in DESIGN.md §6 ("Action rows").
- **Copy to the other type** (A1): the first row, "เพิ่มหมวดหมู่รายรับ" (or
  รายจ่าย; first "สร้างหมวดหมู่…จากหมวดหมู่นี้", shortened the same day with "ย้ายธุรกรรม" and
  "ผสานหมวดหมู่"), `CategoryService.openCopy`: a create state with `copyOf`, so the sheet opens the
  plain "เพิ่มหมวดหมู่" form (‹ back to the source) with the same name, icon and colour, the
  other type and every wallet on. No sub-categories. From a sub-category (B2) the parent is the
  other type's top-level category named like the source's parent (`copyParent`), else none. A
  clash gets the usual name error. Not for an archived category. After a save
  `CategoryService.created` makes Account › หมวดหมู่ show the new type's tab.
- **Thai wording cleanup** (owner, 2026-12, with #26): every string reviewed for formal but
  easy Thai. "…หรือไม่" for confirms, "การลบนี้ย้อนกลับไม่ได้ และ…จะถูกลบออกจากอุปกรณ์อื่นของคุณด้วยหลัง
  sync" for deletes, “curly quotes”, คุณ (not ท่าน), sync (not ซิงก์), อุปกรณ์ (not เครื่อง, except
  as a counter), กระเป๋า (not กระเป๋าเงิน), หมวดหมู่ (not หมวด, except CSV columns and
  counters), อีเวนต์ (not ทริป), เบอร์มือถือ, รายการซ้ำ, "ต้องออนไลน์ก่อนจึงจะ…ได้", กรอก / แตะ /
  แก้ไข / ลองใหม่อีกครั้ง, "ชื่อซ้ำกับ…" for taken names. English follows where the meaning
  changed. The rules and new glossary rows are in DESIGN.md §11. Not touched: the boot splash in
  `index.html` ("กรุณารอสักครู่", outside the i18n files) and history in this file.
- **Tests**: `category-sheet.spec.ts` (rows shown per case with delete last, no copy when
  archived, the copy prefill and parent, ‹ back, the saved copy and `created`, a clash, merge
  and move from their rows, hidden rows), `category.service.spec.ts` (`openCopy` /
  `copyParent`), `categories-page.spec.ts` (the tab follows `created`); every spec and e2e
  test quoting changed text updated.

---

Older sections, up to the end of 2026-11: [`history-before-2026-12.md`](history-before-2026-12.md).
