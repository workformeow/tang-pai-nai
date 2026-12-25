# DESIGN.md

How **ตังค์ไปไหน** looks, reads and behaves on screen. Read it before building or changing a screen.

- **What** a screen contains, and how that one screen looks, comes from its feature doc
  (`docs/features/<feature>.md` → Web screens).
- **The rules and patterns every screen shares** are this file.
- **How to write the code** (folders, Angular, forms, lint) is [`AGENTS.md`](AGENTS.md).
- **Why and when** a choice was made is in [`docs/history.md`](../docs/history.md).

If the app and this file disagree, the app wins: fix this file in the same change. A new design
choice that isn't decided yet is marked **Proposal** until the owner confirms it. A pattern a
new screen needs that isn't here is added here in the same PR.

---

## 1. Principles

1. **Feels like a native phone app.** Fixed tab bar, bottom sheets, big touch targets, no page
   reloads, no web-isms (hover menus, tiny links, centred modals).
2. **Familiar to a Money Lover user.** The owner and family came from Money Lover, so its
   layout and flows stay (tabs, one ➕ to add, a day-grouped list, a category grid) unless
   there's a reason to differ.
3. **One hand, one thumb.** Primary actions sit in the bottom half of the screen. The thing you
   do most (add a transaction) is one tap from anywhere.
4. **Calm by default; colour carries meaning.** The UI is neutral. Colour is reserved for money
   direction (income / expense), status (offline, error), "you are here / do this" (the accent)
   and the user's own book, wallet and category colours.
5. **Honest about offline.** The app works offline, so never block a screen on the network.
   When something only works online (sign-in, sharing), say so in place.

## 2. Layout

- **Design for 375 × 812 first.** Wider screens centre the same column at **max 480px**
  (`mx-auto max-w-120`). There's no tablet or desktop layout.
- **App shell** (`layout/`):

  | Part    | Liquid Glass (default)                                      | Classic                                                               |
  | ------- | ----------------------------------------------------------- | --------------------------------------------------------------------- |
  | Header  | no bar: its buttons float; frosts once scrolled             | 56px bar (`h-14`) + `safe-area-inset-top`, sticky                     |
  | Tab bar | 56px capsule floating 8px above the safe area, ➕ beside it | 64px bar (`h-16`) + `safe-area-inset-bottom`, ➕ raised in the centre |
  | Page    | bottom padding `5.5rem` + safe area                         | bottom padding = tab bar + safe area                                  |

  The tab bar hides while the on-screen keyboard is open.

- **Tab header**: every data tab (Transactions, Finance, Reports) uses the same three columns,
  the outer two of equal width, so the header never changes shape between tabs: the **book
  switcher** left (a glass capsule: the book's 28px icon and ▾, no name), the centre (the
  **wallet switcher** pill on Transactions and Reports, the title on Finance), and the sync
  status right. No ⋮ menu: what a tab leads to is on the page (owner, 2026-12). Under the header
  on Transactions and Reports, the period chips (`app-period-strip`), with the unit button (a
  calendar) fixed at their right end; a sideways swipe over the content changes period
  (transaction.md → Web screens).
- **Outside the shell** (no tab bar): sign-in, enter code, PIN lock. Full-screen flows with
  their own simple header: the app name left and the **TH | EN** switch right, and a ghost back
  button with a label inside the page when there's a step to go back to.
- **Spacing**: page padding `p-4`. Sections are `gap-6` apart; items inside a section `gap-3`.
  Use Tailwind's scale; an arbitrary value (`text-[11px]`, a `grid-rows-[…]` template) only
  where the scale has no step for it, and safe-area `env()` values.
- **Section heading**: `text-sm font-medium text-muted-foreground`, above a group of rows or
  fields.
- **Cards and grouped rows** (summaries, settings, details): `rounded-xl border border-border
bg-card text-card-foreground`, `divide-y` rows, each `px-4 py-3`, label left, value or
  control right. Liquid Glass draws them with a faint gradient and rounder corners.

## 3. Colour

All colour comes from theme tokens. Never use raw palette classes (`bg-slate-50`,
`text-red-500`): only tokens keep dark mode, the themes and the styles working.

### Themes

The user picks a **theme** (ธีม), a **mode** (light / dark / system) and a **style** (below),
all on Account › การแสดงผล. Every theme has a light and a dark version.

| Id (`data-palette`)       | Name (every language) | Character                                                  |
| ------------------------- | --------------------- | ---------------------------------------------------------- |
| `midnight-gold` (default) | Midnight Gold         | navy page, gold accent: calm like Indigo, bright like Gold |
| `indigo-night`            | Indigo Night          | cool indigo page and accent                                |
| `gold-coin`               | Gold Coin             | warm black page, gold accent ("ตังค์" = coins)               |
| `plum`                    | Plum                  | deep plum page, orchid accent                              |

Theme names are names, so they stay English in both languages (§11). **In code a theme is a
_palette_** (`data-palette`, `PALETTES`, `PaletteId`, `tpn-palette`), because `ThemeService`
covers both the mode and the palette; users only ever see "theme" / "ธีม".

