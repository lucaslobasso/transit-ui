# transit-ui design

The visual rules for Terminal (video), Tube (music), Line (manga and books) and Route (files), and the neutral base Dial borrows.
Since 0.4.0 the family is "quiet": solid surfaces, one palette per app, colour only where it means something.
Read this before changing `src/*.css` or app CSS that sits on top of it.

## Mode

Operate. People open these apps to start a film, an album or a chapter, on a TV across the room or a phone in the
hand. The UI stays out of the way of the artwork. Changes refine what is here; layout, nav structure, Fira Code,
icons and behaviour are fixed.

## Palette

Each app has a four-colour Coolors palette (Route six since 0.5.1) (`--palette-1..4` in `src/accents/<app>.css`, details in
`docs/palettes.md`). Use these colours and tints of them only. No off-palette accents.

Every palette colour has one clear, visible job (tested: each `--palette-n` is used as a role):

| App | Colour | Job |
|---|---|---|
| Terminal | Cerulean `#477998` | the nav: rail, drawer and phone bar, exact (`--nav-surface`), the app icon's colour (0.4.3) |
| | Coffee Bean `#291f1e` | the content background (`--bg`, exact since 0.4.1); surfaces step up from it |
| | Brown Red `#a3333d` | the accent, exact as a fill (primary buttons, toggles; light text on it); `--accent-text` `#d26e77` as text and icons; `--danger` is an orange `#f29a3e` (0.4.3) |
| | Tea Green `#c4d6b0` | secondary: progress, watched / in library, selected chips, `.btn-secondary`, title pills (tint `#e2ecd7`), count badges |
| Tube | Molten Lava `#6f1a07` | the nav, 12% less saturated `#691e0d` (0.4.4); its hue lightened `#d66a52` is the accent (actions, focus) |
| | Dark Coffee `#2b2118` | the neutrals are tinted toward it (`--bg` `#261e17` since 0.4.1); `--on-secondary` |
| | Ivory Mist `#f7f3e3` | text, paper pills (the playing row, titles), nav text and badges |
| | Platinum `#ecf0f1` | secondary: progress (`--progress-fill`), selected chips, secondary buttons, count badges |
| Line | Turf Green `#2c6e49` | the nav, exact; also the secondary fill (selected chips, `.btn-secondary`; lightened at its hue to `#307850` in 0.4.1 to stand off the bg), tying them to the rail |
| | Onyx `#171614` | text on paper; the neutrals are warm near-blacks around it (`--bg` `#201f1c` since 0.4.1) |
| | Sea Green `#4c956c` | the accent, lightened `#3ea36a`: actions, focus, reading progress |
| | Light Yellow `#fefee3` | text, paper pills, unread / count badges, nav text |
| Route | Plum `#5e2a55` | the nav, exact; the app icon's colour; `--warm` (0.5.0) |
| | Orchid `#c98bc0` | the accent, exact: actions, focus, progress (Raisin text on it) |
| | Lavender Blush `#f6ebf2` | the text tone (`--text`, exact); the nav label and muted icons are mixes of it |
| | Light Blue `#93b7be` | secondary: selected chips and `.btn-secondary` (Raisin text on it) |
| | Mint Cream `#f1fffa` | paper pills, count badges, nav text, current item and badge |
| | Raisin `#1f191d` | text on paper and on the secondary fill; the neutrals are warm near-blacks tinted toward Plum (`--bg` `#241d22`) |

Tints are allowed only where contrast needs them (accents on dark, nav muted icons). Tube's danger is a rose
`#f2679b`, 34 degrees off the accent; Line and Route keep the default danger and success.

The PIN gate (0.5.0, `src/auth/`) follows the same rules: a flat `--bg` page, the brand glyph on a `--nav-surface`
tile, `--surface-1` user tiles and `.btn` keys; the accent only on the focused key and OK; a wrong PIN shakes the
dots (transform only, off with reduced motion).

Contrast floors (tested in `test/theme-contrast.test.mjs`): text and muted text 4.5:1 on `--bg`, accent 4.5:1 on
`--bg` and 3:1 on `--surface-3`, focus 3:1, on-accent / on-secondary / on-paper 4.5:1, progress 3:1 on `--bg`; on the
nav: `--nav-text`, `--nav-label`, `--nav-current` 4.5:1, `--nav-muted`, `--nav-focus`, `--nav-badge`, `--nav-online`
3:1, `--on-nav-badge` 4.5:1 on the badge.

## Surfaces and elevation

- Background: flat `--bg`. No ambient gradients or washes behind content (`--bg-ambient` is `none`).
- Surfaces: opaque `--surface-1..3`, one step at a time. A 1px `--line` edge separates them.
- Elevation: `--shadow-2`, a soft offset shadow, only on layers that float: sheets, dialogs, toasts, menus and
  `.glass` panels. Bars, pills, cards and buttons have no shadow.
- Scrims are flat `rgba(var(--bg-rgb), a)`, except the functional bottom scrim on artwork (`.card-shade`) and video.
- The `.glass*` class names and `--glass-fill*` tokens are 0.3.x names kept as aliases of the solid set. Use the
  surface tokens in new CSS.

## Accent

The accent marks the primary action (`.btn-primary`), the current selection of a focused control, the focus ring
(`--focus`) and, where the palette gives it that job (Line), progress. The nav does not use it. It is never decoration, never a background wash and never a
glow. Errors and destructive actions use `--danger`, never the accent. `--secondary` marks the selected chip or
segment; `--paper` is for the few light elements with dark text.

## Navigation: on colour

