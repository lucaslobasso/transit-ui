> Historical design plan (written before the first release); the current state is in README.md and DESIGN.md.

# transit-ui: one family look for Terminal, Tube, Line

## Context
Terminal (video/Jellyfin), Tube (YouTube Music) and Line (manga/ebooks) are one service with three front-ends, all Preact 10 + Vite + `focus.ts`/`data-f` d-pad + Tizen 5.0 (Chromium 63) shell. They look unrelated (3 palettes, 3 nav layouts, system fonts, placeholder or missing icons) and each has nav bugs and unfinished bits. Goal: finished-product look/feel/experience with a shared identity.

0.5.0 (2026-11-29): a fourth app, **Route** (files and a player, plum theme), joins with the same pieces (`apps.route`), and every app server gets the shared PIN gate (`server/TransitAuth.cs` via the `server` set, `src/auth/` in the clients, the TV device key in the `.wgt`; docs/integration.md section 12). Apps integrate it in their own repos.

User decisions: same nav system everywhere (left rail on TV/desktop, bottom bar on phone/tablet); shared neutral base + one accent per app; **Fira Code with ligatures on** as the bundled UI font; new private repo `lucaslobasso/transit-ui` vendored into each app by a sync script (no submodules/npm).

## Design spec (transit-ui)
- **Root sizing**: Terminal basis everywhere: `html{font-size:calc(100vw/120)}` ≥1280 / `html.tv`; below 1280 `calc(11.5px - 0.0651vw)` (continuous, no jumps). Line rems ×1.5 to match.
- **Neutrals**: bg `#0e1015`, surface-1/2/3 `#161920 #1f232c #2a2f3a`, line/glass rgba white .09/.08/.16, text `#ecebe8`, text-2 `#c3c7cf`, muted `#8b919d`, danger `#ef6f62` (errors never use accent), success `#6cc68a`, warning `#e8c15a`.
- **Accents** (per-app `accent.css`): Terminal `#e9a53f`, Tube `#ff5a52` (dark text on red), Line `#7aa7ff`; each with on-accent + focus tint. **Focus ring** two-layer (bg gap + focus colour) so it shows on white/accent buttons.
- **Scales**: spacing `--s1..s7`, type `--fs-xs..2xl` ~8% tighter for monospace + ellipsis/line-clamp on all titles & labels, radii, `--shadow-1..3`, motion `--dur-1..3` + easings (transform/opacity only), z-index scale (rail 10 … toast 60).
- **Font**: Fira Code (OFL) static 400/500/600/700 (maybe drop 500), woff2 + woff, Latin/Latin-ext subset keeping `calt`/`liga`; `font-feature-settings:"calt" 1,"liga" 1`. `.no-liga` on text fields, URLs, pairing codes, paths, `1920x1080`-style text. Ebook/EPUB reading text never uses Fira Code.
- **Nav**: shell-level (not per screen). Rail 8rem: brand glyph + name on top, icon-over-label items, accent edge bar for active, profile/settings pinned bottom. Bottom bar <900px with `@supports`-guarded safe-area padding, pill indicator, exposes `--nav-offset-*` for toasts/player bar. Active tab = `tabOf(route)`; re-pressing current tab scrolls to top / pops to root (no remount); all tabs `replace`. Terminal: gradient translucent rail, hero bleeds under it. `focus.ts` patch: `data-f-shell` candidates + `data-f-group/entry` (enter rail on current item, Right returns to last focus).
- **Contents**: tokens.css, base.css (buttons, chips, cards, sheet, toast, dialog, field, toggle, slider, spinner, skeleton, empty/error), nav.css + Nav.tsx, unified icon set (24px/2px stroke, typed names, fallback glyph), fonts/, app-icon family generator (shared squircle + gradient + accent glow; glyphs: Terminal `>_`+play, Tube EQ bars, Line page lines → favicon svg, PWA 192/512/maskable, Tizen png, Windows .ico, tray), `sync.mjs` (vendor to `client/src/ui/transit/` + `transit.json` hashes, `--check`), `npm run transit:verify` per app for CI, `lint-css.mjs` (Chromium 63 rules), specimen page.

