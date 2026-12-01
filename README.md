# transit-ui

<p align="center">
  <img src="appicons/terminal/icon-192.png" width="72" alt="Terminal">
  <img src="appicons/tube/icon-192.png" width="72" alt="Tube">
  <img src="appicons/line/icon-192.png" width="72" alt="Line">
  <img src="appicons/route/icon-192.png" width="72" alt="Route">
</p>

<p align="center">
  <a href="LICENSE"><img alt="License MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="Targets Tizen 5.0 and the browser" src="https://img.shields.io/badge/targets-Tizen%205.0%20%7C%20Chromium-informational">
  <img alt="Node" src="https://img.shields.io/badge/node-test%20runner-green">
  <img alt=".NET" src="https://img.shields.io/badge/.NET-PIN%20gate-purple">
</p>

The shared design system of the transit family: Terminal, Tube, Line and Route. It is one neutral dark base (tokens,
Fira Code with ligatures, components, navigation, icons, app icons) plus one accent per app. Each app vendors a copy with
a small sync script, so there are no submodules and no npm dependency.

**[What's inside](#whats-inside)** · **[Who uses it](#who-uses-it)** · **[Using it in an app](#using-it-in-an-app)** ·
**[Platform constraints](#platform-constraints)** · **[Development](#development)** · **[License](#license)**

## What's inside

- **Tokens** (`src/tokens.css`): neutrals, spacing, type and radius scales, shadows, motion, z-index scale, and root sizing
  that scales with the viewport (TV basis). One accent per app lives in `src/accents/<app>.css`. `src/themes/light.css`
  is an opt-in light set (used by Dial only; the TV apps stay dark).
- **Fira Code with ligatures** (`fonts/`, `src/fonts.css`): bundled as woff2 and woff, weights 400 to 700.
- **Components** (`src/base.css`): buttons, chips, cards, sheet, toast, dialog, field, toggle, slider, spinner,
  skeleton, empty and error states.
- **Nav rail and bottom bar** (`src/nav.css`, `Nav.tsx`, `nav-order.ts`, `focus-shell.ts`): a left rail on TV and
  desktop, a bottom bar on phone and tablet, with d-pad focus handling. Also `keys-mode.ts` and the frameless-window
  pieces (`WindowControls.tsx`, `window-chrome.ts`).
- **Icons** (`src/icons.ts`, `Icon.tsx`): one 24px, 2px-stroke set with typed names.
- **App-icon family** (`appicons/`): favicon, PWA (192, 512, maskable), Apple touch, Tizen, Windows .ico and tray icons
  for each app, with one shared shape and an accent glow.
- **Tizen TV shell** (`src/shell/`, `tizen/`): self-updating loader, update UI and remote log, opt in with `"use": ["tvshell"]`.
- **Shared PIN gate**: `server/TransitAuth.cs` for the app servers and `src/auth/` for the clients.

The visual rules (surfaces, accent use, navigation, what to avoid) are in [DESIGN.md](DESIGN.md).

## Who uses it

Four self-hosted apps that share one look ([transit-ui](https://github.com/lucaslobasso/transit-ui)), one PIN gate and the same
clients: a Samsung TV (Tizen) app, a Windows app and the browser.

| App | What it plays | Port |
| --- | --- | --- |
| [Terminal](https://github.com/lucaslobasso/terminal) | Series, anime and movies from Jellyfin | 7335 |
| [Tube](https://github.com/lucaslobasso/tube) | YouTube Music | 7336 |
| [Line](https://github.com/lucaslobasso/line) | Manga (Suwayomi sources) and PDF/EPUB/CBZ books | 7337 |
| [Route](https://github.com/lucaslobasso/route) | Your own folders: raw files and a player | 7338 |

[Dial](https://github.com/lucaslobasso/dial) (a macropad companion) is not a TV app. Its settings page uses only the
neutral base (tokens, fonts, base components).

## Using it in an app

Apps are listed in `transit.config.json`. Each entry names the app repo, its accent, the generated assets to copy and
the optional sets it uses.

```sh
node sync.mjs terminal          # vendor into ../terminal (one app: terminal|tube|line|route|dial)
node sync.mjs all               # every app
node sync.mjs all --check       # fail on drift (use in CI)
node sync.mjs dial --repo <dir> # target a worktree instead of the sibling repo
```

Other flags: `--dry-run`, `--strict`, `--upstream <dir>`, `--config <file>`. Files are copied with a header and recorded
with hashes in `transit.json`, so `--check` also catches local edits to vendored files.

Per-app `use` options in `transit.config.json`:

- `"tvshell"`: the Tizen shell (`src/shell/` plus `tizen/boot.js`, `wgt.mjs`, `assemble-shell.mjs`).
- `"server"`: `server/TransitAuth.cs`, vendored to `server/<App>.Server/Transit/`.
- An app may also set its own `dest` and `shared` (Dial does: plain CSS and woff2 into `src/web/transit`, no build step).

Details are in [docs/integration.md](docs/integration.md): nav and focus wiring (sections 1 to 3), per-app notes (4 to 6),
Dial (8), TV shell (9), theming and surfaces (10), Windows app chrome (11) and the PIN gate (12).
Palette notes are in [docs/palettes.md](docs/palettes.md).

## Platform constraints

The TV apps target Tizen 5.0 (Chromium 63), so the CSS here avoids: flex `gap`, `aspect-ratio`, `inset`,
`clamp()`/`min()`/`max()`, `:focus-visible`, `:is()`/`:where()`/`:has()`, `backdrop-filter` and nesting. `env()` is used
only inside `@supports`. Animate only `transform` and `opacity`. Size in rem. `npm run lint:css` enforces these rules.

## Development

```sh
npm test               # node tests (test/)
npm run test:server    # dotnet test server/tests (PIN gate)
npm run lint:css       # Chromium 63 CSS rules over src/
```

Open `demo/specimen.html` for the tokens and components, `demo/nav.html` and `demo/icons.html` for the nav and icon
set, and `appicons/preview.html` for the app-icon family. See [CHANGELOG.md](CHANGELOG.md) for versions.
`PLAN.md` is the historical design plan.

## License

MIT, see [LICENSE](LICENSE). Bundles Fira Code (SIL Open Font License 1.1, see `fonts/OFL.txt`).