- **One file per theme** in `src/styles/themes/<id>.css`, its light and dark tokens.
  `styles.css` imports all of them, so switching is instant and works offline; `midnight-gold`
  is the fallback on `:root` / `.dark` and is imported first.
- Tokens are scoped by attribute (`[data-palette='plum']`, `.dark [data-palette='plum']`), so
  any element with `data-palette` shows that palette: the picker's swatches preview each theme
  this way.
- `ThemeService` (`core/theme`) owns mode, palette and style (`tpn-theme`, `tpn-palette`,
  `tpn-style` in localStorage; absent = default) and sets `.dark`, `data-palette`,
  `data-style` and the `theme-color` meta on `<html>`; the inline script in `index.html` does
  the same before boot. **Adding a theme** = a CSS file, its import, an entry in `PALETTES`
  (id, English name, theme colours) and the id + colours in the `index.html` script.
- Every text/background pair in every theme passes WCAG AA (4.5:1; 3:1 for the focus ring).
  The one exception is the gold `primary` as a fill on a light page (1.8:1): the glyph on it
  is 9.6:1 and the ring uses the darker `brand` gold.
- **The app icon doesn't follow the theme** (it's fixed at install): navy, white wallet, gold ฿.

### Styles

The **style** (สไตล์, #29, [style.md](../docs/features/style.md)) is how controls and surfaces
are drawn: **Liquid Glass** (default) or **Classic**. Every theme and mode works in both. Names
stay English, like theme names. Code: `StyleId`, `STYLES`, `DEFAULT_STYLE`,
`ThemeService.style` / `setStyle`.

- **Write screens once, with tokens and the usual classes.** Liquid Glass lives only in
  `src/styles/liquid-glass.css`, every rule under `:root[data-style='liquid-glass']`, unlayered
  so it beats the utilities it restyles. It follows the classes it knows: `bg-card
border-border` (cards), `tpn-glass`, `tpn-segmented`, `bg-popover`, the drawer, `hlmBtn`
  variants (default, outline, `bg-brand/10`) and `app-calc-keypad`. Never branch a template on
  the style; the tab bar is the one exception.
- **Markers** (no look in Classic): `tpn-hero` on the one summary card at the top of a page,
  `tpn-segmented` on every segmented track (`app-tab-row` carries it).
- **Layers** (Apple's guidance): glass for controls floating over content (header buttons, tab
  bar, segmented, chips, menus, sheets, the keypad's panel); solid cards with a faint gradient
  for content (`--tint`); a faint mist on the page (`--shade`), never the accent: its glow is for
  the sign-in pages only. Each theme defines both tokens for this style; Midnight Gold and Indigo
  Night share theirs.
- **Actions**: ➕ and accent buttons are glass tinted 20% with `--primary`. Primary buttons are the
  solid `--primary` with a glossy top, text in `--primary-foreground`, like the keypad's ✓
  (`--lg-gloss`, `--lg-gloss-edge`).
- **Readability**: sheets are thicker glass (the dimmed screen would turn thin glass grey);
  `prefers-reduced-transparency` makes the glass nearly solid. Check new screens in both styles.

### Tokens

| Use                         | Token                                                              |
| --------------------------- | ------------------------------------------------------------------ |
| Page background / text      | `bg-background` / `text-foreground`                                |
| Cards, sheets (surfaces)    | `bg-card` / `text-card-foreground`                                 |
| Secondary text, inactive    | `text-muted-foreground`                                            |
| Subtle fills (chips, pills) | `bg-muted`                                                         |
| Primary action (one/screen) | `bg-primary text-primary-foreground` (via `hlmBtn`)                |
| Brand text / icons (active) | `text-brand` (the accent, darkened where needed for text contrast) |
| Secondary accent action     | `bg-brand/10 text-brand` ("gold tint")                             |
| Error, offline, destructive | `text-destructive`, `bg-destructive/10`                            |
| Lines                       | `border-border`                                                    |
| Income / expense amounts    | `text-income` / `text-expense`                                     |
| A link to view a book       | `text-book-link`, `bg-book-link/15` (its icon only)                |

- **Money and status colours are the same green / red in every theme**, so their meaning never
  changes with the look; `--income` / `--expense` pass 4.5:1 on `--background` and `--card`.
  Don't reuse `destructive` for expenses: an expense isn't an error.
- **The accent is for "you are here" and "do this", nothing else**: the ➕, the one primary
  button, the active tab, the selected option, the focus ring. Never decoration, headings or
  amounts.
- **`--book-link` is teal in every theme** (`styles.css`; owner, 2026-12): it tells a link from the
  people in the same list, so it can't be the accent, which changes with the theme.

**User colours** (book, wallet and category `color`) arrive as data and are the only raw
colours allowed: the icon circle's background, always with a **white glyph**. Never text on
the page background.

- **Shades**: each of the 10 `USER_COLORS` is a **tone** with four shades in `COLOR_SHADES`
  (light to dark), 40 colours in all, so similar wallets can stay apart. `app-color-field`
  shows the 10 swatches; picking one picks its own colour and opens a strip of its shades
  (`colorTone(hex)` finds the tone of a stored colour).
- Every colour and shade gives white at least 4.5:1 (a test checks a new one). A shipped colour
  is never removed; a row saved with a retired one is drawn with its successor (`userColor`).
  `USER_COLORS` stays the 10 (shared-activity avatars hash into it).

## 4. Typography

- **Font: Noto Sans Thai** (variable), a **loopless** Thai face with Latin and digits in the
  same family, self-hosted from `@fontsource-variable/noto-sans-thai` so it works offline.
  `--font-sans` puts it first, the system stack after. Don't add a second family; use weights
  (`font-medium`, `font-semibold`) for hierarchy.
- **Never tighten Thai line height.** Thai stacks vowels and tone marks above and below the
  line, so `leading-none` / `leading-tight` clip them.

| Role                 | Classes                                       |
| -------------------- | --------------------------------------------- |
| Page title (header)  | `text-lg font-semibold`                       |
| Big amount (summary) | `text-3xl font-semibold tabular-nums`         |
| Amount input         | `text-4xl font-semibold tabular-nums`         |
| Row title / body     | `text-base` (rows) or `text-sm` (dense lists) |
| Secondary / caption  | `text-sm text-muted-foreground`               |
| Section heading      | `text-sm font-medium text-muted-foreground`   |
| Tab bar label        | `text-[11px]` (Classic), the only text < 12px |

Text in a focusable control is at least 16px (iOS zooms otherwise).

## 5. Money and dates

- **Formats follow the UI language**: Thai `th-TH-u-ca-gregory`, English `en-GB` (day-month
  order, like Thai), from `LanguageService.locale()`. Both show ฿ (`narrowSymbol`).
- **Amounts** are integer minor units in data, formatted only with `Intl.NumberFormat` and the
  currency's digits (`AGENTS.md` → Money & dates). Always `tabular-nums`, right-aligned in lists.
- **Direction is sign and colour together**, never colour alone: expense `-฿120.00` in the
  expense colour, income `+฿25,000.00` in the income colour. A transfer, a debt entry and any
  other move of money follow the money in each wallet (out = −, red; in = +, green) on a muted
  badge (⇄, a hand), and never count in รายรับ / รายจ่าย / สุทธิ (transfer.md, debt.md).
- **A list whose rows share one currency drops the symbol** (the balance above shows it); it
  comes back when rows mix currencies.
- **Totals in different currencies** are one line per currency, never added together, in the
  book's wallet order, each led by the currency's **flag and code** (`app-currency-flag`, a
  static SVG; never an emoji flag), because "$" and "¥" are shared. A one-currency-at-a-time
  screen (Reports) names it once, on its first card; a page opened from it only when it isn't baht. A page's big balance (the Transactions tab) keeps
  the first currency large and shows each other one as a small `bg-muted` chip under it, flag
  then amount, so a second currency doesn't double the header. Picking a currency is a grid of round flags per
  continent (`sheets/currency-pick`), never a dropdown or a search.
- **Dates**: relative words for recent days (วันนี้ / Today, เมื่อวาน / Yesterday), then a short
  date (`จ. 14 ต.ค.` / `Mon 14 Oct`). Both languages show the **Gregorian year** (ค.ศ.), so
  nobody converts eras. Stored dates stay `YYYY-MM-DD`.

## 6. Components and patterns

Controls are spartan/ui (`hlm*`). Build these patterns from them instead of inventing new ones.

### Actions and feedback

- **Buttons**: at most **one** `default` (filled) button per screen, the main action. `outline`
  for secondary actions, the gold tint (`bg-brand/10 text-brand`) for a second secondary
  action beside an outline one (two side by side must not look the same), `ghost` for toolbar
  icons, `destructive` for delete. Icon-only buttons always have an `aria-label`.
- **Button order** (owner, 2026-12): a **pair** of a main action and its alternative (ล้าง /
  ดูรายงาน, ยกเลิก / ลบ, ข้าม / บันทึก) puts the alternative **left** and the main action
  **right**, the main one wider in a sheet footer (`flex-1`) and the pair at the right edge in a
  row; as on iOS and Android. A stack puts the main action on top. A hero card's row of peer
  actions (no cancel among them) leads with the main one (below).
- **Glass buttons**: a header's ✕ / ‹ sits in a glass disc and its right-hand icons share one
  glass capsule (`tpn-glass`); so do the page header's ‹, the wallet pill, the period strip's unit button and the date row's ‹ ›. **One size for all**: a 36px disc (`size-9`, a pill `h-9`)
  with an 18px icon, the tap area still 44px (`tpn-hit`).
- **Delete**: act at once, then offer **undo** in a toast. Confirm first only when undo is
  impossible (wiping local data, removing a shared member, deleting a book or a wallet, which
  go as tombstones other devices act on). The confirm is a view in the same sheet (‹ back, a
  line on what goes with it, a destructive button). **Archive** (a wallet) and **hide** (a
  category) act at once and offer undo in their toast.
- **Toasts** (spartan `sonner`) sit at the **top** of the screen, above an open sheet, so they
  never cover the keypad or a sheet's main button; about 4s, one short thing, at most one
  action (เลิกทำ), which works over a sheet without closing it.
  - **No toast on a frequent save the screen already shows**: adding or editing a transaction
    or a transfer, or paying a card, closes the sheet onto the list that shows the row.
    "บันทึกแล้วเพิ่มต่อ" keeps the sheet open, so it still toasts.
  - Rare saves (a wallet, a category, a book, a debt, an event, security settings) keep a short
    "saved" toast. Undo, errors and things that happen away from the screen (a rule recorded,
    a failed sync, an invite) always toast.
- **Loading**: local reads are instant, so no spinner for them. A network action puts a spinner
  in the button that started it and disables it. Skeletons only for online-only lists.
- **Errors from the server** show as one line, `role="alert"`, `text-sm text-destructive`,
  right under the field (`-mt-2`, 8px below it) or above the button they're about; one at a
  time, cleared once the user edits the form. Field validation stays in the `*-field`. An
  "only works online" notice is a tinted block (`rounded-xl bg-destructive/10
text-destructive`) and the action it blocks is disabled.
- **Empty states**: `app-empty-state` (icon in a muted circle, one heading, one line of help),
  plus one button for the obvious next step where it makes sense ("เพิ่มกระเป๋า"): the main
  (filled) button under it. A list page's only add button while the list is empty, since there's
  no list toolbar yet (Lists and content, below).

### Sheets and forms

- **Bottom sheet** (spartan `drawer`) for every create / edit / pick, never a centred dialog.
  **Every sheet is the same near-full height** (`92dvh`), so its main action is always in the
  same place. Dismiss by swiping down, the backdrop or ✕; no grab handle. Closing never asks,
  even with unsaved input: the forms are short. Inside, `app-sheet-frame`: **✕ left** (or
  **‹ back** in a later view), the **title centred**, at most two **icon buttons right** (each
  with an `aria-label`), a scrolling body, **one main button pinned at the bottom** (no "ปิด");
  a view with nothing to confirm (the icon picker) has none. A sheet that is one of two forms
  (รับ/จ่าย, โอนเงิน; the share sheet's รูป, ลิงก์; a new debt's ยืมมา, ให้ยืม) has a **header switch** (`app-sheet-switch`) at the
  header's right in the title's place, the title kept for screen readers (`titleHidden`): 36px high,
  two equal ovals at least 64px wide, a thumb in the accent colour, the text one size and weight on
  both sides. Only for two modes that change the whole sheet, in short words; a page's tabs, a
  form's value, three options or a view that needs its title keep a full-width segmented track.
  The TH | EN switch of the pages outside the shell (`app-language-switch`) looks the same, in a
  `tpn-glass` capsule of its own. More steps are views in the same
  sheet (§8). A sheet not needed at start loads with `@defer`. The sheet's bottom padding is
  `--tpn-sheet-pb` (`styles.css`): 16px, or the safe area + 8px where there is one, so the main
  button never sits on the iPhone home indicator; whatever covers the footer (the keypad)
  reaches the bottom edge with `bottom: calc(var(--tpn-sheet-pb) * -1)`.
- **Forms**: always the shared `*-field` wrappers (`AGENTS.md` → Forms), stacked full width,
  `gap-4`; the label 12px above the input, the hint and the error 4px under it. Long forms
  (password, phone) keep labels.
- **Compact sheet forms** (a named thing with an icon: book, wallet, category; also the
  transaction-like forms): **one card of rows told apart by their icons, no labels above them
  and no hints** (labels stay for screen readers). A named thing's row 1 is its icon on its
  colour (a 52px button with a small pencil) and the name across the rest
  (`app-name-icon-field`); the icon opens an "ไอคอนและสี" view (colours, then the icon grid)
  where a pick only selects and ‹ takes it back to the form. Further rows are one line each;
  errors show under their row, one at a time. Less used options fold under "เพิ่มเติม".
- **Form rows that open a view** (wallet, category, repeat, a switch list): label or value left,
  ›, the view slides in and ‹ keeps the choice. Pick views list items like list rows
  (`app-wallet-pick`: badge, name, an optional note and balance).
- **Date row** (`app-date-row`, every form with a date): ‹ › a day, the middle opens the native
  date picker.
- **Amount keypad** (`app-calc-keypad`, every sheet with an amount; behaviour in
  transaction.md → Web screens): numbers only, 7 8 9 ⌫ / 4 5 6 C / 1 2 3 ✓ / 0 000 ., keys at
  least 44px growing to just under the date row; quick-amount chips on top (THB only). A key
  or chip lights up in `--primary` while the finger is on it and fades back over 300ms. It
  covers the main button while open (✓, then save; nothing moves). Liquid Glass (style.md
  rule 9): a recessed tray, solid keys lit like glass, ⌫ / C a pale accent tint, ✓ the solid
  accent, a held key dips to 96%.
- **Action rows** (`app-action-rows`, `shared/components/sheet`): when a form has more than two
  things to do besides saving, they leave the header (which keeps ✕) and become rows in a
  titled group at the end of the form ("จัดการหมวดหมู่"): icon, label, one muted line, ›. A row
  that can't apply is hidden; delete is always the **last** row, red, and when it can't run it
  stays faded with the reason as its line. A row that acts at once (hide, archive) keeps the
  form open and toasts with undo.
- **Switch list** (`app-toggle-list-field`): a card of rows (40px badge, name, a switch right;
  children 32px and indented), the whole row is the switch (`role="switch"`). A row that
  follows something else shows off, dimmed and disabled, with one muted line saying why. It sits
  in a later view, opened from a form row, and saves with the form.
- **Segmented control** (`app-segmented-field`): two or three short choices in a `bg-muted`
  track, a `bg-card` thumb sliding to the chosen one (§8); every option
  `font-semibold`, only the colour changes. As tabs above a list it is
  **`app-tab-row`** (`role="tablist"`, the label carries any count, "ยืมมา (2)"), which switches
  a view and isn't a form control. Every track carries `tpn-segmented` (a capsule with a glass
  thumb in Liquid Glass; `data-tint` + `--tpn-tint` on the thumb tint it). A track
  spans the width of its card or page, the options sharing it equally (the Reports view switch
  too, icons only).

### Lists and content

- **List rows**: at least 56px tall: a 40px icon badge on the left (`app-icon-badge`, the user
  colour, white glyph), title and a muted subtitle in the middle, amount right. Tap opens; no
  swipe-only actions. A badge can carry a 20px badge on its corner (the wallet, on "ทุกกระเป๋า":
  `app-wallet-corner`): a circle, or for a credit card a rounded square of the same size, since
  at 20px the glyph can't be read and colours repeat, but the shape can (credit-card.md rule 10).
  A row's small marks after its title (↻ from a rule, a hand for a debt, an event tag) are
  muted icons or gold-tint tags, never colour alone.
- **List toolbar** (`app-list-toolbar`, `shared/components/list-toolbar`; owner, 2026-12,
  [mock-up](../docs/features/mockups/list-add.html)): every list page's heading row, at the top of
  its list once it has a row (an empty list shows the empty state's button instead). The
  heading (`text-sm font-medium text-muted-foreground`, with the count) left, the list's own
  actions right as 44px icons, the main one last: ⇅ (order mode, §8) then **＋**
  (add, a gold tint, named by its `aria-label`: "เพิ่มหมวดหมู่", "เชิญสมาชิก"). It **sticks under
  the app header** while its list scrolls (`top: var(--tpn-header-h)`, set by `AppHeader`), so
  adding is never a long scroll away: Classic gives it the page's background and a line under it
  once stuck, Liquid Glass the header's blurred fade. No add button at the end of a list. ＋
  is removed at the limit (the "limit" line stays under the list) and in order mode; offline both
  stay, disabled. A list of several kinds keeps one ＋, which opens a short pick sheet of the kinds,
  each named with a line of examples (รายการซ้ำ: "รายรับ / รายจ่าย", "โอนระหว่างกระเป๋า"), never
  a second add button; with one kind possible it opens that form at once. A page that adds **two
  different things** (แชร์กระเป๋า: a member, a link) has no toolbar: two equal cards on top, each a tinted
  icon circle, the action's name and what it does, over one list (owner, 2026-12,
  [mock-up](../docs/features/mockups/sharing-add-3.html)). An action on the
  whole page rather than the list (คืนเงิน on a debt's page) sits on the page's hero card
  instead. The app header never takes a page's actions: it is the app's
  (‹ or the book, the title, the sync status).
- **Settings-style pages** (the Account tab and its pages): titled groups of link rows, each a
  40px muted icon square (the current book's row: its own badge), its name, one muted line on
  what's there (a count, not the book's name: the group's title says which book) and ›; settings live on
  their own pages, never inline, and use no dropdowns. A page inside a tab shows ‹ in the header.
- **Category tree**: a parent's sub-categories sit in a panel tinted with the parent's colour
  (`color-mix`, 9% light / 15% dark) with a soft 3px bar in that colour on its left
  (`.tpn-tree` in `styles.css`, `--tree-color` on the element).
- **Hidden in place**: a list that also shows hidden items keeps each in its own place, its
  badge faded, its name muted and a muted line ("ซ่อนอยู่"), rather than moving it to a folded
  group. A folded group's header may say what it still adds ("เก็บถาวร (n) · นับในยอดรวม ฿x").
- **Summary card** (`app-money-summary-card`): second to the list, people come for the rows. รายรับ
  | รายจ่าย on top, สุทธิ semibold, small muted lines only when they say something; no charts
  (Reports has them). Several currencies make one table, a row per currency.
- **Notice strip** (ถึงกำหนด, a card that owes money): one 44px line above the list, a rounded
  `bg-brand/10` capsule with a `border-brand/30` line, a 28px `bg-brand` icon disc, the text cut
  to fit and either › (opens a sheet) or one small button.
- **Hero card**: the pattern is a report's category page (owner, 2026-12: H3, the model for the
  others). **Top**: a 44px badge, beside it the name over the main figure
  `text-3xl` bold, and the card's own action as a glass disc in the top-right corner. **Below** a
  hairline: up to two figures side by side, each semibold over its muted label, a line between;
  one figure alone is one line. The top reads on its own, so a shared picture is the top alone.
  Lit by the user colour it is about, from the badge's corner; text sits on that light, so keep it
  weak in light mode (AA). Don't force it where two figures lead (the Reports summary). A debt
  and an event still have the older centred card (a bar or the figures under the amount, facts
  lines, a pencil; its actions in one row under it: main, gold tint, outline); they move to this
  one in a change of their own (ROADMAP → Backlog).
- **Charts** are plain elements with token colours and user colours, never a chart library;
  every bar a button with an `aria-label`. Identity is carried by badge and name, since user
  colours may repeat.

### Shell parts

- **Tab bar**: four tabs and ➕. The lit tab is `text-brand` with icon stroke 2.4 (not colour
  alone); the others `text-muted-foreground`; focus shows a ring around the icon. A page opened
  from another tab keeps the tab it came from lit, so the bar never jumps.
  - **Liquid Glass**: a glass capsule of the four tabs as 24px icons only (each named by
    `aria-label`, so keep them distinct), a glass **lens** under the lit one that slides to the
    next, and ➕ a 56px glass disc tinted 20% on the capsule's right.
  - **Classic**: labelled tabs, no pill or fill under the lit one, ➕ raised in the centre.
- **Status**: the header's sync status (`layout/sync-status`), the same 44px icon on every tab:
  a green cloud with a tick (synced), a cloud with the waiting count, a red crossed cloud with a
  count (offline, server not answering), a red cloud with an alert and the refused count
  (errors), a spinning arrow while syncing. Shape and colour together. Its words ("รอ sync 3")
  are its label, announced politely (`role="status"`); the sync sheet says them in full.
- **Strip under the header**: the update banner, `bg-muted px-4 py-2 text-sm`, text left, one
  44px button right.
- **PIN entry** (`app-pin-pad`): six 16px dots over a 3×4 keypad of 72px round `bg-muted` keys
  (`text-3xl`), Backspace bottom right, a hardware keyboard works too; the sixth digit submits.
  Errors and the attempts warning sit in one `role="alert"` line between the heading and the
  dots. Choosing a PIN types it twice (`app-pin-setup`).
- Keypads take `touch-manipulation`, so tapping one key twice fast never zooms the page; pinch
  zoom still works.

## 7. Icons

- **lucide** (`@ng-icons/lucide`, `NgIcon` + `provideIcons`), outline, plus **our own `tpn`
  SVGs** (`tpn-icons.ts`) where lucide has no clear picture, drawn in lucide's style (24 × 24,
  2px round stroke, no fill). No other icon library, and never a bank's or brand's logo
  (brand marks for sign-in: `shared/components/brand`).
- Sizes: 20px in rows, 24px in headers and the Liquid Glass tab bar, 18px in glass buttons,
  larger only in empty-state circles.
- Decorative icons get `aria-hidden="true"`; an icon that is a control's whole label needs an
  `aria-label` on the control.
- **User icons** (`shared/components/icon-badge/user-icons.ts`): curated sets for books
  (`BOOK_ICONS`), wallets (`WALLET_ICON_GROUPS`) and categories (`CATEGORY_ICON_GROUPS`),
  grouped by meaning and shown as a grid; each icon in one group. Stored by export name
  (`lucideCoffee`, `tpnBankColumns`), no uploads; an unknown name shows the set's default.
  Icons say what the thing is at a glance (several banks and cards, faces for family members),
  no letter badges. **Never rename or remove a shipped icon.** A new `tpn` icon is checked at
  20px in a 40px badge beside lucide's before it ships.

## 8. Interaction and motion

- **Touch targets ≥ 44 × 44px.** Pad small icons out to that size instead of making them bigger.
- **No hover-only behaviour.** Every hover style has a visible `focus-visible` twin and works by
  tap.
- **Long-press is a shortcut, never the only way.** Reordering is an order mode where each row
  has one grip handle (`lucideGripVertical`, CDK drag-drop): hold ~0.3s on touch (at once with a
  mouse), then drag; the handle also moves its row with ↑ / ↓. The mode's button is in the list
  toolbar (§6 Lists and content) as an icon only (owner, 2026-12,
  [mock-up](../docs/features/mockups/reorder-mode.html)): `lucideArrowUpDown` outlined to enter
  ("จัดลำดับ"), `lucideCheck` in the primary colour in the same place to leave
  ("เสร็จสิ้นการจัดลำดับ", `listToolbar.*`); each name is its `aria-label` and `title`. No
  banner: one muted hint line under the list. Holding a row ~0.5s (`appLongPress`,
  `shared/components/long-press`) enters the mode too, with a short buzz where the phone has one;
  the release doesn't open the row, and a move over 10px is a scroll. While ordering, the
  list's ＋ (and transfer) are hidden.
- **Motion**: 150–250ms, ease-out. Nothing loops. Under `prefers-reduced-motion` the movement
  goes and a fade stays.
  - **Along an order** (`appSlide`, `shared/components/slide`): content that changes along a
    row (period tabs, on Transactions and the report pages) slides in from the side it moved to,
    while a page's first card stays and its figures roll; a sheet's views slide by depth like a
    navigation stack (a step in from the right, ‹ brings the earlier one from the left); pages
    likewise, and the header's ‹ goes back to the page it was opened from (`NavHistory`), not
    always its parent. A view whose text field takes the focus as it opens (the note) shows in
    place (`appSlideStill`): iOS draws the caret where the field ends up.
  - **No order** (switching tabs): the page fades in with an 8px rise, 250ms (`appFadeIn` on
    `<main>`, keyed on the tab).
  - **Order mode** (the list toolbar): ＋ shrinks and fades as its slot folds, so ⇅ slides into
    its place, and the icon turns into ✓ (one turns away as the other turns in), 250ms; back the
    same way. The order hint and the transfer button fade in with a 4px drop and out
    (`tpn-hint-enter` / `tpn-hint-leave` in `styles.css`, for `animate.enter` / `.leave`).
  - **Menus** grow from their button's corner with a fade, 150ms in, 100ms out; a second
    level slides.
  - **Every switch** (the header switch, segmented controls, tab rows, the Reports view switch) has
    one thumb, `app-switch-thumb`: it slides across in 450ms with a slight overshoot and squeeze,
    in both styles; it is still when it first shows, and reduced motion moves it at once. The
    share sheet's content changes with its switch.
  - **Sheets and the keypad** slide up as they open and down as they close.
  - **Big figures** (a page's balance or total, the Reports summary, a category's total) are
    `app-rolling-number` (`shared/components/rolling-number`): when the value changes, the
    changed digits roll up on a small drum with a bounce, left to right, 460ms (longer than
    the range, owner 2026-12, so the bounce shows); the first value shows still. Reduced motion
    leaves a 200ms cross-fade. Its glyphs are drawn in CSS, so the text is in the page once.
  - **Liquid Glass** adds a little iOS-like spring, only `transform` / `scale`: the tab lens
    slides in 450ms with a slight overshoot and squeezes as it goes; glass buttons shrink to 94%
    and keypad keys to 96% while pressed. All of it stops under reduced motion.
- **Keyboard**: numeric fields use `inputmode="decimal"` or `"numeric"`. Keep the focused field
  visible above the keyboard. A one-line view's return key reads "done" and goes back.

## 9. Dark mode

- Light, dark, or follow the system (default).
- **Dark = very dark page, lighter surfaces, white text**, tinted by the theme. The page
  (`--background`, L 0.16) is the darkest layer, cards and sheets (`--card`, L 0.22) one step
  lighter, chips (`--muted`, L 0.29) one more: in the dark, elevation reads as lighter because
  shadows don't show (iOS, Material).
- Tokens handle almost everything. Look hardest at user colours, shadows (nearly invisible) and
  borders, and at controls that rely on a fill to stand off their surface (a plain `bg-card`
  key on a `bg-card` sheet vanishes).

## 10. Accessibility

WCAG 2.2 AA (AXE, `AGENTS.md`):

- Text contrast at least 4.5:1 (3:1 for large text and icons). `muted-foreground` passes on
  `background`; don't put it on `muted`.
- Every control has a visible label or an `aria-label`. The current tab has
  `aria-current="page"`.
- Focus is always visible. A sheet takes focus as it opens and gives it back to the opener.
- `<html lang>` follows the UI language. Never hard-code text in templates (§11).

## 11. Writing (UI text)

- **Two languages: Thai (default) and English**, switched with no reload. Every string exists
  in both (`core/i18n/th.json`, `en.json`; `AGENTS.md` → UI text). Write the Thai first, then
  an English line that says the same thing naturally, not literally.
- **Keep English where Thai would sound odd**: theme and style names, PWA, PIN, OTP, email. The
  app name stays ตังค์ไปไหน in both. Languages show as **TH / EN** everywhere (the codes read
  the same in either language); the label is just ภาษา / Language.
- **Thai: formal but easy to understand.** Standard written Thai in short sentences: no
  colloquial words (ใช่ไหม, เลิกทำไม่ได้, เอา…ออก, ติ๊ก), no ครับ/ค่ะ (the user may be anyone in
  the family), no stiff official register (`บันทึกแล้ว`, not
  `ระบบได้ทำการบันทึกข้อมูลเรียบร้อยแล้ว`). Address the user as คุณ, never ท่าน. Quote names and
  button labels with curly quotes “…” in both languages.
- **Set phrases** (the same wording each time):
  - A confirm asks with "…หรือไม่": `ลบหมวดหมู่ “ค่าอาหาร” หรือไม่`, never "ใช่ไหม".
  - Can't be undone: `การลบนี้ย้อนกลับไม่ได้ และ…จะถูกลบออกจากอุปกรณ์อื่นของคุณด้วยหลัง sync`.
  - Online only: `ต้องออนไลน์ก่อนจึงจะ…ได้`.
  - A taken name: `ชื่อซ้ำกับหมวดหมู่อื่น` / `ชื่อซ้ำกับกระเป๋าอื่นในสมุดนี้`.
  - Input: `กรอก…` (never ใส่ or กรุณา); taps: `แตะ` (`กดค้าง` for a long press), with the
    button's name quoted: `แตะ “ส่งรหัสอีกครั้ง”`. Edit is `แก้ไข`, retry `ลองใหม่อีกครั้ง`.
- **English: plain and short, sentence case** ("Add wallet"), no exclamation marks.
- **Buttons are verbs**: บันทึก / Save, ยกเลิก / Cancel, ลบ / Delete, เพิ่มกระเป๋า / Add wallet.
- **Errors say what happened and what to do**: `ส่งรหัสไม่สำเร็จ ลองใหม่อีกครั้ง`, not
  `เกิดข้อผิดพลาด`.
- **Glossary**: one word per thing, everywhere (root `CLAUDE.md` → Naming for the code side).
  A feature's own words are in its doc (Web screens → Glossary).

  | Concept          | Thai                              | English                   | Note                                         |
  | ---------------- | --------------------------------- | ------------------------- | -------------------------------------------- |
  | Transaction      | ธุรกรรม                            | Transaction               |                                              |
  | Book             | สมุด                               | Book                      | A separate area of money (code: book)        |
  | Profile          | โปรไฟล์                            | Profile                   | The user: name, email (code: user)           |
  | Wallet           | กระเป๋า                            | Wallet                    | Not กระเป๋าเงิน (only in icon names)           |
  | Category         | หมวดหมู่                            | Category                  |                                              |
  | Hide / show      | ซ่อน / แสดง                        | Hide / Show               | A category, off in every wallet              |
  | Not used         | ไม่ใช้                              | Off / Not used            | A category off in one wallet only            |
  | Archive          | เก็บถาวร / เลิกเก็บถาวร              | Archive / Unarchive       | A wallet only; still counted in the total    |
  | Sub-category     | หมวดหมู่ย่อย / หมวดหมู่หลัก (parent)    | Sub-category              | "Parent category" in English                 |
  | Income / expense | รายรับ / รายจ่าย                    | Income / Expense          |                                              |
  | Balance          | คงเหลือ (summary), ยอดเงิน (wallet) | Balance                   |                                              |
  | Transfer         | โอนเงิน                            | Transfer                  |                                              |
  | Budget           | งบประมาณ                          | Budget                    | Backlog                                      |
  | Start / end bal. | ยอดเริ่มต้น / ยอดสุดท้าย               | Starting / Ending balance | A period's two ends (not ต้นงวด), sr-only     |
  | Report           | รายงาน                            | Report                    |                                              |
  | Recurring        | รายการซ้ำ / ทำซ้ำ (the form's row)  | Recurring / Repeat        | ถึงกำหนด / Due, ข้าม / Skip                    |
  | Event            | อีเวนต์                             | Event                     | Not ทริป (a trip is one kind of event)        |
  | Tag              | แท็ก / เพิ่มแท็ก                      | Tag / Add tag             | Not Tag in Thai text, not สร้างแท็กใหม่         |
  | Device           | อุปกรณ์                             | Device                    | Counted with เครื่อง: "อุปกรณ์อื่น 3 เครื่อง"        |
  | Mobile number    | เบอร์มือถือ                          | Mobile number             | Not เบอร์โทร                                  |
  | Settings tab     | ตั้งค่า (the account tab)            | Settings                  | Not โปรไฟล์ (the user) nor บัญชี (a bank)       |
  | Online / offline | ออนไลน์ / ออฟไลน์                   | Online / Offline          |                                              |
  | Sync             | sync                              | Sync                      | Stays English in Thai: "รอ sync", "sync แล้ว" |
  | Undo             | เลิกทำ                             | Undo                      |                                              |
  | Theme / mode     | ธีม / โหมดสี                        | Theme / Mode              | Theme names themselves stay English          |
  | Style            | สไตล์                              | Style                     | Classic / Liquid Glass stay English          |

## 12. Before opening a PR with UI changes

1. Screenshot the screen at **375 × 812, light and dark**, in **Liquid Glass and Classic**
   (default theme), and look at it. Then flip through the other themes once.
2. Switch to **English**: nothing overflows (English labels are often longer) and no raw key
   (`wallets.emptyHeading`) shows.
3. Touch targets, safe areas (header, tab bar, a sheet's footer), and the keyboard never covers the focused
   field or the Save button.
4. Offline, if it reads local data: it still renders.
5. Only tokens, translation keys, lucide / `tpn` icons, spartan controls and glossary words. A
   new pattern is added here in the same PR.
