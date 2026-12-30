# Changelog

## 0.6.1 (2026-12-29)

**Sign-in limits** in the PIN gate, for apps that are reachable from outside the home network. Server only
(`server/TransitAuth.cs`); apps re-sync, nothing to configure.

- **One limit for all sign-ins of an app**, checked before any hashing: 10 at once, then one per second
  (`LoginBurst`, `LoginInterval`), else 429 `{ error, retryAfter }` with `Retry-After`. 5 of the 10 (`LoginReserve`)
  are only for names in users.json, so attempts with unknown names cannot use up the real users' share. Session cookies, the
  device key and media tokens do not pass through it. PIN hashes run one at a time (`MaxConcurrentHashes`).
- **Lockout**: checking and counting a wrong PIN is one step, so parallel requests get 5 tries, not a few more.
- **Failure table**: a pair is forgotten 15 minutes after its last wrong PIN (`FailureMemory`), at most 2048 pairs are kept
  (`MaxTrackedFailures`), and an active lockout is never dropped to make room.
- **Body size**: every `/api/auth` endpoint answers 413 above 4 KB (`MaxBodyBytes`), with or without a Content-Length and
  also where the app lifted Kestrel's own limit.
- New: `TransitAuth.LoginAsync`, `TransitLoginStatus.Limited`. The gate's UI is unchanged: it shows the 429 message
  under the dots and keeps the digits, so OK tries again.
- test: server (flood, reserve, recovery, parallel guesses, queue, table bounds, body size on TestServer and Kestrel),
  client (429 on the keypad).

## 0.6.0 (2026-12-20)

**Smart Hub Preview**: tiles on the Samsung TV home bar for every app (public preview: the TV fetches a JSON from the
server about every 10 minutes). Apps re-sync (new `server/<App>.Server/Transit/TransitPreview.cs`); the TV apps need a
one-time `.wgt` reinstall (SHELL_VERSION 3). Wiring: integration.md section 14.

