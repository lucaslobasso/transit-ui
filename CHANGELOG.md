# Changelog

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