The rail, the drawer and the phone bar are one solid block of a palette colour (`--nav-surface`: Terminal Cerulean,
Tube Molten Lava, Line Turf Green), the one large area of colour in each app. Everything on it is drawn from the
palette's light colour, never the accent (an accent on a coloured block is low contrast):

- `--nav-text`: the brand name, the clock, hover and focus text (the full light colour).
- `--nav-label`: drawer and phone-bar labels, the status text; a light mix that keeps 4.5:1, weight 500.
- `--nav-muted`: inactive icons; the light colour mixed into the rail, 3:1 or more.
- `--nav-current`: the current item's icon, label (weight 600) and its edge bar; the full light colour. No pill fill,
  no glow. The bar glides to the new item (transform only), the one motion in the nav; on the phone bar it sits on
  the top edge of the current slot.
- `--nav-focus`: the focus ring inside the nav, with a `--nav-surface` gap (the content ring uses `--bg`).
- Hover / focus fills: `rgba(var(--nav-text-rgb), 0.1 / 0.14)`, solid.
- `--nav-badge` / `--on-nav-badge`: count badges on items, paper with the dark text.
- `--nav-online`: the online dot (3:1); offline is a hollow ring in `--nav-text`.
- `--nav-edge`: none; the colour block separates itself. The drawer keeps its soft open shadow and the flat scrim.

The brand is the app's glyph alone (`Nav brand.glyph`: `brand-terminal`, `brand-tube`, `brand-line` in `icons.ts`,
drawn by `tools/appicons/nav-glyphs.mjs` from the app-icon geometry) in `--nav-text`, sized and placed like the nav
icons. No icon tile on the nav: the app icons (TV, Windows, favicon, PWA) keep their tiles.

The Windows caption pill sits over the content, so it stays a content surface. Defaults in `tokens.css` keep a dark
neutral nav for anything without an accent file (Dial).

## Sizes

One spacing and sizing scale for the apps, in `src/tokens.css`. The unit is 0.4rem (4px at a 10px rem; the
root rem is about 11.2px on phones, 12px at 1440px and 16px on the TV, so everything scales with it). Spaces and
sizes are multiples of the unit; half-steps of 0.2rem (`--s0`) are only for nudges, hairlines and rings.

| Token | Value | Use |
|---|---|---|
| `--s1..--s7` | 0.4, 0.8, 1.2, 1.6, 2.4, 3.2, 4.8rem | gaps and paddings: tight inside a group, wider between groups |
| `--pad` | 4 / 2.4 / 1.6rem | page gutter (>=900px / <900px / <600px); horizontal rows and shelves bleed to the edge and pad back to it |
| `--icon-md` | 2.4rem | every nav icon and the brand glyph (rail, drawer, phone bar) |
| `--hit-min` | 4rem | touch floor: >= 44px at the smallest phone rem; 64px on the TV |
| `--ctl-h` | 3.6rem (4rem < 900px) | buttons, icon buttons |
| `--ctl-h-sm` | 2.8rem (4rem < 900px) | small buttons, chips |
| `--ctl-h-lg` | 4rem | text fields |
| `--pill-h` | 2.8rem | the paper title pill (not a control, so not raised on phones) |
| `--rail-w`, `--nav-tile`, `--nav-gap` | 7.2, 5.2, 0.8rem | the rail, its rows (brand included) and their spacing |
| `--tabbar-h`, `--tab-h` | 6.4, 5.6rem | the phone bar and its slots (a 0.4rem inset all round, concentric radii) |
| `--title-lh`, `--page-top` | 2.4, 2.6rem | the page title row and its top |

Alignment rules:

- The rail is one column: every row is a `--nav-tile` square 1rem from the edge with its `--icon-md` icon centred
  in it, so the brand glyph, every icon, the current bar and the clock share the rail's centre axis (3.6rem).
- The brand row's centre line (1.2rem padding + 2.6rem) is the page title line: titles are `--fs-xl`, weight 600,
  one `--title-lh` line from `--page-top`, so they centre on it; header actions sit on the same line.
- Section titles are `--fs-lg`, weight 600, in every app; the lead row's title sits on a `--pill-h` paper pill.
- Text in pills (buttons, chips, the title pill) is centred on Fira Code's caps, not its line box (0.124em of top
  padding in flex pills; measured within 0.4px).
- Count badges on nav icons are 1.6rem pills on the icon's top-right corner.
- The TV keeps the same rem geometry (16px rem): controls are 57.6px, nav tiles 83px, focus scale 1.06 with room
  for the ring inside every scroller.

## Type

Fira Code for the UI (ligatures on, off in inputs), a serif for book text (`--font-reading`). Weights 400 to 600:
hierarchy comes from size and weight steps, not colour. 700 is not used for emphasis.

## Motion

Transform and opacity only (Chromium 63 on the TV). Functional motion: the nav bar glide, sheets and dialogs
entering, focus scale. No decorative fades, sheens or shimmers beyond the loading skeleton (off on the TV).
`prefers-reduced-motion` keeps fades and drops movement.

## Bans

- `backdrop-filter` and `blur(` anywhere (lint and tests enforce it for `src/`).
- Sheens, gloss gradients and inset top highlights.
- Glows: coloured zero-offset shadows, radial accent light.
- Ambient or gradient background washes, gradient-tinted nav panels.
- Off-palette accents.
- Stacked shadows on a focused element; the ring is enough.

Chromium 63 constraints stay: no `clamp/min/max`, `inset`, flex `gap`, `aspect-ratio`, `:focus-visible`,
`:is/:where/:has`, nesting; `env()` only inside `@supports` (`tools/lint-css.mjs`).
