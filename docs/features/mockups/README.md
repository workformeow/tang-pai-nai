# Mock-ups

Each file here is a **snapshot of a design decision**: the screens the owner chose from while
a feature was being decided (option names like H1 / S3, frame numbers). The feature docs and
`docs/history.md` refer to those names. Open a file straight from the repo in a browser; it needs
`_kit/` and `web/src/styles` beside it, so one file can't be sent on its own.

## Making one

1. Copy [`_template.html`](_template.html) to `<topic>.html`. A new round, or a new mock-up for a
   feature that has one, is a new file (`<topic>-2.html`), never an edit of the old one.
2. Fill in `<title>` (English) and the header: `data-doc` (the feature doc's name without `.md`),
   `data-round`, `data-date`, an `<h1>`, then **ปัญหา** and **ข้อเสนอ** in a line or two each. The
   text is Thai: the owner reads it ([thai-style.md](../../thai-style.md)).
3. Keep the order: **ปัจจุบัน** (the screen today, if there is one) → **A, B, …**, one
   `mk-option` each, `data-recommended` on one → **เทียบกัน** → **ขอให้ตัดสินใจ**. Name the frames
   A1, A2, … so the owner can point at one.
4. Draw what the question needs inside `.phone`; the rest is free. Take the app's parts from
   `_kit/app.css` first and write new CSS in the page only for what is new, with theme tokens
   (`var(--card)`), never raw colours. The screen follows [`web/DESIGN.md`](../../../web/DESIGN.md).
5. Look at it in light and dark, Liquid Glass and Classic, and at phone width before showing it.
   `?mode=dark&palette=plum&style=classic` in the address sets the look (for a screenshot).
6. Once the owner has chosen, put the choice in `data-chosen` (`"B"`, `"A C"`, or `"done"` when no
   one option names it) and the decision in the feature's doc.

Never write the bar, the theme buttons or a copy of the colours by hand: `_kit/mockup.js` draws the
bar, and `_kit/page.css` links the app's themes. A look every mock-up needs goes into `_kit/`.

| File             | What                                                                  |
| ---------------- | --------------------------------------------------------------------- |
| `_template.html` | The page to copy, with a made-up example                              |
| `_kit/page.css`  | The app's themes, the bar and the header; every mock-up               |
| `_kit/app.css`   | The app's glass and parts (header, card, row, sheet, tab bar, …)      |
| `_kit/mockup.js` | Draws the bar, the header's details, the icons (`ICONS`), the tab bar |

A page not drawn for every look says so on `<html>`: `data-controls="mode palette"` leaves out the
style, `data-fixed-mode="light"` pins the mode.

## Keeping them

- **Don't redraw them** when the app changes: they show what was on the table, not the app now.
  Only their colours follow the app. Where a mock-up and the app disagree, the feature's doc and
  `web/DESIGN.md` are right.
- Mock-ups from before the template (2026-12-26) have its bar and header, and their own parts inside
  (no `_kit/app.css`). Don't copy from them.
- **Delete a round** that was turned down or replaced by a later one once the feature is done: first
  make sure its decision is in the docs, then take out the links to it. Git keeps the file.
