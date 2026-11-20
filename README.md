# transit-ui

Shared design system for the transit family: **Terminal** (video), **Station** (music) and **Line** (manga & books).

One neutral base (tokens, Fira Code with ligatures, components, nav, icons, app-icon family) plus one accent per app.
Each app vendors a copy with `node sync.mjs <app>`; `node sync.mjs --check` fails on drift.

Targets Tizen 5.0 (Chromium 63): no flex `gap`, `aspect-ratio`, `inset`, `clamp/min/max`, `:focus-visible`,
`:is/:where/:has`, `backdrop-filter`, nesting; `env()` only inside `@supports`. Animate only transform/opacity. Size in rem.