## Work units (subagent + explicit model; P = parallel)
Each app: branch `transit-ui` in a worktree, draft PR, one commit per unit. transit-ui: new private repo in `Documents\GitHub\transit-ui`.

**Phase 0 – transit-ui**
- U0.1 tokens/base/font pipeline (fonttools in throwaway container), specimen — **opus**, P
- U0.2 icon union redraw + Icon.tsx + contact sheet — **opus**, P
- U0.3 app-icon family generator (extends existing make-icon.mjs approach) — **opus**, P
- U0.4 sync.mjs / --check / verify + node:test — **sonnet**, P
- U0.5 nav.css + Nav.tsx + focus patch reference (after U0.1) — **opus**

**Phase 1 – integration (parallel across apps)** — T1 / S1 / L1 **opus**: vendor, token rename map, root sizing, shell Nav + focus patch, icons; Line rem ×1.5; Tizen `assemble.mjs` extracts the inlined fonts with the vendored `extract-fonts.mjs --woff2-only`.

**Phase 2 – per-app (sonnet unless noted, parallel within app)**
- Terminal: T2a player.css tokens + shared sheet/toast; T2b nav bugs (per-screen TopBar removed, no remount on current tab, consistent home nav, libraries loaded in shell, ring clipping, focusable avatar, Detail back button, Settings loading/error); T2c favicon/manifest/public/Tizen/Windows-free branding; T2d cinematic polish — **opus**.
- Tube: S2a bugs (rail highlight via tabOf, PlayerBar fixed height + empty state, `classList` for `keys`, d-pad volume/seek, duplicate stop, hover gated off TV, Search title/empty, errors in danger); S2b responsive (<600 hero, mini player above bottom bar); S2c ico/tray/Tizen icons, MainForm.cs colours from tokens, single version source.
- Line: L2a safe area, toast offset, hide Books when disabled, z-scale, transitions; L2b keep tabs mounted (scroll/filters survive) — **opus**; L2c favicon svg, manifest id/shortcuts/screenshots, icons.

**Phase 3 – Line features (sonnet, parallel, priority order)**: L3a in-reader settings sheet (brightness, background, fit, mode, tap-zone inversion, keep-awake, crop) + d-pad slider; L3b chapter list + bookmark in reader; L3c Downloads queue screen; L3d Updates/History clear/remove; L3e category rename/reorder/delete; L3f display modes + more filters; L3g Series polish (more toggle, genre → search, mode picker, chapter multi-select); L3h Settings sections, Connect + About polish; L3i SW cache versioned by build hash + purge.

**Phase 4 – verification**: V1 sonnet builds Playwright headless screenshot script in transit-ui `tools/` (375x812, 820x1180, 1440x900, 1920x1080 + `html.tv`; every tab, detail, sheet, player/reader, arrow-key focus states). Main thread reviews screenshots, dispatches fix-ups (sonnet / opus for design calls).

## Verification
Per unit: `npm run typecheck`, `npm test`, `npm run build`, `npm run build:tizen`, `npm run transit:verify`, `node ../transit-ui/sync.mjs --check`; `lint-css.mjs`. Data: Terminal `?mock=1`; Tube/Line against their Docker containers (running in Docker; do not redeploy a live stack without asking). Headless only, no visible windows/audio, no real TV. Unit tests for focus.ts shell candidates and Line rescale.

## Risks
woff/static font on Chromium 63 (no variable font); Tizen assemble must ship fonts; font weight budget ~600–800 KB; ligature misreads (`.no-liga`); monospace label overflow (Tube "Now playing" → "Playing"); `env()` only behind `@supports` (CSS guard allow-list); hero legibility under translucent rail; correct Tizen icon size (generate several, check Samsung spec); focus.ts patch + Line rescale are regression hotspots. Found in phase 1, fixed in 0.1.1: rail Up/Down could leave the rail for a nearer card (focus-shell rule d); the fixed `.app-stage` stacks in-screen sheets under the nav (render overlays outside it, or `html.sheet-open`); rings on mouse clicks (opt-in `keys-mode.ts`); three diverging font-extraction copies in the apps' assemble.mjs (shared `extract-fonts.mjs`); importing `/mark.svg?raw` from public/ (use a relative path).