- **Server** (`server/TransitPreview.cs`, set `server`, Native AOT safe): `TransitPreview` / `TransitPreviewSection` /
  `TransitPreviewTile` (Samsung's snake_case JSON via the source-generated `TransitPreviewJson`), `TransitPreviewBuilder`
  (`Section`, `Tile` -> bool: at most 40 tiles, unique `action_data`, absolute http(s) images; `Build(now, lifetime?)`
  with `expires` clamped to 1 min..7 days; `Action(a, id?, ...)` -> `{"a":"play","id":"..."}`), `TransitPreviewRatio`
  (`16by9` `4by3` `1by1` `2by3`, `MinSize` / `MaxSize`, 360 KB), `TransitPreview.Url(ctx, path)` (absolute, carries
  `?k=`), `TransitPreview.Empty(now)` and `MapTransitPreview(path = "/tv/preview.json", build)` (application/json,
  no-store).
- **Auth** (`TransitAuth.cs`): `TransitAuthOptions.PreviewPaths` (default `/tv/preview.json`, `/tv/preview`) are gated
  although `/tv` is open, and accept the device key as `?k=` (`TransitAuth.PreviewKeyQuery`, GET/HEAD, constant-time),
  because the TV's preview fetcher sends no headers. `k` counts nowhere else. New: `DeviceKeyMatches`, `IsPreviewPath`,
  `PreviewKeyAllowed`, `IsGated`. `MapTransitPreview` adds a custom path to `PreviewPaths`.
- **Build** (`assemble-shell.mjs`, `wgt.mjs`): `TRANSIT_PREVIEW_URL` adds the `use.preview` metadata
  (`endpoint_URL=<url>?k=<device key>`) and an `index.html` app-control with `reload="disable"` and the `eden_resume`
  operation to `config.xml`; unset leaves it unchanged. `wgt.mjs` re-writes it at package time when set there.
  `previewEndpoint`, `previewConfig`, `withPreview`, `deviceKeyOf`; `assembleShell()` returns `preview`.
- **TV shell**: `SHELL_VERSION` 3. boot.js reads the tile's `PAYLOAD` (`{"values": action_data}`) at start and on the
  window `appcontrol` event: `__transitShell.deepLink()` (pending, consumed) and `onDeepLink(cb)` (returns
  unsubscribe). shell.ts: `onDeepLink(cb)`, `takeDeepLink()` (no-ops on the web and on shells before 3),
  `parseDeepLink(data)`.
- Real-TV check pending: Samsung documents the feature for 2016-2021 TVs; sideloaded installs are unverified.
- test: boot (PAYLOAD parsing, pending / listeners / resume), shell helpers, config.xml injection and wgt, server
  (builder limits, JSON names, `?k=` only on preview paths and GET, gate off / no users / no device key).

## 0.5.2 (2026-12-09)

**PIN keypad fix** and a shared **pull-to-refresh**. Apps re-sync (two new files in `src/`).

- **PIN keypad always 3 x 4** (`auth.css`): `.pin-pad` was a wrapping flex row with a fixed width and fixed 8rem keys,
  so on phones and tablets where the padded gate came out a little narrower the third key wrapped and the pad showed
  two columns. It is now `display: grid` with `repeat(3, minmax(0, 1fr))`, `grid-gap` (Chromium 63 has grid), at
  most 27.2rem wide (26.4rem under 600px) and `max-width: 100%`: keys fill their cell and narrow with the screen,
  never wrap. Rows are 6.4rem (5.2rem under 600px tall). The TV focus ring and scale fall in the gate's `--pad`
  gutter. Checked at 320, 360, 390, 412, 768, 800, 1024 and 1280px wide, 844x390 and 1920x1080 TV. test: the pad's
  grid structure and no fixed key width or margin in any query.
- **Pull-to-refresh** (`src/pull-refresh.ts`, `src/use-pull-refresh.ts`, `.pull-refresh` in base.css):
  `usePullRefresh(ref, onRefresh, { threshold?, enabled? })` for Preact and `attachPullRefresh(el, onRefresh, opts)`
  without. Touch only (never a mouse, never `html.tv`); starts only at scrollTop 0 on a mostly vertical downward drag
  (taps and `[data-hscroll]` swipes untouched); rubber band to 128px, refresh past 64px, the `refresh` glyph on a
  round chip that turns with the pull and spins until the promise settles (>= 450ms); transform / opacity only,
  reduced motion respected; passive listeners except touchmove, which cancels only during a pull;
  `overscroll-behavior-y: contain` on the scroller while attached. Wiring: integration.md section 13.
  test: `pull-refresh.test.mjs` (rubber band, direction, state machine, attach with fakes, CSS).

## 0.5.1 (2026-11-29)

**Route palette**: two colours added, Light Blue `#93b7be` and Mint Cream `#f1fffa` (`--palette-5`, `--palette-6`).
Plum nav and Orchid accent unchanged. Apps re-sync (route only).

- `--secondary` is Light Blue (selected chips, `.btn-secondary`): 7.66:1 on bg, Raisin on it 8.03:1.
- `--paper` is Mint Cream (title pills, count badges): 16.03:1 on bg, Raisin on it 16.81:1. The nav text, current
  item, focus and badge are Mint Cream too (10.54:1 on Plum, up from 9.33).
- Lavender Blush is now the exact text tone (`--text` `#f6ebf2`, 14.20:1, was `#f1e9ee` 13.84:1); the nav label and
  muted icons keep their Lavender Blush mixes.
- test: the palette-roles test counts `--palette-n` per app (Route 6, others 4). App icon unchanged.

## 0.5.0 (2026-11-29)

A fourth app, **Route**, and a shared **PIN gate** for every app server. Apps re-sync (now also
`server/<App>.Server/Transit/TransitAuth.cs`); the TV apps need a one-time `.wgt` reinstall for the device key.

- **Route theme** (`src/accents/route.css`): Plum `#5e2a55` nav (exact; 1.52:1 against bg), Orchid `#c98bc0` accent
  (6.23:1 on bg, 3.99:1 on surface-3), Lavender Blush `#f6ebf2` paper / secondary / nav text, Raisin `#1f191d` on-paper;
  bg `#241d22`, surfaces `#2f272d` `#3a3138` `#463c44` (the 0.4.1 lightness steps). Default danger / success. Route is
  in every palette test (roles, contrast, nav, palette jobs; accent vs danger hue >= 30 like Tube).
- **Route app icon**: two stops joined by an S path on a solid Plum tile with the 0.4.4 shade (`appicons/route/**`,
  all outputs), and the `brand-route` nav glyph (generated by `tools/appicons/nav-glyphs.mjs`). New icons `lock`,
  `backspace`.
- **transit.config.json**: app `route` (`../route`, `use: ["tvshell", "server"]`, assets like Line with
  `Route.Windows` / `route.ico`); every TV app uses the new `server` set.
- **sync.mjs**: a target may name the app, `{app}` (key) and `{App}` (PascalCase, or the app's `name`); `.cs` files
  get the `//` header and are hashed as text (CRLF is not drift) in `sync.mjs` and `verify.mjs`. The `server` set
  copies `server/TransitAuth.cs` to `/server/{App}.Server/Transit/TransitAuth.cs`.
- **PIN gate, server** (`server/TransitAuth.cs`, one Native AOT safe file + `server/tests` xunit project):
  `AddTransitAuth()`, `UseTransitAuth()`, `MapTransitAuth()`, `WithTransitHeaders()` for CORS, `RunCli()`
  (`--transit-set-pin`, `--transit-delete-user`, `--transit-list-users`). Users in `TRANSIT_USERS`
  (PBKDF2-SHA256 210k), HMAC session cookie (`TRANSIT_SECRET`; unset = gate off), device key header
  (`TRANSIT_DEVICE_KEY`), lockout after 5 wrong PINs, 12 h media tokens (`GET /api/auth/token`, `?tt=`).
- **PIN gate, client** (`src/auth/`): `AuthGate` / `useAuthGate`, `PinGate` (touch, keyboard, d-pad), `createAuthUi`
  (`AccountPanel`, `UsersPanel`), `auth.ts` (`createAuthClient`, `notifyUnauthorized`, media tokens), `auth.css`.
- **TV shell**: `SHELL_VERSION` 2. `assembleShell` / `wgt.mjs` write `transit-device.js` (the device key from
  `TRANSIT_DEVICE_KEY`) into the packaged app only, loaded before boot.js; `deviceKey()` in shell.ts. The remote log
  redacts `tt=` and `X-Transit-Device`.

## 0.4.4 (2026-11-29)

- **App icons: solid tiles.** The dark base + soft glow is replaced by one solid colour, the app's nav colour
  (Terminal Cerulean `#477998`, Tube `#691e0d`, Line Turf Green `#2c6e49`), with a simple vertical shade (18% darker
  at the bottom), like the glyph's. Icon and rail now match in every app. `appicons/**` regenerated; `glowPaint`,
  `CLAUDE_GLOW`, `GLOW_V` and the `tile` field are gone (`nav` replaces it).
- **Tube** nav and accent 12% less saturated: nav / `--warm` `#691e0d` (was Molten Lava `#6f1a07`), accent
  `#d66a52` (was `#df6449`), focus `#e99781`. The contrast test's saturated-nav allowance is now 1.35:1 when the nav
  is >= 0.4 more saturated than bg (Tube is 1.40:1).
- The Library title's paper pill is gone from the docs (Tube drops `.page-title-paper`).

## 0.4.3 (2026-11-29)

- **Terminal swaps its two colours**: the nav is Cerulean `#477998` exactly, the app icon's colour (Tube and
  Line already match theirs); the accent is Brown Red `#a3333d` exactly as a fill, with light text on it.
  `--danger` moves to an orange `#f29a3e` so errors stay distinct from the accent.
- **New tokens** (defaults keep Tube and Line unchanged): `--accent-text` (default `var(--accent)`): the accent as
  text, icons and thin lines (`.chip-accent`, the current list title, the spinner); Terminal sets `#d26e77`
  because Brown Red text is too dark on the page. `--accent-focus` / `--on-accent-focus` (default `var(--focus)` /
  `var(--on-accent)`): a primary button's hover and focus fill; Terminal sets `#be3c47` with white.
- Contrast test: the accent as a fill needs 2:1 against bg (its own text 4.5:1); `--accent-text` takes the old
  4.5:1 and surface-3 checks; primary hover/focus text 4.5:1.

## 0.4.2 (2026-11-29)

- **Tube** gets the 0.4.1 background treatment: `--bg` is the old unselected chip colour `#261e17` (was `#14100c`),
  surfaces `#31271e`, `#3c3026`, `#483a2e`; muted `#a39a8c` (4.60:1 on surface-2). The Molten Lava nav is 1.43:1
  from the new bg by luminance; the contrast test now accepts 1.4:1 when the nav is far more saturated than the
  page (hue carries the difference). Accent `#df6449` unchanged (4.73:1, 3.15:1 on surface-3).

## 0.4.1 (2026-11-29)

Lighter backgrounds for Terminal and Line: the page is now the colour the unselected chips were.

- **Terminal**: `--bg` is Coffee Bean exactly, `#291f1e` (was `#130e0e`); surfaces step up from it: `#342827`,
  `#3f3130`, `#4c3c3a`. Accent lifted at its hue to `#5093bd` (4.77:1 on bg, 3.10:1 on surface-3) and muted to
  `#a69c97` (4.62:1 on surface-2).
- **Line**: `--bg` `#201f1c` (was `#0f0f0d`); surfaces `#2b2a26`, `#363531`, `#42403b`. Muted `#a09f8f` (4.59:1 on
  surface-2); the secondary fill (selected chips) is Turf Green lightened at its hue to `#307850` (3.08:1 on bg,
  Light Yellow on it 5.22:1). The nav stays Turf Green exact.
- Apps also update their own hard-coded start-up colours (theme-color, manifest, Windows host).
- **Title pill** (`.title-paper`: "Continue watching", "Quick picks", "Continue reading"): its own `--fs-md` text
  instead of the row title's size, which overflowed the pill in Terminal and Line. Terminal `--paper` is Tea Green
  exact `#c4d6b0` (was the tint `#e2ecd7`, which read as a second green next to the selected chips).
- **Nav footer**: the status dot sits above the clock (was beside it), and "Server online" is centred on the pair
  (`.nav-status` 4.8rem tall), so the text no longer crowds the time.

## 0.4.0 (2026-11-28)

"Quiet": the acrylic glass look is gone. Solid surfaces with a 1px hairline, each app's palette and tints only,
the accent kept for the primary action, the current selection, focus and progress. Layout, nav structure, Fira Code
and behaviour are unchanged. Rules in the new `DESIGN.md`. Apps re-sync and drop the `glass.web.css` import.

- **Deleted `src/glass.web.css`** (the web-only backdrop blur). Re-syncing removes the vendored copy (stale files
  in `transit.json` are deleted); apps remove `if (!__TIZEN__) void import('./ui/transit/src/glass.web.css')` from
  `client/src/main.tsx`. No file in `src/` uses `backdrop-filter` or `blur(` (tested).
- **Tokens**: the glass set becomes solid legacy aliases: `--glass-fill` = `--surface-2`, `--glass-fill-strong` =
  `--surface-3`, `--glass-fill-bar` = `--surface-1`, `--glass-edge` = `--line`, `--glass-shadow` = `--shadow-2`,
  `--glass-sheen: none`, `--glass-highlight` / `--glass-glow: transparent`. `--glass-blur` and `--glass-saturate`
  are removed. `--glass` / `--glass-strong` stay as low-alpha hover tints. `--bg-ambient` and `--nav-tint` are
  `none` in every theme (kept so references stay valid). New `--nav-current`: the current nav item's colour.
- **Tube accent** back on the palette: Molten Lava's hue 11 lightened, `#df6449` (was the ember `#ef6a2a`),
  `--focus` `#f0937a`; 5.46:1 on bg, on-accent 5.56:1, 34 degrees from the rose `--danger`. The Tube app icon
  tile follows it (`tile` `#df6449` in tools/appicons/design.mjs; `appicons/tube/**` regenerated).
- **Nav on colour, palette roles.** The rail, drawer and phone bar are a solid block of a palette colour, exact:
  Terminal Brown Red `#a3333d`, Tube Molten Lava `#6f1a07`, Line Turf Green `#2c6e49`; light icons and labels on it.
  Every palette colour now has one visible job (table in `DESIGN.md`). New tokens: `--nav-text` (+ `-rgb`),
  `--nav-label`, `--nav-muted`, `--nav-focus`, `--nav-badge` / `--on-nav-badge`, `--nav-online`; `--nav-current` is
  the light colour (Terminal `#ede8e3`, Tube `#f7f3e3`, Line `#fefee3`), not the accent; `--nav-edge` is transparent
  in the three apps. Defaults keep a dark neutral nav (Dial). Tube `--progress-fill` is Platinum (`--secondary`);
  Line's is the Sea Green accent (no Turf gradient).
- **base.css**: `.glass` (surface-2, hairline, `--shadow-2`), `.glass-bar` (surface-1, top hairline; `-top`: bottom),
  `.glass-pill` (surface-3, hairline); `.glass-glow` is a no-op, `.bg-ambient` is flat `--bg`. `.btn` is flat
  surface-2 with a hairline (hover surface-3); `.btn-primary` solid accent, no gradient or glow; `.btn-danger` a
  danger tint with a danger hairline. Chips surface-2, badges surface-3. Cards lose the edge and sheen layers
  (`.card-box:before/:after`); focus is the ring plus the scale. `.sheet`, `.dialog`, `.toast-body`: surface-1,
  hairline, `--shadow-2`; `.sheet-backdrop` flat `rgba(--bg, 0.7)`; `.dialog-danger` a danger edge and top border
  instead of the radial glow; `.toast-success` a success hairline. `.title-paper` has no shadow. Title, badge and
  brand weights 700 -> 600. Mouse-mode focus of buttons and chips matches their new hover.
- **nav.css**: the current item is the gliding edge bar only (`.nav-pill:before`, no glow) plus `--nav-current` on
  its icon and label (weight 600; other labels 500 in `--nav-label`); `.nav-pill-tile` / `.nav-pill-row` are hidden
  (Nav.tsx still renders them). Icons `--nav-muted`; hover / focus fills from `--nav-text-rgb`; the focus ring inside
  the nav is `--nv-ring` (`--nav-surface` gap, `--nav-focus` ring; flat in keys mode like `--ring`); count badges
  `--nav-badge`; the letter mark a paper tile; the offline dot a hollow ring. Phone bar: the same coloured surface, a
  short `--nav-current` bar on the current slot's top edge, no hairline or heavy shadow. Status dots without glow, softer open-drawer shadow, flat
  scrim, solid `.win-controls`.
- **Sizes** (one scale for the three apps, `DESIGN.md` "Sizes"). New tokens: `--s0` (0.2rem half-step),
  `--icon-sm` / `--icon-md`, `--hit-min` (4rem, >= 44px on phones), `--ctl-h` 3.6rem / `--ctl-h-sm` 2.8rem /
  `--ctl-h-lg` 4rem (below 900px, not the TV, `--ctl-h` and `--ctl-h-sm` rise to `--hit-min`), `--pill-h`,
  `--title-lh` 2.4rem and `--page-top` 2.6rem (the title row centres on the rail brand line), `--nav-tile`,
  `--nav-gap`, `--tab-h`; `--tabbar-h` 6.6 -> 6.4rem, `--pad` 2.5 / 1.5 -> 2.4 / 1.6rem on narrow screens.
  base.css: `.btn` 3.4 -> `--ctl-h`, `.btn-icon` square, `.btn-sm` / `.chip` 2.8 / 2.6 -> `--ctl-h-sm` with 1.2rem
  padding, `.field` 3.8 -> 4rem, `.list-item` min `--hit-min` with 0.8rem padding, `.title-paper` a fixed
  `--pill-h` pill; button and chip text is caps-centred (0.124em top padding; was ~1px high).
- **Nav geometry**: the brand is a rail row (a `--nav-tile` with the glyph in the `--icon-md` box), rows 0.8rem apart
  (was 0.6), nav top padding 2 -> 1.2rem so the brand centre stays at 3.8rem; icon boxes and the current bar from
  `--nv-icon` / `--nv-pad`; nav badges 1.6rem (was 1.7) at the icon's corner, the badge dot 0.8rem; status dot 0.8rem.
  Phone bar: icons 2.2 -> 2.4rem (same as the rail), slots `--tab-h` with a 0.4rem inset and a concentric 2rem
  radius, the bar 0.8rem from the bottom and sides, the current bar 0.4rem tall on the bar's top edge.
- **Brand glyph only**: `Nav` takes `brand.glyph` (an icon name) and draws it in `--nav-text` like the nav icons; new
  icons `brand-terminal` (play + cursor), `brand-tube` (the pipe), `brand-line` (the wave), generated by
  `tools/appicons/nav-glyphs.mjs` from the app-icon geometry. `brand.markSvg` (the dark app-icon tile) still works
  without a glyph but is legacy; the letter fallback is a plain letter. App icons are unchanged.
- Apps: page titles one size (`--fs-xl`, 600, `--title-lh`) on the brand line; section titles `--fs-lg` 600
  everywhere; Line's shelves bleed to the page edge like Tube's and Terminal's rows.
- Tests: `test/sizes.test.mjs` (tokens on the grid, the title row on the brand line, touch floor, nav and controls
  sized from tokens, the brand glyphs equal their generator, Nav draws the glyph).
- Tests: the glass.web lint test is replaced by "no `backdrop-filter` / `blur(` and lint-clean for every src css";
  the legacy aliases and `none` washes are pinned; the nav is the exact palette colour, nav text / label / current
  >= 4.5:1, muted / focus / badge / online >= 3:1, on-nav-badge >= 4.5:1; every palette colour is used as a role.
- Demos: specimen's glass section is now a surfaces section on a flat stage; both demos drop glass.web.css.
- Docs: `DESIGN.md` (new), docs/integration.md section 10 rewritten, docs/palettes.md updated.

## 0.3.3 (2026-11-28)

Frameless Windows app chrome, mouse hover vs keyboard focus, a solid nav, and the palettes put to
work. Apps re-sync; the Windows app mounts `WindowControls` (docs/integration.md section 11).

- **WindowControls** (new `src/WindowControls.tsx`, pure part `src/window-chrome.ts`, tested in
  test/window-chrome.test.mjs): the caption of the frameless Windows app. Minimize, maximize /
  restore and close in a glass pill at the top right (`--z-caption`), close turns `--danger` on
  hover; the drag region is the top `--chrome-h` strip right of the rail plus the rail's app-mark
  area, minus every visible interactive element (`INTERACTIVE`) and the pill, reported to the host
  in physical px (`{type:'chrome', drag, min, max, close}`) whenever it changes (resize, scroll,
  DOM / class changes, transitions, DPI). Host messages: `window-state:normal|max|fullscreen`,
  `window-active:1|0`, `window-hover:*`, `window-press:*`; page messages `window:min|max|close|hello`.
  Renders only with a WebView2 bridge (`webview` prop; detection stays in the apps), hidden in
  fullscreen (`hidden` prop or the host's state). Sets `html.win-app` / `html.win-inactive`;
  `--chrome-w` lets a top-right toolbar clear the pill. New icons `window-minimize`,
  `window-maximize`, `window-restore`. Not focusable: the d-pad / TV focus model is unchanged.
- **Mouse hover vs keyboard focus**: in mouse mode (`html.keys-mode` without `html.keys`, not the
  TV) a focused button, chip or list row shows its hover look (no accent fill, ring or scale);
  the full focus look is for the keyboard and the remote. `installKeysMode` also ends keys mode
  when the mouse really moves (`MOVE_PX`, `isRealMove`), so Terminal's focus-follows-hover reads
  as hover again after keyboard use.
- **Solid nav**: the rail, the TV drawer and the phone bar are a solid `--nav-surface` (Terminal
  Coffee Bean #291f1e, Tube Dark Coffee #2b2118, Line Onyx #171614) with a 1px `--nav-edge`; no
  glass, no tint (glass.web.css no longer blurs `.nav-panel`). The pill and the alignment stay.
  `variant` is kept but every variant is the same panel.
- **Palette roles in use**: `.section-title` is `--paper`; new `.title-paper` (the lead row's
  title on a paper pill); `.list-item.is-current` gets a secondary tint and bar; nav count badges
  are `--secondary`. Terminal's `--paper` is now a light Tea Green tint (#e2ecd7). The apps use
  `.btn-secondary` for secondary actions and secondary count badges (see their changes).
- **Nav footer**: dot, clock and status text on one row and one centre line (dot + clock in the
  icon column, text in the label column, caps-corrected); the TV keeps the web clock size so the
  pair fits. Every app's status text is "Server online" / "Server offline".
- **Icons**: `settings` is redrawn with 8 teeth symmetric around (12, 12) (the old outline sat
  0.8 right of its hub); `check-circle`'s tick is centred in its circle.
- Tests: theme-contrast checks `--nav-surface` (text, muted, secondary badges on it, distinct
  from `--bg`) and paper as text; keys-mode tests the mouse-move rule.
- **Colour**: the tile is tinted to Tube's UI accent, the ember `#ef6a2a` (`APPS.tube.tile`), instead of the near-black
  Molten Lava identity, so the icon reads as the app's orange-red. Terminal and Line are unchanged.
- **Glyph**: a plain round pipe entering from the top-right at 40 degrees (radius 74, diameter about 31% of the tile), overflowing the tile (clipped to the tile
  squircle on every output, SVGs via clipPath; the maskable and Tizen icons bleed to the frame) and ending lower-left in
  an open elliptical mouth with a thin rim and a dark hollow, with two lengthwise shade strips so it reads round. It
  replaces the equalizer bars. Regenerated `appicons/tube/**`.
- **Small sizes** (Terminal, Tube, Line): the pixel-grid small glyphs are gone. Tray 16/20/24/32 and every .ico entry are
  the same vector icon as favicon.svg / icon-512, supersampled down, so the glyph keeps its size and position at every
  size (the old small Terminal / Line glyphs were about 20% wider and 50% taller than the favicon's). New
  `tools/appicon-ratios.mjs` measures glyph-to-tile ratios of every raster; test/appicons.test.mjs fails when a size
  differs from icon-512 by more than 0.03 (1 px below 33 px). Terminal and Line .ico / tray files change; their apps
  re-sync.

## 0.3.2 (2026-11-27)

Nav order and a lighter footer. Apps re-sync, reorder their items and pass `barOrder` (docs/integration.md section 1).

- **Order** (Terminal, Tube, Line): the rail and drawer run app mark, Search, the app's tabs, then Settings pinned last,
  directly above the clock + status. New `barOrder` prop (phone bar only: flex `order` through `--nv-bar-order`; the
  rail, the TV and the DOM / focus order are unchanged) and `centerOrder(ids, center)` (new `src/nav-order.ts`,
  re-exported by Nav.tsx, tested in test/nav-order.test.mjs), which puts Search in the bar's middle slot (5 slots: two
  tabs, Search, two tabs ending with Settings).
- **Removed** the 0.3.1 `media` (now-playing mini: art, progress ring, play/pause) and `avatar` footer kinds, their CSS
  (`.nav-media*`, `.nav-ring*`, `.nav-user`, `.nav-avatar*`, `.nav-label-sub`, `.nav-label-bar`) and `initialsOf`. No
  app used them any more: Tube and Terminal have their own player bars, and the profile / account lives in each app's
  Settings. The footer is Settings plus the clock and status.
- Demo: nav.html shows the new order on the rail and the phone bar.

## 0.3.1 (2026-11-27)

The navigation redesign ("C on B's rail, tinted glass") and the whole palette at work. Apps re-sync and pass the new
footer props in `Main` (docs/integration.md section 1); nothing else is required.

- **Rail**: a full-height glass edge rail, `--rail-w` 7.2rem (was 8rem), icons only. The current item is marked by one
  gliding accent pill (`.nav-pill`, moved with `transform` from the current button's offset in a layout effect,
  recomputed on render, resize and font load) plus an accent edge bar. Tinted glass: the panel is `--nav-tint` (each
  app's palette gradient) over the glass fill; the pill glows in the accent.
- **Drawer**: focus inside the rail opens it: a `--drawer-w` (26rem) panel slides over the content (transform only, no
  reflow of the page), with the app name, every label and the footer details, and a scrim dims the content (opacity).
  On the TV (`html.tv`) by `:focus-within` / `.is-open` (new focus-shell `trackGroupFocus`, so the d-pad drives it),
  opaque (no blur). On the web, keyboard focus (`html.keys`) or the mouse resting on the rail (160 ms, `.is-peek`,
  mouse pointers only) opens it as a peek; leaving closes it. The open drawer lifts to `--z-sheet` (over player bars)
  and drops back once it has slid shut.
- **Alignment**: icons sit absolutely in a 5.2rem tile 1rem from the edge, so the icon column is the rail's centre
  line at rest and in the drawer; labels are one column 6.4rem from the edge, flex-centred on the tile and corrected by
  Fira Code's cap offset (0.062em); the brand mark, media disc, avatar and clock share the icon column, the brand name
  and status text the label column. Measured on the real apps: < 0.75 css px drift.
- **Footer kinds** (all optional, backward compatible): `media` (now-playing mini: art, progress ring via
  `bindProgress` with no re-render per tick, play/pause chip; Enter toggles), `avatar` (initials or picture, colour;
  Enter calls `onSelect`), `status` (`online` true/false/null + text) and `clock` (HH:MM, updates each minute).
  Exported helpers `initialsOf`, `clockText`. `variant` now picks the panel: `glass`/`cinematic` (tinted glass),
  `default` (the same panel on an opaque surface).
- **Phone bar** (<900px): a floating glass bar (`--tabbar-h` 6.6rem, 0.8rem in from the sides, above the safe area)
  with labels; the current tab sits in a raised glass lens (the same pill, sized to the slot). Every slot has the same
  2.2rem icon box and one 1.2rem label line, so labels share a baseline.
- **Palette roles**: new tokens `--paper` / `--on-paper` (+ `-rgb`), `--warm` (+ `-rgb`), `--progress-fill`,
  `--nav-tint`, set by every theme; `--bg-ambient` is now a two/three-colour palette wash per app. Terminal: surfaces
  are Coffee Bean itself (surface-2 `#291f1e`), Tea Green is paper and the progress fill, Brown Red the warm tone.
  Tube: Ivory Mist paper, Molten Lava warm. Line: Light Yellow paper, Turf Green warm, progress Turf into Sea Green.
  base.css: `.progress-fill` uses `--progress-fill`; new `.badge-paper`. docs/palettes.md maps every colour to its role.
- **glass.web.css**: the blur moves to `.nav-glass .nav-panel` (rail, drawer and phone bar); still web builds only.
- Tests: theme-contrast checks paper / on-paper, paper and progress fills on bg, text over warm; focus-shell tests
  `trackGroupFocus`. Demo: nav.html renders the 0.3.1 markup (`?open=1`, hover peek, gliding pill).

## 0.3.0 (2026-11-27)

Each app's whole palette in its theme, acrylic glass, and a finishing pass. Apps re-sync and opt into the blur in
`main.tsx` (docs/integration.md section 10).

- **Per-app themes**: `src/accents/<app>.css` now sets the neutrals, text tone and secondary / semantic roles from the
  app's palette (docs/palettes.md, with contrast). Terminal: Coffee Bean neutrals, Tea Green secondary + success,
  Brown Red danger (`#e5636d`). Tube: Dark Coffee neutrals, Ivory Mist text, Platinum secondary, and the accent moves
  from red `#e8360f` to an ember orange `#ef6a2a` while its danger becomes a rose `#f2679b`, so accent and danger no
  longer look alike. Line: Onyx neutrals, Light Yellow text, Turf Green secondary.
- **New tokens**: `--surface-1-rgb..3-rgb`, `--accent-identity(-rgb)` defaults, `--secondary`, `--secondary-rgb`,
  `--on-secondary`, `--on-success`, `--r-xl`, `--bg-ambient`, the glass set (`--glass-fill`, `-fill-strong`,
  `-fill-bar`, `--glass-edge`, `--glass-highlight`, `--glass-sheen`, `--glass-glow`, `--glass-shadow`, `--glass-blur`,
  `--glass-saturate`); `--shadow-1..3` are two-layer shadows.
- **Acrylic glass**: base.css `.glass`, `.glass-bar` (+ `.glass-bar-top`), `.glass-pill`, `.glass-glow`,
  `.bg-ambient`; `.sheet`, `.dialog` and `.toast-body` are glass (translucent tinted fill, sheen, 1px light edge, soft
  shadow; no blur, so Chromium 63 / TV draw it as is). nav.css `.nav-glass` (`<Nav variant="glass">`) and a glass
  phone bar for every variant. New `src/glass.web.css`: backdrop blur + saturate and thinner fills inside `@supports`,
  for web builds only (`if (!__TIZEN__) import(...)`), off under `html.tv` and `html.glass-off`, solid fills for
  `prefers-reduced-transparency`.
- **Polish**: sheets and dialogs on `--r-xl`; dialogs pop in (opacity + scale); buttons get a top highlight, the
  primary a sheen and an accent-tinted shadow; `.btn-secondary`, `.badge-secondary`; selected chips use the secondary
  colour (was the text colour); cards get a 1px light edge and a glass sheen on focus / hover (opacity only); the
  current rail item gets a tinted pill; danger dialogs and buttons get a tinted edge.
- **lint-css**: `backdrop-filter` is allowed in `*.web.css` files only (`isWebOnly`, `lintCss(text, { webOnly })`).
- Demo: specimen has a glass section over a colourful stage (`?tv=1` shows the no-blur base) and the new swatches;
  nav.html shows Tube and Line with the glass rail.

## 0.2.2 (2026-11-23)

Icon glyph size, Line's glyph, and the apps' own palettes.

- **Palettes**: each app has a Coolors palette (`docs/palettes.md`); colour 1 is the identity colour: Terminal
  Cerulean `#477998`, Tube Molten Lava `#6f1a07`, Line Sea Green `#4c956c` (were amber, coral, blue). The four colours
  are stored as `--palette-1..4` in `src/accents/<app>.css` (not used yet).
- **Accents**: `--accent-identity` (+ `-rgb`) is the exact identity colour; `--accent` is the same hue lightened for the
  dark UI (>= 4.5:1 on `--bg`, >= 3:1 on `--surface-3`), with `--accent-rgb`, `--on-accent` (dark, tinted) and
  `--focus` rederived. `tokens.css` defaults follow Terminal's.
- **Icon tile**: the glow is now the identity colour itself (its saturation and value x 0.9) instead of Glance's dim
  brown moved to the hue, so each tile reads as its colour; base and glyph shade keep Glance's tint at the identity
  hue. `APPS[app].accent` in design.mjs is now `identity`.

- **Line's glyph is a squiggle**: one smooth sine-like stroke (2 periods, round caps, the same 44-unit stroke as the
  other glyphs) instead of text lines + bookmark. Small sizes (tray 16-32, .ico 16-32) draw it as a 2-px round-capped
  wave on the pixel grid.
- **Glyph size matches Glance's**: all three glyphs are fitted to one optical box (272 x 244 of the 512 grid, 0.58 x 0.52
  of the tile; Glance's sun + cloud measures 0.63 x 0.56 of its tile, and ours have heavier strokes), centred by
  bounds, so margins are equal across Terminal, Tube and Line. Maskable, Apple, Tizen and the store logo get matching
  proportions (maskable stays inside the safe circle).

## 0.2.1 (2026-11-23)

App icons in Taskbar Glance's style (the Claude Taskbar / Glance tile) instead of the accent glyph on a neutral tile.
Terminal, Tube and Line get new icon assets and `mark.svg`; nothing else changes for them (plus the version in
headers and `transit.json`). Dial does not use the icon generator and gets only the version bump.

- **Tile**: the claude.exe tile Glance uses (squircle n=4.5, ~92% of the frame; was n=5, 94%), a very dark base and a
  soft glow rising from the bottom, both Claude's tile colours moved to the app's accent hue (Glance's `tint()`: same
  saturation and value). The glow is an elliptical radial gradient fitted to Glance's icon.png. No rim highlight.
- **Glyph**: all white (the former accent + light parts are one colour), with Glance's depth: ~15% darker from top to
  bottom plus an inner shadow over the bottom half, the shade being white pulled toward the app's hue. The SVGs
  (favicon, mark) approximate the inner shadow with a vertical gradient.
- **Small sizes** (tray 16-32, .ico 16-32): the same tinted tile + white pixel-grid glyph (was: accent tile + dark
  glyph for the tray, accent glyph on a dark tile for the .ico). The tray tile fills the frame.
- **mark.svg** (in-app brand mark) is now the icon tile itself, cropped to the tile, with its own colours (was the
  glyph in `currentColor`); gradient ids are prefixed per app so several marks can share a page.
- generator: `scene.mjs` gains elliptical radial gradients (`sy`), a `depth` paint and an inside-distance helper;
  `toSvg` takes `idPrefix` and shares identical gradients. demo/nav.html carries the new marks.

## 0.2.0 (2026-11-22)

Shared TV shell: Terminal's self-updating Tizen loader, update UI and remote log, made generic.
Opt-in per app (`"use": ["tvshell"]`); Terminal adopts it, Station and Line get no new files
until they opt in (only the version in headers and `transit.json` changes when they re-sync).
See docs/integration.md section 9.

- **Station renamed Tube**: registry entry `tube` (accent `src/accents/tube.css`, icons `appicons/tube/`, `tube.ico`,
  `windows/Tube.Windows/`, `AppName` `'tube'`, generator name "Tube"; the mark and accent are unchanged), and Tube opts
  into `tvshell`. The default repo is the sibling `../tube`; until the GitHub folder is renamed (it is still
  `../station`) sync with `--repo <path>`.
- **src/shell/** (new, excluded from the default `shared` set): `shell.ts` (app config via
  `defineTransitApp` / `window.__transitApp`, loader lookup with the legacy `__<id>Shell`
  fallback, manifest + update decision + install), `update.tsx` (`createUpdateUi(deps)`:
  UpdateHost, TvAppPanel, checkForUpdates), `remote-log.ts` (token header and storage prefix from
  the app config; redacts any `X-<Name>-Token`).
- **tizen/** (new): `boot.js` (ES5 loader; names from `window.__transitApp`; exposes
  `__transitShell` and `__<id>Shell`; SHELL_VERSION 1), `assemble-shell.mjs` (version stamp,
  index.html injection, `/tv/` bundle + manifest, boot.js ES5 guard), `wgt.mjs` (name from
  `client/src/app-config.json`).
- **sync**: named `sets` an app opts into with `use`; a shared `to` starting with `/` targets a
  repo-relative path outside `dest` (checked by `--check` and verify.mjs like the rest).
- tests: shell, remote log, boot loader (fake window: globals, IndexedDB name, state key),
  assemble-shell, sync sets.

## 0.1.3 (2026-11-21)

Dial target. Terminal, Station and Line get the same files as in 0.1.2 (only the version in the
generated headers and `transit.json` changes when they re-sync).

- **sync**: an app entry may override the top-level `dest` and `shared`. Apps without the keys
  are synced exactly as before. Used by `dial`: `src/web/transit/` in the Dial repo with
  `src/{fonts,tokens,light,base,accent}.css` and `fonts/*.woff2` + `OFL.txt` (no .woff, no
  verify.mjs, no TSX/TS, no nav.css).
- **themes/light.css** (new, opt-in): light neutrals, following `prefers-color-scheme` unless
  `<html data-theme="dark|light">` pins one; sets `color-scheme`. Excluded from the TV apps'
  `shared` (`themes/**`).
- **accents/dial.css** (new): violet `#a68bff` dark / `#6d4fe0` light, same selectors as the
  light theme. Dial replaces it at runtime with the Windows accent.
- specimen: `dial` accent chip and a `light` toggle (`?theme=light`).
- tests: per-app dest/shared, the real config's file sets for the TV apps and Dial, light
  blocks kept identical.

## 0.1.2 (2026-11-21)

- **sync**: the brand mark is also vendored to `client/src/ui/transit/mark.svg`, so apps import it with
  `import markSvg from './transit/mark.svg?raw'` instead of reaching into `public/` (Vite warned in dev).

## 0.1.1 (2026-11-21)

Fixes reported by the Terminal, Station and Line integrations (phase 1). Re-sync with
`node sync.mjs <app>`; see docs/integration.md for what each app can delete.

- **focus-shell**: new rule (d) `keepInGroup`. Inside a `[data-f-group]`, moves along the group's
  axis (Up/Down in the rail, Left/Right in the bar) stay in the group unless the target lies
  wholly beyond it, and return null at its edge. Down from the last-but-one rail item now reaches
  the footer item instead of a nearer content card. `shellMove` applies it.
- **nav.css**: optional `--player-h` (read as `var(--player-h, 0px)`): `.app-stage` / `.app-main`
  bottom offset is `--nav-offset-bottom + --player-h`; `.toast` clears it too.
  `html.sheet-open .app-stage { z-index: var(--z-sheet) }` for sheets rendered inside the
  fixed stage (which otherwise paint under the nav).
- **base.css**: `.list-menu` (list without row dividers, for menus / action sheets); card focus
  scale 1.04 -> 1.03 and `.card-meta` drops 0.4rem on focus so the ring clears the title;
  `.card-title.clamp-2` wraps; toggles inside a focused list row stay visible (dark track,
  on-accent knob); `.sheet-body` gets `--s1` vertical padding so edge rows' rings are not clipped.
- **keys-mode.ts** (new, optional): `installKeysMode(root?, { blurOnPointer, noFocusOnPress,
  onPress })` toggles `html.keys` with `classList` (keys on, pointer off), blurs on pointer
  press, and keeps clicks from focusing `[data-f]`. base.css flattens the ring only under
  `html.keys-mode:not(.keys):not(.tv)`, so apps that do not call it are unchanged.
- **tools/extract-fonts.mjs** (new, vendored as `client/src/ui/transit/extract-fonts.mjs`):
  extracts the fonts a Vite library build inlined into app.css, rewrites the `url()`s, drops
  woff fallbacks with `--woff2-only`, and fails on unresolved relative `url()`s. Replaces the
  three local copies in the apps' Tizen `assemble.mjs`.
- docs/integration.md: extract-fonts, keys mode, `--player-h`, overlays vs `.app-stage`,
  `.list-menu`, importing the mark via `'../../public/mark.svg?raw'`.

## 0.1.0 (2026-11-20)

First version vendored into the apps.

- tokens.css (neutrals, per-app accents in `src/accents/`, spacing/type/radius/shadow/motion/
  z scales, root sizing), base.css components, Fira Code fonts (woff2 + woff, 4 weights).
- Unified icon set (`icons.ts`, `Icon.tsx`) and the app-icon family generator.
- Shell navigation: `nav.css` (rail >=900px and on TV, bottom bar below), `Nav.tsx`,
  `focus-shell.ts` (shell candidates, group entry, return to content).
- `sync.mjs` vendoring with `--check`, per-app `verify.mjs`, `tools/lint-css.mjs` (Chromium 63).
