# App palettes

The Coolors palette of each app (stored as `--palette-1..4` in `src/accents/<app>.css`). Colour 1 is the app's identity
colour (`--accent-identity`, the icon tile and the brand mark); since 0.3.0 the other three colours drive each
app's theme: the neutrals (`--bg`, `--surface-1..3` and their `-rgb` twins), the text tone and the secondary and
semantic roles. Contrast is WCAG 2 on `--bg`: body text >= 4.5:1, UI (focus ring, filled controls, progress) >= 3:1.

Roles every accent file sets: `--bg`, `--surface-1..3` (+ `-rgb`), `--line`, `--glass`, `--glass-strong`, `--text`
(+ `-rgb`), `--text-2`, `--muted`, `--accent-identity` (+ `-rgb`), `--accent` (+ `-rgb`), `--on-accent`, `--focus`,
`--secondary` (+ `-rgb`), `--on-secondary`, and since 0.3.1 `--paper` / `--on-paper` (+ `-rgb`), `--warm` (+ `-rgb`),
`--bg-ambient` and `--nav-tint` (both `none` since 0.4.0, kept as tokens), and `--progress-fill` / `--nav-current` when
they are not the accent; plus the semantic colours it changes. Unset ones keep `tokens.css`.

**0.4.0 "quiet".** The palette is used as palette colours and their tints only: no ambient washes, glows or gradient
tints behind content (`DESIGN.md`). Surfaces are the solid neutral steps below.

**Semantic roles (0.3.1).** So the whole palette is visible, not only the accent:

- `--secondary`: selected chips / segments, `.btn-secondary` (a fill with `--on-secondary` text).
- `--paper` / `--on-paper`: the palette's light colour as a "paper" fill with dark text: the playing track row (Tube),
  unread counts (Line), `.badge-paper`. on-paper on paper >= 4.5:1, paper on bg >= 3:1.
- `--warm`: a deep second hue for small tints only (0.4.0: no background washes). Never text (text over it keeps
  >= 4.5:1, tested).
- `--progress-fill`: progress bars and watched / read marks (each colour >= 3:1 on bg, tested).
- `--nav-surface` (0.4.0 "nav on colour"): the rail, drawer and phone bar, one exact palette colour; `--nav-text`
  (+ `-rgb`), `--nav-label`, `--nav-muted`, `--nav-current`, `--nav-focus`, `--nav-badge` / `--on-nav-badge` and
  `--nav-online` are set from the palette's light colour (rules and floors in `DESIGN.md`, tested).
- `--bg-ambient`, `--nav-tint`: legacy, `none` in every theme since 0.4.0.

## Terminal: Brown Red and Cerulean on Coffee Bean

| # | Name | Hex | Role |
|---|------|-----|------|
| 1 | Cerulean | `#477998` | identity (app icon) and, since 0.4.3, the nav (`--nav-surface`, exact): text white 4.71:1, labels `#fafcfd` 4.58:1, muted icons `#d3e1ea` 3.53:1, paper badge `#e2ecd7` 3.86:1, online dot Tea Green 3.05:1. Until 0.4.2 it was the UI accent (`#5093bd`) |
| 2 | Tea Green | `#c4d6b0` | `--secondary` (selected chips, `.btn-secondary`), `--success` ("In library", the watched tick, intro zone), `--paper` and `--progress-fill` (resume bars): 12.39:1, on it `#1d1716` 11.46:1 |
| 3 | Coffee Bean | `#291f1e` | the page itself: bg `#291f1e` (exact, since 0.4.1; was `#130e0e`), surfaces step up from it: surface-1 `#342827`, surface-2 `#3f3130` (unselected chips), surface-3 `#4c3c3a` |
| 4 | Brown Red | `#a3333d` | since 0.4.3 the accent, exact as a fill (`--accent`: primary buttons, toggles, sliders, focused rows; `--on-accent` `#ede8e3` 5.57:1; 2.37:1 against bg). As text and icons `--accent-text` `#d26e77` (4.76:1, 3.10:1 on surface-3); primary hover/focus `--accent-focus` `#be3c47` with white (5.35:1); focus ring `#e09aa0` (7.10:1). Also `--warm` (tints only). Until 0.4.2 it was the nav. `--danger` is now an orange `#f29a3e` (7.23:1, hue 31) so errors differ from the accent |

Text stays a warm neutral: `#ede8e3` (15.73:1), text-2 `#c9c0ba` (10.70:1), muted `#9d928d` (6.32:1, 5.29:1 on surface-2;
Since 0.4.1 text is 13.18:1, text-2 8.96:1 and muted `#a69c97` 5.98:1 (4.62:1 on surface-2). Accent on surface-3 3.10:1.

## Tube: Molten Lava on Dark Coffee

| # | Name | Hex | Role |
|---|------|-----|------|
| 1 | Molten Lava | `#6f1a07` | identity; with 12% less saturation (0.4.4) `#691e0d`: the nav (`--nav-surface`: Ivory Mist on it 10.54:1, labels and muted icons `#c7a796` 5.24:1; 1.40:1 against bg, told apart by its saturation), `--warm` (tints only) and the app icon tile. Too dark for a UI accent as is: `--accent` is its hue lightened and desaturated 12%, `#d66a52` (4.72:1, 3.15:1 on surface-3; was `#df6449`), focus `#e99781` |
| 2 | Ivory Mist | `#f7f3e3` | `--text` (17.03:1); text-2 `#d2cbba` (11.71:1), muted `#a39a8c` (5.90:1, 4.60:1 on surface-2; was `#9a9081`). `--paper` with Dark Coffee text (14.16:1): the playing track row; nav text and badges |
| 3 | Platinum | `#ecf0f1` | `--secondary` (selected chips, secondary buttons, count badges) and `--progress-fill`: 16.50:1, on it Dark Coffee 13.72:1 |
| 4 | Dark Coffee | `#2b2118` | neutrals: since 0.4.1 bg `#261e17` (was `#14100c`; the old unselected chip colour; the Molten Lava nav is 1.43:1 from it, told apart by its saturation), surfaces `#31271e` `#3c3026` `#483a2e`; `--on-secondary` |

**Icon tile.** Since 0.4.4 every app icon is a solid tile in the app's nav colour (`nav` in
tools/appicons/design.mjs) with a simple vertical shade, so the icon and the rail match: Tube's is `#691e0d`. Until
0.4.3 the tile was a dark base with a glow, tinted to the UI accent for Tube.

