# transit-ui

Shared design system for the transit family: **Terminal** (video), **Tube** (music), **Line** (manga & books) and
**Route** (files and a player).
**Dial** (macropad companion) uses the neutral base for its settings page.

One neutral base (tokens, Fira Code with ligatures, components, nav, icons, app-icon family) plus one accent per app.
Each app vendors a copy with `node sync.mjs <app>`; `node sync.mjs --check` fails on drift.
The visual rules (surfaces, accent use, nav, bans) are in `DESIGN.md`.
An app entry in `transit.config.json` may set its own `dest` and `shared` (Dial: plain CSS + woff2 into
`src/web/transit`, no build step); see docs/integration.md section 8. `src/themes/light.css` is an opt-in light
token set (Dial only; the TV apps stay dark).
The Windows apps are frameless: `WindowControls` draws their caption (min / max / close, drag region) and talks to
the host's `WindowChrome.cs`; see docs/integration.md section 11.
The TV apps can opt into the shared Tizen shell (self-updating loader, update UI, remote log: `src/shell/`,
`tizen/`) with `"use": ["tvshell"]`; see docs/integration.md section 9.
The PIN gate (0.5.0) is shared too: `server/TransitAuth.cs` for the app servers (`"use": ["server"]`, vendored to
`server/<App>.Server/Transit/`) and `src/auth/` for the clients; see docs/integration.md section 12.

Tests: `npm test` (node), `npm run test:server` (`dotnet test server/tests`), `npm run lint:css`.

Targets Tizen 5.0 (Chromium 63): no flex `gap`, `aspect-ratio`, `inset`, `clamp/min/max`, `:focus-visible`,
`:is/:where/:has`, `backdrop-filter`, nesting; `env()` only inside `@supports`. Animate only transform/opacity. Size in rem.
