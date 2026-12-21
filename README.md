# transit-ui

<p align="center">
  <img src="appicons/terminal/icon-192.png" width="72" alt="Terminal">
  <img src="appicons/tube/icon-192.png" width="72" alt="Tube">
  <img src="appicons/line/icon-192.png" width="72" alt="Line">
  <img src="appicons/route/icon-192.png" width="72" alt="Route">
</p>

<p align="center">
  <img src="docs/images/nav-rails.png" width="640" alt="The nav rail of Terminal, Tube, Line and Route: one shape, one colour each">
</p>

<p align="center">
  <a href="LICENSE"><img alt="License MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="Targets Tizen 5.0 and the browser" src="https://img.shields.io/badge/targets-Tizen%205.0%20%7C%20Chromium-informational">
  <img alt="Node" src="https://img.shields.io/badge/node-test%20runner-green">
  <img alt=".NET" src="https://img.shields.io/badge/.NET-PIN%20gate-purple">
</p>

The shared design system of the transit family: Terminal, Tube, Line and Route (plus Dial's settings page). It is one
neutral dark base (tokens, Fira Code with ligatures, components, navigation, icons, app icons) plus one accent per
app, so four different apps look and behave like one product on a TV, a PC and a phone. Each app vendors a copy with a
small sync script, so there are no submodules and no npm dependency.

**[The family](#the-family)** · **[What it ships](#what-it-ships)** · **[How it looks](#how-it-looks)** ·
**[Use it in an app](#use-it-in-an-app)** · **[Add an accent or an app](#add-an-accent-or-an-app)** ·
**[Platform constraints](#platform-constraints)** · **[Versioning](#versioning)** · **[Development](#development)** ·
**[License](#license)**

## The family

Self-hosted apps that share one look, one PIN gate and the same clients (a Samsung TV app, a Windows app and the
browser). Each app runs as a server in Docker on your machine or NAS; the clients are thin.

| App | What it does | Port | Accent |
| --- | --- | --- | --- |
| [Terminal](https://github.com/lucaslobasso/terminal) | Series, anime and movies from Jellyfin | 7335 | Brown Red on a Cerulean nav |
| [Tube](https://github.com/lucaslobasso/tube) | YouTube Music player | 7336 | Terracotta on a Molten Lava nav |
| [Line](https://github.com/lucaslobasso/line) | Manga (Suwayomi sources) and PDF/EPUB/CBZ books | 7337 | Green on a Turf Green nav |
| [Route](https://github.com/lucaslobasso/route) | Your own folders: raw files and a player | 7338 | Orchid on a Plum nav |
| [Dial](https://github.com/lucaslobasso/dial) | Macropad companion (not a TV app; uses only the neutral base and a light/dark theme) | n/a | Violet |

## What it ships

| Piece | Where | What it is |
| --- | --- | --- |
| Tokens | `src/tokens.css` | Neutrals, spacing, type and radius scales, shadows, motion, z-index scale, size scale, and root sizing that follows the viewport (TV basis). |
| Accents | `src/accents/<app>.css` | One whole theme per app: neutrals tinted toward the app's colour, accent, secondary, nav colours. `src/themes/light.css` is an opt-in light set (Dial only). |
| Fonts | `fonts/`, `src/fonts.css` | Fira Code with ligatures, woff2 and woff, weights 400 to 700. |
| Base CSS | `src/base.css` | Buttons, chips, badges, cards, sheet, dialog, toast, field, toggle, slider, progress, spinner, skeleton, empty and error states. |
| Nav | `src/nav.css`, `Nav.tsx`, `nav-order.ts` | A left rail on TV and desktop (it opens as a drawer on focus or hover), a bottom bar on phone and tablet. |
| Focus and TV shell | `focus-shell.ts`, `keys-mode.ts`, `src/shell/`, `tizen/` | D-pad focus handling, mouse vs keyboard mode, and a self-updating Tizen loader with remote log (opt in with `"tvshell"`). |
| Pull-to-refresh | `pull-refresh.ts`, `use-pull-refresh.ts` | Pull a page down from its top on touch screens to reload it (never with a mouse or on the TV). |
| Window chrome | `WindowControls.tsx`, `window-chrome.ts` | Frameless Windows app title bar pieces. |
| Icons | `src/icons.ts`, `Icon.tsx` | One 24px, 2px-stroke set with typed names. |
| App icons | `appicons/` | Favicon, PWA (192, 512, maskable), Apple touch, Tizen, Windows `.ico` and tray icons for each app: one shape, one colour each. |
| PIN gate | `server/TransitAuth.cs`, `src/auth/` | One sign-in for every app on a server: PINs in a shared `users.json`, a session cookie per app, a device key for TV and Windows hosts. Off until the server has `TRANSIT_SECRET`. |
| Smart Hub Preview | `server/TransitPreview.cs`, `tizen/`, `src/shell/` | Tiles on the Samsung TV home bar (continue watching and the like): the server builds the JSON, the `.wgt` points at it (`TRANSIT_PREVIEW_URL`), a tile click reaches the UI through `onDeepLink()`. |

The visual rules (surfaces, accent use, navigation, what to avoid) are in [DESIGN.md](DESIGN.md).

## How it looks

**Tokens.** The base palette (shown with the Terminal accent), and the type scale in Fira Code:

![Colour tokens](docs/images/tokens-colour.png)

![Type scale](docs/images/tokens-type.png)

**One accent per app.** Neutrals, nav colour, accent and secondary for each app, with a primary button and a ghost button:

![Accents of Terminal, Tube, Line, Route and Dial](docs/images/accents.png)

**Components.** Buttons, chips and badges, fields, toggles and sliders, and the sheet, dialog and toast (the focused
ones show the focus ring that D-pad users see):

![Buttons, chips and badges](docs/images/components-buttons.png)

![Fields, toggles, sliders and progress](docs/images/components-fields.png)

![Sheet, dialog and toast](docs/images/components-dialog.png)

**Nav rail.** At the top of this page: Tube, Line and Route are captured from the running apps, Terminal from the
nav demo (it needs a Jellyfin sign-in). The rail is a solid block of the app's colour, the current item gets an edge
bar, and the dot and clock at the bottom show the server status.

Live versions of all of this: open `demo/specimen.html` (tokens and components; add `?tv=1` for the TV ring, or
`?theme=light`), `demo/nav.html?accent=tube` (nav, with `?tv=1`, `?open=1`, `?current=<id>`), `demo/icons.html` and
`appicons/preview.html` in a browser. They import the real CSS from `src/`.

## Use it in an app

You need Node 20 or newer. Clone this repo next to your app (`../<app>`), then:

```sh
node sync.mjs terminal          # vendor into ../terminal (terminal | tube | line | route | dial)
node sync.mjs all               # every app
node sync.mjs all --check       # fail on drift (use in CI)
node sync.mjs dial --repo <dir> # target a worktree instead of the sibling repo
```

Other flags: `--dry-run`, `--strict`, `--upstream <dir>`, `--config <file>`. From inside an app that vendors it, the
equivalent is `node ../transit-ui/sync.mjs <app>`. Copied files get a header and are recorded with hashes in
`transit.json`, so `--check` also catches local edits to vendored files. Never edit the vendored copy: change it here,
then re-sync, commit and rebuild the app.

`transit.config.json` lists the apps. Each entry names the app repo, its accent file, the generated assets to copy
(icons, marks) and the optional sets it uses:

- `"tvshell"`: the Tizen shell (`src/shell/` plus `tizen/boot.js`, `wgt.mjs`, `assemble-shell.mjs`).
- `"server"`: `server/TransitAuth.cs` and `server/TransitPreview.cs`, vendored to `server/<App>.Server/Transit/`.
- An app may set its own `dest` and `shared` (Dial does: plain CSS and woff2 into `src/web/transit`, no build step).

The app then loads `fonts.css`, `tokens.css`, `accent.css`, `base.css` and `nav.css` in that order and wraps its UI in
`.app-shell`. The full wiring is in [docs/integration.md](docs/integration.md): nav and focus (sections 1 to 3),
per-app notes (4 to 6), the checklist (7), Dial (8), TV shell (9), theming (10), Windows chrome (11), the PIN gate
(12), pull-to-refresh (13) and the Smart Hub Preview (14). Palette notes are in [docs/palettes.md](docs/palettes.md).

## Add an accent or an app

1. Add `src/accents/<app>.css`. Copy the closest existing one and override the neutrals (`--bg`, `--surface-1..3` and
   their `-rgb` twins, `--text`, `--muted`), `--accent`, `--secondary`, `--nav-surface` and the `--nav-*` colours.
   The tests check that every role has enough contrast, and `docs/palettes.md` lists how each app's colours were chosen.
2. Make the app icons: add the app to `tools/appicons/design.mjs` and run `node tools/make-appicons.mjs <app>`, which writes
   `appicons/<app>/`.
3. Add an entry to `apps` in `transit.config.json` (repo, `use`, `accent`, `assets` map from the generated files to
   paths in the app).
4. `node sync.mjs <app>` and follow the checklist in [docs/integration.md](docs/integration.md#7-checklist-per-app).
5. Run `npm test` and `npm run lint:css`, then add a line to [CHANGELOG.md](CHANGELOG.md).

## Platform constraints

The TV apps target Tizen 5.0 (Chromium 63), so the CSS here avoids: flex `gap`, `aspect-ratio`, `inset`,
`clamp()`/`min()`/`max()`, `:focus-visible`, `:is()`/`:where()`/`:has()`, `backdrop-filter` and nesting. `env()` is used
only inside `@supports`. Animate only `transform` and `opacity`. Size in rem. `npm run lint:css` enforces these rules.

## Versioning

Semantic-ish versions in `package.json`, with every change described in [CHANGELOG.md](CHANGELOG.md) (currently 0.5.x).
Nothing is published to npm: apps vendor a specific state through `sync.mjs`, and `--check` shows which apps are behind.
A change to tokens or an accent is a re-sync for the apps it touches; a change to `nav.css` or the focus code is a
re-sync for all of them.

## Development

```sh
npm test               # node tests (test/)
npm run test:server    # dotnet test server/tests (PIN gate, needs the .NET SDK)
npm run lint:css       # Chromium 63 CSS rules over src/
npm run check          # sync --check for every sibling app
```

The pictures above are generated: `npm i --no-save playwright-core`, then `node tools/screenshots.mjs` (demo pictures
from this repo; add `--live` with `TRANSIT_DEVICE_KEY` set to capture the nav of the running apps). They are written to
`docs/images/`. `PLAN.md` is the historical design plan.

## License

MIT, see [LICENSE](LICENSE). Bundles Fira Code (SIL Open Font License 1.1, see `fonts/OFL.txt`).
