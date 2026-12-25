# Style (Classic / Liquid Glass)

> Status: Built (#29, web only) — code in `web/src/styles/liquid-glass.css`, `core/theme`,
> `layout/bottom-tab-bar`, `features/account/pages/appearance-page`

## Purpose

A third look choice beside the theme (colours) and the mode (light / dark): the **style** (สไตล์)
decides how controls and surfaces are drawn. **Liquid Glass**, the default, follows Apple's
iOS 26 look: floating glass controls over solid content cards with a faint gradient. **Classic**
is the app as it was before #29, kept unchanged for whoever prefers it. Every theme and mode
works in both styles (4 themes × 2 modes × 2 styles).

Mock-ups (decisions round by round): [liquid-glass.html](mockups/liquid-glass.html) (first
look), [liquid-glass-2.html](mockups/liquid-glass-2.html) (icon-only tab bar, gradient cards),
[liquid-glass-3.html](mockups/liquid-glass-3.html) (➕ options D / E / F; E chosen; its settings
frame became the การแสดงผล layout), [liquid-glass-4.html](mockups/liquid-glass-4.html) (every
tab in E, the ➕ tint compared), [keypad-glass.html](mockups/keypad-glass.html) (the amount
keypad, options A–F; D chosen, 2026-12-12), and the page's backdrop, 2026-12-26:
[liquid-glass-5.html](mockups/liquid-glass-5.html) (no gold, A–D),
[liquid-glass-6.html](mockups/liquid-glass-6.html) (E–I),
[liquid-glass-7.html](mockups/liquid-glass-7.html) (E and H, a shade per theme),
[liquid-glass-8.html](mockups/liquid-glass-8.html) (J–M; L, the mist, chosen). Primary
buttons, 2026-12-26: [liquid-glass-9.html](mockups/liquid-glass-9.html) (A–C; C, solid and
glossy, chosen).

## Out of scope

- Real refraction: Safari can't filter the backdrop through an SVG displacement map, so the glass
  is blur + saturation + a lit rim, which reads the same on an iPhone.
- Anything beyond looks: layout, flows and text are the same in both styles, except the tab bar
  (rule 5).
- Server sync of the choice: like the theme and mode, it stays on the device.

## Data model

None on the server. `localStorage` key `tpn-style`: `classic`, or absent for the default
(Liquid Glass). `<html data-style="…">` carries it, set by `ThemeService` and, before boot, by
the inline script in `index.html` (no flash of the other style).

## Business rules

1. **Liquid Glass is the default** (owner, 2026-12, before the first users). A device that
   never chose keeps following the default; Classic is kept once picked.
2. **Classic is the app before #29, pixel for pixel.** Every Liquid Glass rule sits under
   `:root[data-style='liquid-glass']`; templates only gain marker classes (`tpn-hero`,
   `tpn-segmented`) that Classic doesn't style.
3. **Colour stays the theme's.** Liquid Glass mixes transparency and the theme's own tokens
   (`--card`, `--primary`, `--brand`, and two each theme defines for this style only: `--tint`,
   the cards' gradient, and `--shade`, the backdrop). Midnight Gold and Indigo Night share both, so
   they differ by their accent only (owner, 2026-12-26); money and user colours never change.
4. **Layers** (Apple's guidance):
   - glass for controls that float over the content: header buttons, the tab bar, segmented
     controls, period chips, menus, sheets and the amount keypad; a segmented option
     whose label carries `data-tint` (the Reports view switch, #30) tints its glass thumb with
     its own colour (`--tpn-tint`: income, expense, the text colour);
   - solid cards with a faint gradient for content; the one summary at the top of a page
     (`tpn-hero`) gets a little more of the theme's `--secondary`, not of the accent;
   - the page itself gets a faint mist in the theme's `--shade`, behind everything: soft patches over
     a fade from the top, gone behind the list, at 70% (at 42% it didn't show on an iPhone; much more
     and small labels in light mode fail AA, `web/tests/backdrop.spec.ts`). Never the accent, and no patch in the top left
     corner: a gold glow there pulled the eye from the numbers. Only the sign-in pages
     (`app-auth-layout`) keep the accent's glow, to look good;
   - the header is clear at the top of the page and frosts once content scrolls under it
     (`tpn-scrolled`, set by `AppHeader`). The mist is fixed to the screen, so a solid header would
     cut it off in a line when the page is pulled down on iOS.
5. **Tab bar**: a floating capsule of four icon-only tabs (each named by `aria-label`), a lens
   under the lit tab that slides to the next one with a little overshoot, and ➕ as a separate
   glass disc on the right (option E), tinted 20% with the accent. Classic keeps the labelled
   bar with the raised ➕ in the centre.
6. **The main action is solid, the others tinted glass**: primary buttons are the theme's accent
   at full strength with a glossy top (`--primary-foreground` text), the same as the keypad's ✓
   (owner, 2026-12-26; tinted glass at 35% looked too pale). ➕ and accent buttons (โอนเงิน, ชำระ)
   stay glass at 20%.
7. **Motion is light** (owner: smooth like iOS, not all of it): only `transform` / `scale`
   (the lens slide and squeeze, a press shrink); none under `prefers-reduced-motion`.
8. **Readable first**: text on glass keeps WCAG AA; sheets use thick glass so the dimmed screen
   behind doesn't turn them grey; `prefers-reduced-transparency` makes the glass nearly solid.
9. **The amount keypad** (option D, owner 2026-12-12): its glass panel carries a recessed tray
   (a little darker than the sheet), and the keys on it are solid, lit like glass: a white rim
   on top, a faint sheen and a crisp 1px foot, so they stand off the tray in every theme and
   mode (plain `bg-card` keys vanished into the sheet in dark mode). ⌫ / C are a pale tint of
   the accent, ✓ the solid accent with a glossy top (`--primary-foreground` text), and a held
   key or chip turns the accent and dips to 96%. Tokens `--lg-tray`, `--lg-key`,
   `--lg-key-op`, `--lg-key-sheen`, `--lg-key-edge`; ✓ shares `--lg-gloss` and `--lg-gloss-edge`
   with the primary buttons.

## Web screens

- **Account › การแสดงผล** (both styles, owner 2026-12): two grouped cards. หน้าตา: the style
  (a small preview of each), the theme (one row: the chosen name, a swatch per theme), the mode
  (segmented). ทั่วไป: the language (segmented) and the quick-amounts switch.
- Every other screen keeps its layout; the style changes how it is drawn.

## Interactions

- `ThemeService` (`core/theme`) owns mode, palette and style; see
  [`web/DESIGN.md`](../../web/DESIGN.md) §3 → Styles.
