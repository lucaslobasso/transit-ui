# transit-ui design

The visual rules for Terminal (video), Tube (music) and Line (manga and books), and the neutral base Dial borrows.
Since 0.4.0 the family is "quiet": solid surfaces, one palette per app, colour only where it means something.
Read this before changing `src/*.css` or app CSS that sits on top of it.

## Mode

Operate. People open these apps to start a film, an album or a chapter, on a TV across the room or a phone in the
hand. The UI stays out of the way of the artwork. Changes refine what is here; layout, nav structure, Fira Code,
icons and behaviour are fixed.

## Palette

Each app has a four-colour Coolors palette (`--palette-1..4` in `src/accents/<app>.css`, details in
`docs/palettes.md`). Use these colours and tints of them only. No off-palette accents.

Every palette colour has one clear, visible job (tested: each `--palette-n` is used as a role):

| App | Colour | Job |
|---|---|---|
| Terminal | Brown Red `#a3333d` | the nav: rail, drawer and phone bar, exact (`--nav-surface`); also `--danger` lightened `#e5636d` |
| | Coffee Bean `#291f1e` | the content background and surfaces (`--bg` `#130e0e`, surface-2 exact) |
| | Cerulean `#477998` | the accent, lightened `#4182ab`: primary buttons, focus ring, actions |
| | Tea Green `#c4d6b0` | secondary: progress, watched / in library, selected chips, `.btn-secondary`, title pills (tint `#e2ecd7`), count badges |
| Tube | Molten Lava `#6f1a07` | the nav, exact; its hue lightened `#df6449` is the accent (actions, focus) |
| | Dark Coffee `#2b2118` | the content background and surfaces (`--bg` `#14100c`) |
| | Ivory Mist `#f7f3e3` | text, paper pills (the playing row, titles), nav text and badges |
| | Platinum `#ecf0f1` | secondary: progress (`--progress-fill`), selected chips, secondary buttons, count badges |
| Line | Turf Green `#2c6e49` | the nav, exact; also the secondary fill (selected chips, `.btn-secondary`), tying them to the rail |
| | Onyx `#171614` | the content background and surfaces (`--bg` `#0f0f0d`, surface-1 exact) |
| | Sea Green `#4c956c` | the accent, lightened `#3ea36a`: actions, focus, reading progress |
| | Light Yellow `#fefee3` | text, paper pills, unread / count badges, nav text |

Tints are allowed only where contrast needs them (accents on dark, nav muted icons). Tube's danger is a rose
`#f2679b`, 34 degrees off the accent; Line keeps the default danger and success.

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

The rail, the drawer and the phone bar are one solid block of a palette colour (`--nav-surface`: Terminal Brown Red,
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

The Windows caption pill sits over the content, so it stays a content surface. Defaults in `tokens.css` keep a dark
neutral nav for anything without an accent file (Dial).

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
