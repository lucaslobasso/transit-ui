# Changelog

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
