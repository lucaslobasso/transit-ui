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

| App | Palette | Accent (`--accent`) | Secondary | Paper | Neutrals / nav |
|---|---|---|---|---|---|
| Terminal | Cerulean `#477998`, Tea Green `#c4d6b0`, Coffee Bean `#291f1e`, Brown Red `#a3333d` | Cerulean lightened `#4182ab` (nav current `#5191ba`) | Tea Green | Tea Green tint `#e2ecd7` | Coffee Bean; Brown Red is `--danger` lightened |
| Tube | Molten Lava `#6f1a07`, Ivory Mist `#f7f3e3`, Platinum `#ecf0f1`, Dark Coffee `#2b2118` | Molten Lava lightened `#df6449` (hue 11) | Platinum | Ivory Mist | Dark Coffee; danger is a rose `#f2679b`, 34 degrees off |
| Line | Sea Green `#4c956c`, Turf Green `#2c6e49`, Light Yellow `#fefee3`, Onyx `#171614` | Sea Green lightened `#3ea36a` | Turf Green (fill only) | Light Yellow | Onyx |

Contrast floors (tested in `test/theme-contrast.test.mjs`): text and muted text 4.5:1 on `--bg`, accent 4.5:1 on
`--bg` and 3:1 on `--surface-3`, focus 3:1, on-accent / on-secondary / on-paper 4.5:1, `--nav-current` 4.5:1 on the nav.

## Surfaces and elevation

- Background: flat `--bg`. No ambient gradients or washes behind content (`--bg-ambient` is `none`).
- Surfaces: opaque `--surface-1..3`, one step at a time. A 1px `--line` edge separates them.
- Elevation: `--shadow-2`, a soft offset shadow, only on layers that float: sheets, dialogs, toasts, menus and
  `.glass` panels. Bars, pills, cards and buttons have no shadow.
- Scrims are flat `rgba(var(--bg-rgb), a)`, except the functional bottom scrim on artwork (`.card-shade`) and video.
- The `.glass*` class names and `--glass-fill*` tokens are 0.3.x names kept as aliases of the solid set. Use the
  surface tokens in new CSS.

## Accent

The accent marks exactly four things: the primary action (`.btn-primary`), the current selection (current nav item,
focused control), the focus ring (`--focus`) and progress. It is never decoration, never a background wash and never a
glow. Errors and destructive actions use `--danger`, never the accent. `--secondary` marks the selected chip or
segment; `--paper` is for the few light elements with dark text.

## Navigation

The current nav item is an accent edge bar plus `--nav-current` on its icon and label. No pill fill, no glow. The bar
glides to the new item (transform only), which is the one motion in the nav. On the phone bar the same bar sits on the
top edge of the current slot. The nav surface is the app's dark palette colour (`--nav-surface`) with a hairline.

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