**Accent vs danger.** 0.2.2 lightened Molten Lava to a red `#e8360f` (hue 11), which sat next to `--danger` `#ef6f62`
(hue 5): a selected item and an error looked alike. 0.3.0 moved Tube's `--danger` to a rose `#f2679b` at hue 337
(6.48:1, on-danger `#22060f` 6.53:1) and the accent to an off-palette ember orange `#ef6a2a`. 0.4.0 brings the accent
back to the palette: Molten Lava's own hue 11, lightened to `#df6449` (5.46:1 on bg, on-accent `#1a0a03` 5.56:1),
which is 34 degrees from the rose (tested >= 30). Errors keep their own icon and text, so colour is never the only
signal.

## Line: Sea Green on Onyx

| # | Name | Hex | Role |
|---|------|-----|------|
| 1 | Sea Green | `#4c956c` | identity; UI accent `--accent` `#3ea36a` (6.08:1, 4.55:1 on surface-3): actions, focus `#4fbc7f`, and `--progress-fill` (reading progress, solid since 0.4.0) |
| 2 | Turf Green | `#2c6e49` | the nav (`--nav-surface`, exact: Light Yellow on it 5.97:1, labels `#dfe8cc` 4.82:1, muted icons `#cadabd` 4.16:1, online dot `#98d7a5` 3.67:1) and, lightened at its hue to `#307850` since 0.4.1, the `--secondary` fill (selected chips and segments, `.btn-secondary`): 3.08:1 against bg, Light Yellow on it 5.22:1. A fill only, never text. Also `--warm` (tints only) and the read-chapter edge |
| 3 | Light Yellow | `#fefee3` | `--on-secondary`; `--paper` with Onyx text (17.65:1: unread counts, also on the nav); the EPUB reader's sepia page (Onyx text, Turf links 5.97:1); text tone: `--text` `#f5f4dc` (17.23:1, toned down a little for long sessions), text-2 `#cfcdb6`, muted `#a09f8f` (6.16:1, 4.59:1 on surface-2; was `#918f7d`) |
| 4 | Onyx | `#171614` | `--on-paper`; the neutrals are warm near-blacks around it: since 0.4.1 bg `#201f1c` (was `#0f0f0d`; the old unselected chip colour), surface-1 `#2b2a26`, surface-2 `#363531`, surface-3 `#42403b` |

Danger and success keep the `tokens.css` defaults (`#ef6f62` 6.51:1, `#6cc68a`).

## Route: Orchid and Plum on Raisin, with Light Blue and Mint Cream (0.5.0, 0.5.1)

Six colours (`--palette-1..6`); the other apps use four. 0.5.1 added Light Blue and Mint Cream.

| # | Name | Hex | Role |
|---|------|-----|------|
| 1 | Plum | `#5e2a55` | identity, the nav (`--nav-surface`, exact; 1.52:1 against bg) and the app icon tile; `--warm` (tints only). On it: Mint Cream text 10.54:1, labels `#d8c4d3` 6.58:1, muted icons `#c8b1c3` 5.43:1, online dot (success) 5.20:1 |
| 2 | Orchid | `#c98bc0` | the accent, exact (actions, focus ring `#ddaad6` 8.47:1, `--progress-fill`): 6.23:1 on bg, 3.99:1 on surface-3; `--on-accent` `#1f0f1c` 6.94:1 (9.44:1 on the focus fill). Hue 308, 57 degrees from the danger red |
| 3 | Lavender Blush | `#f6ebf2` | the text tone, exact: `--text` 14.20:1 on bg (text-2 `#cdc1c9` 9.47:1, muted `#a5989f` 5.96:1, 4.53:1 on surface-2); the nav label and muted icons are mixes of it. Until 0.5.0 it was paper and secondary |
| 4 | Raisin | `#1f191d` | `--on-paper` / `--on-secondary` (16.81:1 on paper, 8.03:1 on the secondary); the neutrals are warm near-blacks tinted toward Plum in the 0.4.1 lightness steps: bg `#241d22`, surface-1 `#2f272d`, surface-2 `#3a3138`, surface-3 `#463c44` |
| 5 | Light Blue | `#93b7be` | `--secondary` (selected chips, `.btn-secondary`; 7.66:1 on bg, 5.82:1 on surface-2) with Raisin on it 8.03:1. The one cool colour: it stands apart from the mauve accent |
| 6 | Mint Cream | `#f1fffa` | `--paper` (title pills, count badges; 16.03:1 on bg, Raisin on it 16.81:1) and the nav's text, current item, focus and badge (10.54:1 on Plum) |

Danger and success keep the `tokens.css` defaults (danger 5.59:1 on bg).
