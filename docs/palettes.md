# App palettes

The Coolors palette of each app (stored as `--palette-1..4` in `src/accents/<app>.css`). Colour 1 is the app's identity
colour (`--accent-identity`, the icon tile glow and the in-app glows); since 0.3.0 the other three colours drive each
app's theme: the neutrals (`--bg`, `--surface-1..3` and their `-rgb` twins), the text tone and the secondary and
semantic roles. Contrast is WCAG 2 on `--bg`: body text >= 4.5:1, UI (focus ring, filled controls, progress) >= 3:1.

Roles every accent file sets: `--bg`, `--surface-1..3` (+ `-rgb`), `--line`, `--glass`, `--glass-strong`, `--text`
(+ `-rgb`), `--text-2`, `--muted`, `--accent-identity` (+ `-rgb`), `--accent` (+ `-rgb`), `--on-accent`, `--focus`,
`--secondary` (+ `-rgb`), `--on-secondary`, and since 0.3.1 `--paper` / `--on-paper` (+ `-rgb`), `--warm` (+ `-rgb`),
`--bg-ambient` and `--nav-tint` (and `--progress-fill` when it is not the accent); plus the semantic colours it changes.
Unset ones keep `tokens.css`.

**Semantic roles (0.3.1).** So the whole palette is visible, not only the accent:

- `--secondary`: selected chips / segments, `.btn-secondary` (a fill with `--on-secondary` text).
- `--paper` / `--on-paper`: the palette's light colour as a "paper" fill with dark text: the playing track row (Tube),
  unread counts (Line), the Library title (Tube), `.badge-paper`. on-paper on paper >= 4.5:1, paper on bg >= 3:1.
- `--warm`: a deep second hue for ambient light, hero / art scrims, the player bar and the nav drawer tint. Never text
  (text over it keeps >= 4.5:1, tested).
- `--progress-fill`: progress bars and watched / read marks (each colour >= 3:1 on bg, tested).
- `--bg-ambient`: the page wash, two or three palette colours as soft radial lights.
- `--nav-tint`: the nav panel's palette gradient (rail, drawer, phone bar).

## Terminal: Cerulean on Coffee Bean

| # | Name | Hex | Role |
|---|------|-----|------|
| 1 | Cerulean | `#477998` | identity; UI accent `--accent` `#4182ab` (4.57:1, 3.47:1 on surface-3), focus `#7dafce` (8.12:1) |
| 2 | Tea Green | `#c4d6b0` | `--secondary` (selected chips, `.btn-secondary`), `--success` ("In library", the watched tick, intro zone), `--paper` and `--progress-fill` (resume bars): 12.39:1, on it `#1d1716` 11.46:1 |
| 3 | Coffee Bean | `#291f1e` | the surfaces themselves: bg `#130e0e`, surface-1 `#1e1716`, surface-2 `#291f1e` (exact), surface-3 `#362a29` |
| 4 | Brown Red | `#a3333d` | `--warm`: the ambient light's second hue, the Home hero's left wash (with Cerulean), the drawer tint; and `--danger`, lightened at its hue to `#e5636d` (5.78:1; the raw colour is 2.81:1) |

Text stays a warm neutral: `#ede8e3` (15.73:1), text-2 `#c9c0ba` (10.70:1), muted `#9d928d` (6.32:1, 5.29:1 on surface-2;
lifted from `#958a85` so it keeps 4.5:1 on the Coffee Bean surface). Accent on surface-3 3.29:1.

## Tube: Molten Lava, an ember accent, Dark Coffee

| # | Name | Hex | Role |
|---|------|-----|------|
| 1 | Molten Lava | `#6f1a07` | identity; too dark for a UI accent. `--warm`: the deep pool in the ambient light, under art backdrops, the player bar and drawer tint |
| 2 | Ivory Mist | `#f7f3e3` | `--text` (17.03:1); text-2 `#d2cbba` (11.71:1), muted `#9a9081` (6.02:1). `--paper` with Dark Coffee text (14.16:1): the playing track row, the Library title |
| 3 | Platinum | `#ecf0f1` | `--secondary` (selected chips): 16.50:1, on it Dark Coffee 13.72:1 |
| 4 | Dark Coffee | `#2b2118` | neutrals: bg `#14100c`, surfaces `#1c1611` `#261e17` `#322820`; `--on-secondary` |

**Icon tile.** Molten Lava is near-black, so the app icon's tile is tinted to the ember accent `#ef6a2a` (`tile` in
tools/appicons/design.mjs) rather than to the identity: the icon reads as the app's orange-red.

**Accent vs danger.** 0.2.2 lightened Molten Lava to a red `#e8360f` (hue 11), which sat next to `--danger` `#ef6f62`
(hue 5): a selected item and an error looked alike. 0.3.0 moves the accent to the lava's glowing ember, an orange
`#ef6a2a` at hue 20 (6.10:1 on bg, 4.63:1 on surface-3, on-accent `#1a0a03` 6.21:1, focus `#ffa874`), and Tube's
`--danger` to a rose `#f2679b` at hue 337 (6.48:1, on-danger `#22060f` 6.53:1). Orange and pink are far apart in
hue, and errors keep their own icon and text, so colour is never the only signal.

## Line: Sea Green on Onyx

| # | Name | Hex | Role |
|---|------|-----|------|
| 1 | Sea Green | `#4c956c` | identity; UI accent `--accent` `#3ea36a` (6.08:1, 4.55:1 on surface-3), focus `#4fbc7f` |
| 2 | Turf Green | `#2c6e49` | `--secondary` fill (selected chips and segments, `.btn-secondary`): 3.14:1 against bg, Light Yellow on it 5.97:1. A fill only, never text. Also `--warm` (ambient pool, drawer tint), the start of `--progress-fill` (Turf into Sea Green) and the read-chapter edge |
| 3 | Light Yellow | `#fefee3` | `--on-secondary`; `--paper` with Onyx text (17.65:1: unread counts); the EPUB reader's sepia page (Onyx text, Turf links 5.97:1); text tone: `--text` `#f5f4dc` (17.23:1, toned down a little for long sessions), text-2 `#cfcdb6`, muted `#918f7d` (5.87:1) |
| 4 | Onyx | `#171614` | `--surface-1`; bg `#0f0f0d`, surface-2 `#201f1c`, surface-3 `#2b2a26` |

Danger and success keep the `tokens.css` defaults (`#ef6f62` 6.51:1, `#6cc68a`).
