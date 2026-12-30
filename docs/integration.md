# Shell nav + focus-shell: wiring each app

How Terminal, Tube and Line adopt `src/nav.css`, `src/Nav.tsx` and `src/focus-shell.ts`
(phase 1 units T1 / S1 / L1). Line numbers point at each repo's `main` as of 2026-11-20.
After `node ../transit-ui/sync.mjs <app>` the files sit at `client/src/ui/transit/src/`.

## 1. What the shared pieces do

| Piece | Role |
|---|---|
| `nav.css` | Rail at >=900px and always on `html.tv` (fixed left, `--rail-w` 7.2rem, icons only, a solid block of a palette colour since 0.4.0 with light icons, a gliding edge bar on the current item; opens into a `--drawer-w` 26rem drawer over the content when focus is inside it, or on mouse hover on the web); floating solid bar below 900px when not TV (`--tabbar-h` 6.6rem, 0.8rem in from the edges, above the safe area). Sets `--nav-offset-left` / `--nav-offset-bottom` on `.app-shell`. Content helpers: `.app-main` (padded flow), `.app-stage` (fixed box for absolutely positioned screens), `.nav-bleed` (a child that runs under the rail). `.app-shell.nav-off` hides the nav and zeroes the offsets. |
| `Nav.tsx` | `<Nav brand items footerItems current onSelect variant />`. Renders `<nav class="nav" data-f-shell data-f-group="nav">` with `<button class="nav-item" data-f data-fk="nav-<id>" tabIndex={-1} aria-current>` items. |
| `focus-shell.ts` | Pure helpers each app's own `focus.ts` calls: shell candidates (a), group entry (b), return to the content (c), along the group (d). `shellMove()` does all four. |
| `keys-mode.ts` | Optional: `installKeysMode()` shows rings only after a key press and keeps clicks from focusing `[data-f]` (section 3). |
| `extract-fonts.mjs` | Tizen: moves the fonts Vite inlined into app.css back out to files (section 3). |

### Nav API

```ts
interface NavItem {
  id: string; label: string; icon: IconName
  badge?: number | boolean   // count (99+), or true for a dot
  hidden?: boolean           // not rendered (Line's Books when disabled)
  only?: 'rail' | 'bar'      // one layout only (Terminal: libraries past the bar's 6 slots are rail-only)
  entry?: boolean            // focus enters the nav here instead of on the current item
}
<Nav
  brand={{ name: 'Terminal', glyph: 'brand-terminal' }}   // the app glyph alone, in --nav-text (0.4.0)
  items={ITEMS} footerItems={FOOT}        // items: Search first; footer (Settings): pinned to the rail bottom
  current={tabOf(stack[0].route)}         // ROOT of the route stack, never the top
  onSelect={(id, { reselect }) => ...}    // reselect: the current tab chosen again
  variant="glass"                         // kept for compatibility: every variant is the same solid panel
  status={{ online: true | false | null, text: 'Jellyfin online' }}  // 0.3.1, under Settings
  clock={true}                            // HH:MM at the rail bottom (default true)
  barOrder={centerOrder(ids, 'search')}   // 0.3.2: phone bar order only (Search in the middle slot)
/>
```

**The rail at rest and the drawer (0.3.1).** At rest the rail shows icons only: the brand mark, the items, the
footer (Settings, then the clock with the status dot). The current item has
the edge bar (one element, `.nav-pill`, moved with `transform` to the current button; Nav recomputes it after
each render, on resize and when the fonts load) and its icon and label in `--nav-current` (0.4.0: no pill fill, no
glow). When focus enters the rail (d-pad Left from the content,
or keyboard Tab/arrows on the web: `html.keys`), `trackGroupFocus` (focus-shell) puts `.is-open` on the nav and the
drawer slides out over the content with every label, the brand name and the status text; the content dims. Right (back to the content) closes it. On the web the mouse resting on the rail for
160 ms opens the same drawer (`.is-peek`, mouse pointers only, so a tap on a tablet does not); leaving closes it. On
every engine the drawer is the same solid `--nav-surface` (0.4.0: a palette colour; colours on it in `DESIGN.md`). The focused item has the `--nav-focus` ring, the current one keeps the
edge bar. Apps do nothing for any of this.

**Order (0.3.2, all three apps).** Rail and drawer, top to bottom: the app mark, **Search**, the app's tabs,
then pinned to the bottom **Settings** and the clock + status. The phone bar keeps the same items but puts Search in
the middle slot: pass `barOrder`, the item ids in bar order (ids not listed follow), usually
`centerOrder(ids, 'search')` (exported from Nav.tsx: index ceil((n - 1) / 2), so 5 slots are two tabs, Search,
two tabs ending with Settings). It only sets flex `order` on the bar (`--nv-bar-order`); the rail, the TV and the
DOM order (focus) are unchanged, and focus along the bar follows the visual order (focus-shell is geometric).

**Footer.** Settings (`footerItems`) and the clock with the server status. `status.online` null shows a muted dot
(not known yet); the clock and status are rail-only. 0.3.2 removed the 0.3.1 `media` (now-playing mini) and
`avatar` kinds: the players have their own bars and the profile / account lives in each app's Settings, so the nav
has no per-user or per-track state. Up/Down move through every item including the footer.

| App | rail (top to bottom) | phone bar | status |
|---|---|---|---|
| Terminal | Search, Home, each Jellyfin library (Movies, Shows, ...), Settings | Home, Movies, Search, Shows, Settings (libraries past 6 slots: rail-only) | "Server online" / "Server offline" |
| Tube | Search, Home, Library (signed in), Playing (dot while playing), Settings | Home, Library, Search, Playing, Settings | "Server online" / "Server offline" |
| Line | Search, Home, Manga (Updates badge), Books (when enabled), Settings | Home, Manga, Search, Books, Settings | "Server online" / "Server offline" |

Bar rule: at most 6 items visible on the bar (`items` + `footerItems`, minus `only: 'rail'`).
Nav warns in dev when there are more. Labels are one line with ellipsis; keep them short
(monospace): "Playing", not "Now playing".

`glyph` (0.4.0): `'brand-terminal'`, `'brand-tube'` or `'brand-line'` from the icon set; the nav draws it like its
other icons (no tile). `markSvg` is the legacy alternative (the app-icon tile), used only without `glyph`. For other
screens that show the full icon (Connect, About), import the synced asset as text with a relative path, e.g. from `client/src/ui/app.tsx`:
`import markSvg from './transit/mark.svg?raw'` (from `client/src/ui/`; sync vendors the mark next to the other transit files since 0.1.2). Do not use `'/mark.svg?raw'`: Vite warns that
files in `public/` should not be imported from the public root. `?raw` needs the
`vite/client` types (`/// <reference types="vite/client" />`, usually in `vite-env.d.ts`).
Or inline the string. It is trusted build-time markup.

### Behaviour every app implements in `onSelect`

- `reselect === true`: scroll the tab's root screen to the top and pop anything above the root
  (`apply([s[0]])`). Never remount the root (same `key`), so filters and scroll state of the
  other tabs survive.
- Otherwise switch tabs with a history **replace**, not a push: tabs are not a back stack. Back
  from a tab root goes to the first tab (Line already does this, `app.tsx:347-356`), then exits.
- `current` comes from `tabOf(stack[0].route)` so the tab stays lit on pages opened from it
  (fixes Tube's highlight going dark on album/artist pages, `tube app.tsx:269`).

### focus-shell API

```ts
isBaseScope(scope)                 // scope has data-f-base (ScreenFrame root / Tube app root)
inReach(el, scope, base)           // scope.contains(el) || (base && el is inside [data-f-shell])
inShell(el)                        // el is inside [data-f-shell]
shellCandidates(scope, base, root?)// visible [data-f] in scope (+ shell items when base)
groupEntry(group)                  // [data-f-entry] || [aria-current] (not "false") || null
entryTarget(from, candidate)       // candidate, or its group's entry when entering the group
moveTargets(from, candidates, dir) // {el, box}[]: a group outside `from` is one target with the
                                   // group's box, only when it lies wholly on the dir side
rememberMainFocus(el)              // remember the last content element (group items ignored)
returnTarget(from, dir, scope?)    // leaving the group toward the remembered element -> it
keepInGroup(from, next, dir, pickNext)  // (d) inside a group, moves along its axis stay in it
shellMove(from, dir, scope, base, pickNext, root?)  // all of the above -> element or null
```

Rules in practice: from anywhere in the content, Left (rail) or Down (bar) enters the nav on
the current tab, even where no nav item is level with the focus; Up/Down along the content
never slide into a side rail; Right out of the rail (Up out of the bar) returns to the element
that had focus before; inside the nav, Up/Down along the rail (Left/Right along the bar) move
item to item and stop at the ends, even when a content element is nearer than the next item
(0.1.1: Down from the last-but-one rail item used to jump into the content instead of reaching
the footer item); sheets/dialogs (scopes without `data-f-base`) still trap focus.

## 2. The focus.ts patch (same in all three apps)

Each app keeps its own `focus.ts` (they differ: Tube's `reveal` lacks the near-top rule).
Patch these functions (Terminal/Line lines; Tube in brackets):

```ts
import { inReach, isBaseScope, rememberMainFocus, shellMove } from './transit/src/focus-shell'

// focused()  terminal/line focus.ts:81-87 [tube :81-87]
export function focused(): HTMLElement | null {
  const scope = currentScope()
  const a = document.activeElement as HTMLElement | null
  if (!scope || !a || a === document.body) return null
  const holder = a.hasAttribute('data-f') ? a : (a.closest('[data-f]') as HTMLElement | null)
  return holder && inReach(holder, scope, isBaseScope(scope)) ? holder : null
}

// focusEl()  terminal/line :116-121 [tube :109-114]
export function focusEl(el: HTMLElement | null): boolean {
  if (!el) return false
  el.focus()
  reveal(el)
  rememberMainFocus(el)
  return true
}

// move()  terminal/line :144-153 [tube :137-146]
export function move(dir: Dir): boolean {
  const scope = currentScope()
  if (!scope) return false
  const from = focused()
  if (!from) return focusFirst()
  const next = shellMove(from, dir, scope, isBaseScope(scope), pickNext)
  return next ? focusEl(next) : false
}
```

`focusables()` stays as is (focusFirst still starts inside the screen, never on the rail).
Add a focus.test.ts case per app that `move('left')` from the first column reaches the rail's
current item (the shared logic is covered by `transit-ui/test/focus-shell.test.mjs`).

Pointer handlers that check `scope.contains(el)` must use `inReach(el, scope, isBaseScope(scope))`
so hovering the rail moves focus there: Terminal `app.tsx:246-247` (onMouseMove), and
`onContextMenu` (Terminal `:227-228`, Line `:180-181`) can stay as is (nav items have no menu).

ScreenFrame (all three): mark the root as a base scope and keep the content memory current:

```tsx
<div ref={ref} data-f-base="" class={'screen ...'}>
// in the focusin listener (terminal app.tsx:264-268, tube :116-120, line :203-207):
if (holder) { last.current = holder; rememberMainFocus(holder) }
// on activation (terminal :272-276, line :211-217): a tab switch made from the rail keeps
// focus on the rail, so only restore / ensure focus when the nav does not hold it:
pushScope(el)
if (!inShell(document.activeElement as HTMLElement | null)) {
  if (!(last.current && el.contains(last.current) && focusEl(last.current))) ensureFocus()
}
```

(Tube has no per-screen scope; see its section.)

## 3. Shell markup and content offsets

```tsx
<div class={'app-shell' + (immersive ? ' nav-off' : '')}>
  <Nav ... />
  <div class="app-stage">{/* the screen stack: screens are position:absolute 0/0/0/0 */}</div>
  {toast}{playerBar}{sheets}
</div>
```

- `.app-shell` defines `--nav-offset-left` (rail width incl. the left safe area; 0 on the bar)
  and `--nav-offset-bottom` (`--tabbar-h` + `env(safe-area-inset-bottom)` on the bar, guarded by
  `@supports`; 0 on the rail). Everything that must clear the nav reads them, and must be a
  descendant of `.app-shell`:
  - content: `.app-stage` (fixed box: `left: var(--nav-offset-left); bottom: var(--nav-offset-bottom)`)
    for absolute screen stacks (all three apps), or `.app-main` (`padding-left` /
    `padding-bottom` with the same vars) for flow content;
  - toasts: base.css `.toast` already uses `left: var(--nav-offset-left)` and
    `bottom: calc(var(--nav-offset-bottom) + var(--player-h, 0px) + var(--s6))`;
  - fixed player bars (Tube, a Terminal mini player): `left: var(--nav-offset-left);
    bottom: var(--nav-offset-bottom); z-index: var(--z-player); height: var(--player-h)`, and
    set `--player-h` on `.app-shell` while the bar shows (e.g.
    `.app-shell.has-player { --player-h: 7.2rem }`). `.app-stage` / `.app-main` and `.toast` add
    it to their bottom offset. Unset means 0px (it is read as `var(--player-h, 0px)` and never
    defined by transit-ui, so the app's rule wins whatever the load order).
- Overlays (sheets, dialogs, menus): `.app-stage` is `position: fixed`, which makes it its own
  stacking context, so a sheet rendered *inside* a screen paints under the rail/bar and the
  player bar whatever its own z-index. Preferred: render overlays as siblings of `.app-stage`
  inside `.app-shell` (as in the markup above). Otherwise toggle `html.sheet-open` with
  `classList` while any sheet/dialog is open; nav.css then lifts the stage to `--z-sheet`.
- Sheet rows: `.sheet-body` has `--s1` vertical padding so the first/last row's ring is not
  clipped; action sheets/menus use `<div class="list list-menu">` (no row dividers).
- Full-screen routes (Terminal `player`/`trailer`, Line `reader`/`book`) set `.nav-off` on
  `.app-shell` while on top: the nav hides and both offsets become 0.
- z-scale (tokens): rail/bar `--z-rail` 10, sticky headers 20, player bar 30, sheets 40,
  dialogs 50, toasts 60. Screens stay at `z-index: auto`.
- The rail/bar layout is pure CSS (900px and `html.tv`), so `html.tv` must be set on Tizen
  **before first paint** and never clobbered: use `classList`, never `className =`.

### Keys mode (optional, `src/keys-mode.ts`)

base.css draws the ring on every `:focus`. With nothing else, a mouse click on a `tabIndex=-1`
element shows a ring. `installKeysMode(root = document.documentElement, opts?)` is the shared
version of what Line (`onPointer` / `onMouseDown`) and Tube (`onMouse`) did locally:

- adds `html.keys-mode` at once; an arrow / Enter / Tab keydown (by `key` or legacy `keyCode`)
  adds `html.keys`; a mouse/pointer press removes it (all via `classList`);
- a press blurs whatever holds focus unless the press is inside it (`blurOnPointer`, default true);
- mousedown on a `[data-f]` element that is not an input/textarea/select is `preventDefault`-ed,
  so a click never focuses it (`noFocusOnPress`, default true); `onPress(holder)` receives that
  element (Tube: `setPointerAnchor`);
- on `html.tv` presses change nothing. Returns an uninstall function.

CSS contract (backwards compatible): **without `html.keys-mode` nothing changes**, every `:focus`
shows the ring as in 0.1.0. With `html.keys-mode` and neither `html.keys` nor `html.tv`, base.css
flattens `--ring`, `--ring-danger` and `--focus-scale` (and the card/slider focus transforms), so
the ring shows only after a key press. Fills (focused list row, primary button, nav item
surface) stay. App CSS that uses `var(--ring)` follows automatically. `.is-focused` rings flatten
too, so scripted focus needs `html.keys`.

```ts
import { installKeysMode } from './transit/src/keys-mode'
installKeysMode()                                                          // Line, Terminal
installKeysMode(document.documentElement, { onPress: setPointerAnchor })  // Tube
```

### Tizen fonts (`extract-fonts.mjs`)

Vite's library build (the Tizen bundle) inlines every font of `fonts.css` into `app.css` as
base64 (woff2 + woff, 4 weights: ~500 KB parsed up front). The vendored
`client/src/ui/transit/extract-fonts.mjs` moves them back out. Use it from
`client/shells/tizen/assemble.mjs` in place of the local extraction code (Terminal `shipFonts` +
`checkCssUrls`, Tube's inline font block + url loop, Line's `extractFonts` + url loop):

```js
import { extractFonts } from '../../src/ui/transit/extract-fonts.mjs'
const fonts = extractFonts(readFileSync(cssSrc, 'utf8'), { outDir: appDir, woff2Only: true })
writeFileSync(join(appDir, 'app.css'), fonts.css)
console.log(`fonts: ${fonts.files.join(', ')}`)
// CLI equivalent: node src/ui/transit/extract-fonts.mjs dist-tizen/build/app.css dist-tizen/app --woff2-only
```

It writes `fonts/<vendored name>` (e.g. `FiraCode-400.woff2`; unknown fonts `font-<hash>.<ext>`)
plus `fonts/OFL.txt`, rewrites the `url()`s relative to `app.css`, and throws when a font is
still inlined or a relative/root-relative `url()` does not resolve inside `outDir`. Run it after
copying any other assets into `outDir`. `woff2Only` drops the woff fallback from each
`@font-face` that has a woff2: Chromium 63 reads woff2, so use it in all three apps (Line kept
both before). Run the compat guard on `fonts.css` (the rewritten text). Checked against the
current Tizen builds of all three apps: 4 woff2 + OFL.txt each, app.css 35-46 KB.

### Root sizing replacement

tokens.css owns `html { font-size }`: `calc(100vw / 120)` at >=1280px and on `html.tv`, else
`calc(11.5px - 0.0651vw)` (continuous, no jumps). Delete each app's own rules:

- Terminal `styles.css:68-80` (`/120`, `/90`, `/60`, `/34` steps). Its `--pad`, `--poster-w`
  overrides at 900/560 stay but move to the 899.98px / 599.98px queries.
- Tube `styles.css:16-17` (`/120`, then a fixed 10px under 1200px).
- Line `styles.css:52-54` (`16px * var(--ui-scale)`, `html.tv { --ui-scale: 1.5 }`): Line's
  rems are multiplied by 1.5 in L1 to land on the same basis.

## 4. Terminal (`terminal/client/src/ui/`)

Today: a per-screen `TopBar` (`components.tsx:389-432`) rendered by Home (`screens/Home.tsx:188`),
Library (`Library.tsx:38`), Search (`Search.tsx:53`) and Settings (`Settings.tsx:120`), so the
tabs remount with each screen; `nav.tab()` (`app.tsx:328-337`) pushes/replaces on top of home.

1. Delete `TopBar` and its four usages, and `.topbar*` / `.brand` in `styles.css:233-280`.
   Load the libraries once in `Main` (today TopBar's consumers trigger it) so the rail has them.
2. In `Main` (`app.tsx:412-428`) wrap the stack:

```tsx
const ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  ...libraries.map((l) => ({ id: 'lib:' + l.id, label: l.title, icon: libIcon(l), only: 'rail' as const })),
  { id: 'library', label: 'Library', icon: 'library', only: 'bar' },   // phone: one tab, opens a picker / first library
  { id: 'search', label: 'Search', icon: 'search' },
]
const FOOT: NavItem[] = [
  { id: 'settings', label: 'Settings', icon: 'settings' },
  // optional profile (avatar today is a non-focusable span): { id: 'profile', label: api.userName, icon: 'user' }
]
function tabOf(r: Route): string {
  if (r.name === 'library') return 'lib:' + r.id      // the rail lights the library itself;
  return r.name === 'search' || r.name === 'settings' ? r.name : 'home'
}
// On the bar a library route must light "Library": pass
// current={isBar && cur.startsWith('lib:') ? 'library' : cur}, with isBar from
// matchMedia('(max-width: 899.98px)') && !html.tv (listen for changes).
const immersive = top.route.name === 'player' || top.route.name === 'trailer'
<div class={'app-shell' + (immersive ? ' nav-off' : '')}>
  <Nav brand={{ name: 'Terminal', glyph: 'brand-terminal' }} variant="cinematic" items={ITEMS} footerItems={FOOT}
       current={tabOf(stack[0].route)} onSelect={onTab} />
  <div class="app-stage">{stack.map(...)}</div>
  {actions ? <ActionSheet .../> : null}{toastMsg ? <Toast .../> : null}
</div>
```

3. Route stack: make tab roots the stack root. `onTab(id, { reselect })`: reselect → pop to
   the root (`apply([s[0]])` + `history.go(-(s.length - 1))` on web) and scroll its
   `[data-vscroll]` to 0; else `apply([entry(routeFor(id))])` with `history.replaceState`
   (replaces `nav.tab`, `app.tsx:328-337`; keep `nav.tab` as a thin wrapper for Alt+L
   search, `app.tsx:363-379`). Back at a non-home root goes home, then `exitApp()`.
4. Cinematic bleed. Home and Detail screens bleed under the translucent rail:
   - `.app-stage` stays offset for normal screens; for the bleeding screens either give the
     screen `left: calc(-1 * var(--nav-offset-left))` (class `screen-bleed`) and pad its content
     by `calc(var(--nav-offset-left) + var(--pad))`, or put `.nav-bleed` on `.hero`/`.backdrop`
     (`styles.css:413-436`) inside a padded scroller;
   - hero text: `.hero-body { left: calc(var(--nav-offset-left) + var(--pad)) }` when bled
     (`styles.css:463-469`); `.scrim-left` (`:457`) already darkens the left third, which,
     with the rail's own gradient (bg .94 -> .55 -> 0), keeps rail labels legible on bright art;
   - rows (`[data-hscroll]`) in a bled screen start at the same inset, so cards scrolled left
     slide under the rail; `reveal()` (`focus.ts:90-113`) must use the row's visible left
     (`r.left + offset`) or a focused card can stop under the rail.
5. `html.tv`: Terminal never sets it today; add `document.documentElement.classList.add('tv')`
   on Tizen in `main.tsx` before render.

## 5. Tube (`tube/client/src/ui/`)

Today: `Rail` (`app.tsx:151-175`) lights `stack[top].route.name` (`:269`), so album/artist
pages light nothing; one focus scope for the whole app (`pushScope(root)`, `:244-245`); the
key handler sets `document.documentElement.className = 'keys'` (`:86`, `:346`, `:348`),
which wipes any other class (would wipe `tv`).

1. Replace `Rail` with `<Nav>`; drop `.rail*` (`styles.css:54-61`) and the `.main`/`.content`
   flex row (`:36-38`) in favour of `.app-shell` + `.app-stage`:

```tsx
const ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'search', label: 'Search', icon: 'search' },
  { id: 'now', label: 'Playing', icon: 'queue', badge: player.state.playing || undefined },
]
const FOOT: NavItem[] = [{ id: 'settings', label: 'Settings', icon: 'settings' }]
// Root of the stack decides. Tube's tab() keeps [home, section], so the section is entry 1:
function tabOf(stack: Entry[]): string {
  const r = (stack[1] || stack[0]).route
  return r.name === 'search' || r.name === 'now' || r.name === 'settings' ? r.name : 'home'
}
<div class="app app-shell" ref={root} data-f-base="">
  <Nav brand={{ name: 'Tube', glyph: 'brand-tube' }} items={ITEMS} footerItems={FOOT}
       current={tabOf(stack)} onSelect={onTab} />
  <div class="app-stage">{stack.map(...)}</div>
  <PlayerBar />
</div>
```

   (Or restructure the stack so each tab is the root; then `tabOf(stack[0].route)`.)
2. Focus: the app root stays the single scope, now with `data-f-base`. The nav is inside it,
   so `shellCandidates` counts it once; group entry and return still apply. Apply the same
   `focused`/`focusEl`/`move` patch (section 2); there is no per-screen scope to change.
3. `onTab(id, { reselect })`: reselect → scroll the visible `.screen` (it is the
   `[data-vscroll]`, `ScreenFrame` `:134-141`) to the top, or pop to the section root.
   Else reuse `nav.tab` (`:207-224`, already keeps a section that is still in the stack).
4. Player bar (`.bar`, `styles.css:167-176`): `position: fixed; left: var(--nav-offset-left);
   right: 0; bottom: var(--nav-offset-bottom); z-index: var(--z-player)` with a fixed height,
   and `.app-stage` gets `bottom: calc(var(--nav-offset-bottom) + <bar height>)` when a track
   is loaded. On phones the mini player sits directly above the tab bar.
5. Replace the three `className =` writes with `classList.add/remove('keys')` and add
   `classList.add('tv')` on Tizen. Then call `installKeysMode(document.documentElement,
   { onPress: setPointerAnchor })` and delete `onMouse` (keys mode, section 3).

## 6. Line (`line/client/src/ui/`)

Today: `TabBar` lives inside the root screen (`TabsRoot`, `app.tsx:263-278`), rendered with
its own rail/bar CSS (`styles.css:99-135`); Books always shows (`TABS`, `:231-238`); the toast
offsets by `--tabbar-h` only (`:361`); every tab switch replaces the root entry, remounting
the tab body (`nav.tab`, `:316-321`; `TabsRoot` renders only the current tab).

1. Move the nav out of `TabsRoot` into `Main` (`:402-420`); delete `TabBar`, `TABS`,
   `.with-tabbar`, `.tabbar*`, and the `.tabbar` safe-area rule (`:372-373`):

```tsx
const ITEMS: NavItem[] = [
  { id: 'library', label: 'Library', icon: 'library' },
  { id: 'updates', label: 'Updates', icon: 'updates', badge: newChapters },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'browse', label: 'Browse', icon: 'browse' },
  { id: 'books', label: 'Books', icon: 'book', hidden: !booksEnabled },
]
const FOOT: NavItem[] = [{ id: 'settings', label: 'More', icon: 'settings' }]
function tabOf(r: Route): Tab {            // the stack root is always { name: 'tabs' }
  return r.name === 'tabs' ? r.tab : 'library'
}
const immersive = top.route.name === 'reader' || top.route.name === 'book'
<div class={'app-shell' + (immersive ? ' nav-off' : '')}>
  <Nav brand={{ name: 'Line', glyph: 'brand-line' }} items={ITEMS} footerItems={FOOT}
       current={tabOf(stack[0].route)} onSelect={onTab} />
  <div class="app-stage">{stack.map(...)}</div>
  {toastMsg ? <Toast .../> : null}
</div>
```

   Six items on the bar with Books shown, five without: within the limit.
2. `onTab(id, { reselect })`: reselect → pop to the root and scroll the tab's list to the top
   (no remount); else `nav.tab(id)` (`:316-321`) with `history.replaceState` semantics. L2b then
   keeps all visited tab bodies mounted (hidden) inside `TabsRoot` so scroll and filters survive.
3. Focus: the patch in section 2; `ScreenFrame` (`:197-229`) gets `data-f-base`. The nav's
   `data-fk="nav-<id>"` replaces `data-fk="tab-<id>"`: update any `focusKey('tab-...')` calls.
   `ensureFocus` on activation is still gated on `html.keys` (`:216`), keep that.
4. Toast: drop Line's `.toast` (`styles.css:361-362`) for base.css's (it already clears the
   bar and safe area via `--nav-offset-bottom`).
5. Keep `classList.add('tv', 'keys')` on Tizen (`:463`); it already uses `classList`.
6. Keys mode: `installKeysMode()` replaces `onPointer` / `onMouseDown` and their listeners.

## 7. Checklist per app

- [ ] `nav.css` loaded after `base.css`, before the app's own styles.
- [ ] `.app-shell` wraps nav, stage, toast, player bar, sheets.
- [ ] `current = tabOf(root)`, reselect pops/scrolls without remount, tab switches replace history.
- [ ] `focus.ts` patched (`focused`, `focusEl`, `move`), ScreenFrame root has `data-f-base`.
- [ ] Old root `font-size` rules removed; `html.tv` set on Tizen with `classList`.
- [ ] Full-screen routes set `.nav-off`.
- [ ] Sheets/dialogs render outside `.app-stage` (or `html.sheet-open` is toggled).
- [ ] A fixed player bar sets `--player-h` on `.app-shell`; no hand-written stage/toast offsets.
- [ ] `installKeysMode()` called; local mouse/blur/`keys` handlers removed.
- [ ] Tizen `assemble.mjs` uses `extract-fonts.mjs` with `woff2Only`.
- [ ] No `glass.web.css` import (deleted in 0.4.0, section 10); no `backdrop-filter` / `blur(` in app CSS.
- [ ] Floating surfaces use the surface classes (`.glass`, `.sheet`, ...); no hard-coded colours in app CSS.
- [ ] Screenshots at 375x812, 820x1180, 1440x900, 1920x1080 + `html.tv` (rail, bar, focus on a
      nav item, Left from content, Right back).

## 8. Dial (plain-HTML settings page)

Dial (`lucaslobasso/dial`) is a Native AOT tray app; its settings page is one embedded
`src/web/index.html` served by `src/Server.cs` from embedded resources. No Vite, no Preact, no TV,
no d-pad. It uses the neutral base only: tokens, Fira Code with ligatures and base.css components.
Not nav.css, Nav.tsx, Icon.tsx, focus-shell.ts or keys-mode.ts, and not the app-icon family.

Config (`apps.dial` in `transit.config.json`) overrides `dest` and `shared`:

| Vendored to `src/web/transit/` | From |
|---|---|
| `src/fonts.css`, `src/tokens.css`, `src/base.css` | `src/` |
| `src/light.css` | `src/themes/light.css` (opt-in light neutrals) |
| `src/accent.css` | `src/accents/dial.css` |
| `fonts/FiraCode-{400,500,600,700}.woff2`, `fonts/OFL.txt` | `fonts/` (no `.woff`) |
| `transit.json` | hashes, as for the other apps (no `verify.mjs`: Dial has no node toolchain) |

```sh
node ../transit-ui/sync.mjs dial            # from the dial repo's parent layout (siblings)
node sync.mjs dial --repo <dial worktree>   # from transit-ui, into a worktree
node sync.mjs dial --check --repo <dial>    # drift check
```

Load order in `index.html` (relative URLs, so the page also renders from a file):
`transit/src/fonts.css`, `tokens.css`, `accent.css`, `light.css`, `base.css`, then Dial's own
`<style>`. Server.cs embeds `web/transit/**` and serves a fixed whitelist of those paths.

- **Root size**: tokens.css scales `html` with the viewport (TV basis). Dial is a desktop window,
  so it pins `html { font-size: 11px }` after tokens.css; every token is in rem and follows.
- **Light theme**: `light.css` swaps the neutrals under
  `@media (prefers-color-scheme: light) { :root:not([data-theme=dark]) }` and
  `:root[data-theme=light]`, and sets `color-scheme`. `accents/dial.css` carries the light
  accent under the same two selectors. Write unquoted attribute values (`[data-theme=dark]`):
  lint-css blanks strings, so a quoted value inside `:not()` reads as a complex selector.
- **Runtime accent**: Dial sets `--accent` / `--on-accent` inline as `light-dark(light, dark)`
  from `/api/status` and the SSE `accent` event; the static violet in `accent.css` is only the
  fallback. Dial derives `--focus` and `--accent-rgb` from the runtime values in its own CSS.
- **Focus**: base.css shows focus with `:focus` (TV: the app moves focus). On a mouse page
  that leaves a clicked button accent-filled, so Dial resets the focus fill for
  `:focus:not(:focus-visible)` in its own CSS (Dial targets Edge only; the Chromium 63 rules do
  not apply to its own CSS).
- **Class clashes**: base.css owns `.card`, `.empty`, `.toast`, `.chips`, `.btn`; Dial's own panel,
  empty box and toast classes use other names, and its buttons use base `.btn` with the
  `btn-primary` / `btn-ghost` / `btn-danger` / `btn-sm` / `btn-icon` variants.

## 9. TV shell: self-update + remote log (0.2.0)

The TV app (Tizen `.wgt`) is a thin loader plus a bundled UI; the UI updates itself from the
app server's `/tv/` and sends its own diagnostics to `POST /api/log`. Terminal built this first;
since 0.2.0 the generic pieces live here and an app opts in with `"use": ["tvshell"]` in its
`transit.config.json` entry (Terminal, Line and Tube).

| transit-ui | Vendored to | Role |
|---|---|---|
| `src/shell/shell.ts` | `client/src/ui/transit/src/shell/` | app config (`defineTransitApp`), loader lookup (`shellInfo`, `markReady`), manifest parsing, update decision, download + verify + install |
| `src/shell/update.tsx` | same | `createUpdateUi(deps)` returns `{ UpdateHost, TvAppPanel, checkForUpdates }` |
| `src/shell/remote-log.ts` | same | `installRemoteLog`, `configureRemoteLog`, `rlog`, `flushRemoteLog`, `redact` |
| `tizen/boot.js` | `client/shells/tizen/boot.js` | the ES5 loader (`SHELL_VERSION`) |
| `tizen/assemble-shell.mjs` | `client/shells/tizen/assemble-shell.mjs` | `assembleShell()` + helpers for the app's `assemble.mjs` |
| `tizen/wgt.mjs` | `client/shells/tizen/wgt.mjs` | unsigned `.wgt` for Apps2Samsung (`npm run wgt`) |

sync.mjs: named sets (`sets.tvshell`) are appended to an app's shared entries when the app lists
them in `use`; a `to` starting with `/` is relative to the app repo root instead of `dest`.
`--check` and the app's `verify.mjs` cover those files like any other (hashes in `transit.json`).
The generated header is a plain `//` comment, so boot.js stays inside its ES5 guard. Into a
worktree: `node sync.mjs <app> --repo <app worktree>` (the default is the sibling `../<app>`). Tube's default is `../tube`; while the checkout is still
named `station`, pass `--repo ../station` (or a worktree).

### One config per app

`client/src/app-config.json` (read by assemble and wgt.mjs at build time, imported by the UI):

```json
{ "id": "terminal", "name": "Terminal", "storagePrefix": "terminal.",
  "tokenHeader": "X-Terminal-Token", "dbName": "terminal-ui", "stateKey": "terminal.shell",
  "wgtName": "Terminal.wgt" }
```

- `id`: lowercase letters/digits; legacy globals (`__<id>Shell`), sourceURL names. Defaults derive
  from it: `storagePrefix` `<id>.`, `dbName` `<id>-ui`, `stateKey` `<id>.shell`, `wgtName` `<name>.wgt`.
- `name`: "<name> server" in messages, "Reinstall <name> with Apps2Samsung".
- `tokenHeader`: header carrying the session token on `POST /api/log` (`null`: none, and remote
  logging then runs without a token).
- `dbName` / `stateKey`: where the loader keeps the cached UIs and its rollback state. **Never
  change them once a TV has the app installed**: the TV would lose its cached UI and state.

`client/src/app-config.ts` registers it (needs `"resolveJsonModule": true` in tsconfig):

```ts
import config from './app-config.json'
import { defineTransitApp } from './ui/transit/src/shell/shell'
export const APP = defineTransitApp(config)   // also sets window.__transitApp
```

and `main.tsx` imports `'./app-config'` **first**, before anything that logs or reads the shell.

### Globals and compatibility

| Global | Set by | Read by |
|---|---|---|
| `window.__transitApp` | index.html (assemble) on the TV; `defineTransitApp()` everywhere | boot.js (`id`, `dbName`, `stateKey`); shell.ts, remote-log.ts, update.tsx |
| `window.__transitBundle` | index.html (assemble): `{ version, built, shellMin, fonts }` | boot.js |
| `window.__transitShell` | boot.js | shell.ts `shellInfo()` |
| `window.__<id>Shell`, `window.__<id>Bundle` | old app-specific loaders (Terminal before 0.2.0); the shared boot.js sets `__<id>Shell` too | `shellInfo()` falls back to `__<id>Shell`; boot.js falls back to `__<id>Bundle` |

Why: a TV installed before an app adopted the shared shell keeps its old boot.js (only a
reinstall replaces it), and that loader starts the new UI code from its cache. The new UI must
therefore find the loader under the old global, and the new loader must read the same IndexedDB
and state key, so a later reinstall keeps the cache. The loader API (`ShellInfo` in shell.ts:
`shell, bundled, source, version, built, rolledBack, bad, ready(), install(rec), clear()`) and
the manifest format are unchanged from Terminal's shell 1, so `SHELL_VERSION` stays 1 and no
installed Terminal TV needs a reinstall. Checked headlessly: old Terminal boot.js + new UI code
(update, Settings panel, next update, rollback, remote log) and new boot.js over the old profile.

`SHELL_VERSION` (in `tizen/boot.js`) is shared by all apps: bump it when the loader API changes
(and then raise `SHELL_MIN` in the apps that need it), or when an app's `index.html`/`config.xml`
change requires a reinstall. `SHELL_MIN` stays per app, in its `assemble.mjs`.

### Adopting it in an app

1. `transit.config.json`: add `"use": ["tvshell"]` to the app entry; `node sync.mjs <app>`
   (or `--repo <worktree>`). Delete the app's own copies of the vendored files.
2. Add `client/src/app-config.json` + `app-config.ts` (above), `"resolveJsonModule": true`, and
   `import './app-config'` as the first import of `main.tsx`.
3. `client/shells/tizen/index.html`: classic scripts only, in this order:

   ```html
   <div id="app"></div>
   <script src="$WEBAPIS/webapis/webapis.js"></script>
   <!--BUNDLE-->
   <script src="boot.js"></script>
   ```

   (assemble replaces `<!--BUNDLE-->` with `window.__transitApp` / `window.__transitBundle`). The
   page must not load `app.js`/`app.css` itself: boot.js does.
4. `client/shells/tizen/assemble.mjs`, after the Vite library build and font extraction:

   ```js
   import { assembleShell, compatGuard, readAppConfig } from './assemble-shell.mjs'
   const SHELL_MIN = 1
   // copy config.xml + icon.png + app.js into appDir, extractFonts -> appDir/app.css, then:
   const shell = assembleShell({
     shellDir: here, appDir, tvDir: join(root, 'dist-tizen', 'tv'),
     app: readAppConfig(join(root, 'src', 'app-config.json')),
     jsBuf: readFileSync(jsSrc), cssBuf: Buffer.from(fonts.css, 'utf8'),
     shellMin: SHELL_MIN, jsForbidden: JS_FORBIDDEN,
   })
   // fail the build on [...appJsErrors, ...cssErrors, ...shell.errors]
   ```

   It copies boot.js, writes index.html and `dist-tizen/tv/{app.js, app.css, manifest.json}`
   (`{ version, built, shellMin, files: [{ name, size, sha256 }], fonts }`; version = first 12
   hex of sha256(js + "\n" + css), built = `SOURCE_DATE_EPOCH` or now) and returns
   `{ version, built, shellVersion, fonts, manifest, errors }` (errors: boot.js ES5 guard,
   `SHELL_MIN` above `SHELL_VERSION`). `package.json`:
   `"wgt": "npm run build:tizen && node shells/tizen/wgt.mjs"`.
5. Boot: call `markReady()` (shell.ts) once the first screen rendered, or a cached UI is rolled
   back after 10 s.
6. Update UI: the app's `ui/update.tsx`

   ```ts
   import { createUpdateUi } from './transit/src/shell/update'
   export const { UpdateHost, TvAppPanel, checkForUpdates } = createUpdateUi({
     useToast: () => useApp().toast,                       // a hook returning (text) => void
     useKeys: (h, active) => useKeys((a) => h(a), active), // h('back') is true when consumed
     pushScope: (el) => pushScope(el), popScope: (el) => popScope(el),
     focusFirst: () => focusFirst(), focusEl: (el) => focusEl(el),
   })
   ```

   Use wrappers (not the bare functions) when `app.tsx` imports this module back. Mount
   `<UpdateHost serverUrl={serverUrl || ''} hold={videoPlaying} />` once next to the toast, and
   `<TvAppPanel noServerText="..." />` in Settings (renders nothing outside the TV app). Markup:
   base.css `.dialog`, `.sheet-backdrop`, `.btn`, plus the app's `.sheet-layer`, `.panel`,
   `.panel-title`, `.setting`, `.setting-label`, `.setting-name`, `.setting-hint`,
   `.setting-control`, `.list-empty` (Terminal's Settings classes: copy them if missing).
7. Remote log: `installRemoteLog()` early in `main.tsx` (after the app-config import), then
   `configureRemoteLog(serverUrl | null, token, deviceName, isTizen)` whenever the connection
   changes; `rlog(tag, msg, level)` anywhere; `flushRemoteLog()` before leaving a heavy screen.
   On in a browser with `?debugLog=1` (remembered as `<storagePrefix>debugLog`).
8. Server (copy from Terminal, rename the namespace and JSON context):
   - `server/Terminal.Server/RemoteLog.cs`: `RemoteLog` (singleton,
     `AddSingleton(_ => new RemoteLog())`) + `MapRemoteLog()` on the authenticated group
     (`authed.MapRemoteLog()`); lines go to stdout as `tvlog ...` (at most 50 entries per POST,
     sizes capped). Its tests are in `Terminal.Server.Tests`. The auth filter must accept the
     app's `tokenHeader`.
   - Static files: serve `/tv/` with `Cache-Control: no-cache` and CORS `*` (the TV runs from
     `file://`), and keep `/tv` out of the SPA fallback (Terminal `Program.cs`: the
     `OnPrepareResponse` block and the fallback's `StartsWithSegments("/tv")`).
   - Dockerfile: the web stage runs `npm run transit:verify && npm run build && npm run build:tizen`;
     the final stage `COPY --from=web /src/client/dist-tizen/tv ./wwwroot/tv`.
9. README: a "Samsung TV" section from Terminal's template: **Install (first time)** (Developer
   Mode, `npm run wgt`, Apps2Samsung with a custom `.wgt` and its default certificate, connect),
   **Updates** (loader + bundled UI; "Update available" after a server deploy; Settings > TV app;
   reinstall only on "A new TV app is needed"), **Troubleshooting** (`docker logs <app> | grep
   tvlog`, rollback, Use bundled version), "not tried on a real TV yet". Plus the
   `client/shells/tizen/README.md` "Updates" section.
10. Checks: `npm run typecheck && npm test && npm run build && npm run build:tizen &&
    npm run transit:verify && npm run wgt`, `node ../transit-ui/sync.mjs <app> --check`.

Tests live here (`test/shell.test.mjs`, `remote-log.test.mjs`, `boot.test.mjs`,
`assemble-shell.test.mjs`, the `use` / `/` cases in `sync.test.mjs`); an app keeps a small test
pinning its `app-config.json` names (Terminal: `src/app-config.test.ts`).

## 10. Theming and surfaces (0.3.0; quiet surfaces 0.4.0)

### Per-app theme

Each `src/accents/<app>.css` (vendored as `src/accent.css`) is now a whole theme, not just an accent: it overrides the
neutrals (`--bg`, `--surface-1..3` with `-rgb` twins, `--line`, `--glass`, `--glass-strong`, `--text`, `--text-2`,
`--muted`) toward the app's dark palette colour, and adds `--accent-identity` and the secondary role
(`--secondary`, `--secondary-rgb`, `--on-secondary`), plus any semantic colour it changes (Terminal: success, danger;
Tube: danger). Values and contrast: `docs/palettes.md`. Rules for app CSS:

- Never hard-code a colour; use the tokens. Fixed colours with a meaning of their own (video black, subtitle white,
  reader paper colours) are named tokens at the top of the app's CSS.
- `--secondary` is a fill with `--on-secondary` text: base.css uses it for `.chip.is-current`, `.btn-secondary` and
  `.badge-secondary`. Line's Turf Green is only 3.14:1 on the background: never use `--secondary` as a text colour.
- Errors and destructive actions use `--danger`, never the accent (Tube's Molten Lava accent and rose danger are kept
  far apart on purpose).
- Tokens in `tokens.css`: `--surface-1-rgb..3-rgb`, `--on-success`, `--r-xl`, two-layer `--shadow-1..3`,
  `--nav-current` (0.4.0) and the legacy glass aliases below.

### Palette roles (0.3.1)

Every theme maps its four palette colours to roles (`docs/palettes.md`), so the scheme reads at a glance:

| Token | Use | Terminal | Tube | Line |
|---|---|---|---|---|
| `--secondary` (+ `--on-secondary`) | selected chips, `.btn-secondary` | Tea Green | Platinum | Turf Green |
| `--paper` (+ `--on-paper`) | light elements with dark text: the playing row, count badges, a paper title (`.badge-paper`) | Tea Green | Ivory Mist | Light Yellow |
| `--warm` (+ `-rgb`) | a deep second hue for small tints; never text, never a background wash (0.4.0) | Brown Red | Molten Lava | Turf Green |
| `--progress-fill` | `.progress-fill` (resume bars, read progress) and watched / read marks | Tea Green | the accent | Turf into Sea Green |
| `--nav-current` | the current nav item's icon, label and edge bar (4.5:1 on the nav) | Cerulean lightened (#5191ba) | the accent | the accent |
| `--bg-ambient`, `--nav-tint` | legacy (0.4.0): `none` in every theme, kept so app references stay valid | | | |

### Surfaces (0.4.0 "quiet")

0.3.x drew floating surfaces as acrylic glass (translucent fills, sheen, edge highlights, glows, a web-only blur in
`glass.web.css`). 0.4.0 makes every surface solid, on every engine, so the web and the TV look the same
(rules in `DESIGN.md`):

- Opaque `--bg` and `--surface-1..3`, a 1px `--line` edge, `--shadow-2` only on layers that float (sheets, dialogs,
  toasts, `.glass` panels and menus). No `backdrop-filter`, `blur(`, sheen, inset highlight, glow or gradient wash.
- The class names stay: `.glass` (surface-2 panel + shadow), `.glass-bar` (surface-1 bar with a top hairline;
  `.glass-bar-top`: bottom hairline), `.glass-pill` (surface-3 label), `.sheet` / `.dialog` / `.toast-body`
  (surface-1). `.glass-glow` is a no-op, `.bg-ambient` is flat `--bg`. `.dialog-danger` has a danger edge and top.
- The glass tokens are legacy aliases: `--glass-fill` = `--surface-2`, `--glass-fill-strong` = `--surface-3`,
  `--glass-fill-bar` = `--surface-1`, `--glass-edge` = `--line`, `--glass-shadow` = `--shadow-2`, `--glass-sheen`
  = `none`, `--glass-highlight` and `--glass-glow` = `transparent`; `--glass-blur` / `--glass-saturate` are gone.
  `--glass` and `--glass-strong` stay as low-alpha hover tints. Do not use the aliases in new CSS.
- Cards: no edge or sheen layers (`.card-box:before/:after` are gone); focus is the ring plus the scale.
- Nav: the current item is the gliding accent edge bar plus `--nav-current` on its icon and label; the phone bar
  marks it with a short bar on the top edge. The phone bar and drawer have a hairline, no heavy shadow.

**Drop the blur import.** `src/glass.web.css` is deleted. Re-syncing removes the vendored copy (sync deletes files
listed in the old `transit.json` that the new source set no longer has), so delete the import from `main.tsx`
(keep a `declare const __TIZEN__` only if something else still uses it):

```ts
// delete from client/src/main.tsx
if (!__TIZEN__) void import('./ui/transit/src/glass.web.css')
```

Also remove blurred art backdrops (`filter: blur()` copies of artwork) and `html.glass-off` toggles: nothing reads
them any more. `tools/lint-css.mjs` still rejects `backdrop-filter` outside `*.web.css`; no transit-ui file needs
the exemption.

**TV performance.** Plain fills, borders and at most one soft shadow per floating layer, animated only with opacity
and transform. A panel over video may take a darker fill (`html.tv .osd-panel { --glass-fill: ... }` still works).

## 11. Windows app chrome (0.3.3)

The Windows apps (Terminal, Tube, Line: `windows/<App>.Windows`) are frameless, like the Zen browser: no native title
bar, the caption buttons are drawn by the page. The window keeps the DWM shadow, the rounded Win11 corners, the resize
borders, Aero Snap (drag to the edges, Win+arrows) and the Snap Layouts flyout on the maximize button.

**Page side** (`src/WindowControls.tsx`, pure logic in `src/window-chrome.ts`). Render it once, last in the app
root, with the WebView2 bridge; the shell detection stays in the app (`platform.ts`):

```tsx
// platform.ts
export const webviewBridge = isWindowsApp ? (window as any).chrome.webview : null
// App
<WindowControls webview={webviewBridge} hidden={playerOrReaderFullscreen} />
```

It renders nothing without a bridge (browser, TV). With one it draws the pill (min, max / restore, close) at the top
right and reports the drag region: the top `--chrome-h` strip right of the rail (full width with the phone bar) plus
the rail's app-mark area, minus every visible element matching `INTERACTIVE` (buttons, links, fields, `[data-f]`,
`.no-drag`, `[data-no-drag]`, `.sheet-backdrop`) and minus the pill. So buttons near the top stay clickable without
reserving space; mark anything else that must stay clickable with `data-no-drag`. A toolbar at the top right should
clear the pill: pad it by `var(--chrome-w)` under `html.win-app` (Line: `html.win-app .header { padding-right:
var(--chrome-w) }`). The buttons are not focusable (no `data-f`): the d-pad model and the TV are unchanged.

**Protocol** (JSON over `chrome.webview`):

| direction | message | meaning |
|---|---|---|
| page -> host | `{type:'chrome', drag:[[x,y,w,h]...], min:[...], max:[...], close:[...]}` | physical px relative to the WebView2 (CSS px x devicePixelRatio, edges rounded on their own); `drag: []` hides it all |
| page -> host | `'window:min'`, `'window:max'`, `'window:close'` | button clicks that reached the page (no host overlay) |
| page -> host | `'window:hello'` | the controls mounted: send the state |
| host -> page | `'window-state:normal\|max\|fullscreen'` | restore vs maximize icon; fullscreen hides everything |
| host -> page | `'window-active:1\|0'` | `.is-inactive` dims the pill; `html.win-inactive` |
| host -> page | `'window-hover:min\|max\|close\|'`, `'window-press:...'` | the host's overlay takes the mouse over the buttons, so their hover / pressed looks come from these |

**Host side** (`windows/<App>.Windows/WindowChrome.cs`, the same file in each app; `app.manifest` declares Windows
10/11, which a layered child window needs). The WebView2 is a child HWND of another process covering the whole
client, so the form never sees `WM_NCHITTEST` over the page, and WebView2's own `app-region: drag` support covers
dragging only (no caption buttons, so no Snap Layouts). Instead:

- `WM_NCCALCSIZE` removes the caption only: the left / right / bottom frames stay non-client (native resize there),
  the client starts at the window's top; maximized, the top is inset by the frame thickness.
- A transparent child window (the overlay: `WS_EX_LAYERED | WS_EX_NOREDIRECTIONBITMAP`, never painted, the technique
  Windows Terminal uses for its drag bar) sits above the WebView2, clipped by `SetWindowRgn` to the page's rects plus
  a top resize strip. It answers `WM_NCHITTEST` (`HTCAPTION`, `HTMINBUTTON`, `HTMAXBUTTON`, `HTCLOSE`, `HTTOP*`) and
  forwards the non-client mouse messages to the form, so `DefWindowProc` drags, snaps, maximizes on double-click and
  shows the system menu. Button clicks never reach `DefWindowProc` (it would draw the classic buttons): the overlay
  posts `SC_MINIMIZE` / `SC_MAXIMIZE` / `SC_RESTORE` / `SC_CLOSE` (close goes through `FormClosing`, so Tube's
  close-to-tray still applies).
- Snap Layouts: the forwarded `WM_NCMOUSEMOVE` with `HTMAXBUTTON` starts the flyout in the form's `DefWindowProc`;
  the `WM_NCMOUSELEAVE` it then gets at once is swallowed while the overlay still has the mouse. Measured on
  Windows 11: `DwmExtendFrameIntoClientArea` must not be called, it stops the flyout (the kept frames already give
  the shadow and border).
- The host's own pages (connecting, the retry page) carry `WindowChrome.PageCaption(...)`: a draggable top bar with
  the same three buttons and messages, so a window with no server is still movable and closable.

## 12. PIN gate (0.5.0)

One sign-in for every transit app on a server: users with a 4-8 digit PIN in one shared `users.json`, a session
cookie per app origin, and a device key for the TV and Windows hosts. Off until the server has `TRANSIT_SECRET`, and
not required while there is no user, so an app adopting it keeps working unchanged until it is configured.

### Server (`server/TransitAuth.cs`, set `server`)

`"use": [..., "server"]` vendors it to `server/<App>.Server/Transit/TransitAuth.cs` (sync.mjs expands `{App}` in set
targets: the app key capitalised, or the app's `name`). One file, namespace `Transit`, Native AOT safe (its own
`TransitAuthJson` context; handlers are `RequestDelegate`s, so no request delegate generator or app JSON options are
involved). The Dockerfile's web stage must also copy it, because `transit:verify` checks it:
`COPY server/<App>.Server/Transit/ /src/server/<App>.Server/Transit/`.

```csharp
using Transit;
if (TransitAuth.RunCli(args)) return;               // first: the CLI below
var builder = WebApplication.CreateSlimBuilder(args);
builder.Services.AddTransitAuth(o => o.AppName = "Line");
var app = builder.Build();
app.UseCors(p => p.AllowAnyOrigin().AllowAnyMethod().WithTransitHeaders("X-Line-Profile")); // + the app's own headers
app.UseTransitAuth();                               // after UseCors, before static files and endpoints
app.MapTransitAuth();
// in a handler: TransitAuth.CurrentUser(ctx) -> "kai" | "device" | null; TransitAuth.JellyfinUser(ctx) (Terminal)
```

| Env | Meaning |
|---|---|
| `TRANSIT_SECRET` | HMAC key of the cookie and the media tokens. Unset: the gate is off (a warning at start), every request passes. The same value in every app, so a user stays the same everywhere (cookies are still per origin). |
| `TRANSIT_DEVICE_KEY` | The key the TV (`.wgt`) and Windows hosts send as `X-Transit-Device`. Unset: no devices. |
| `TRANSIT_USERS` | Default `/transit/users.json`: mount one volume into every app container (read-write). |

`TransitAuthOptions` (all optional): `AppName`, `ProtectPrefix` (`/api`: only it is gated; the SPA's static files stay
open and the SPA draws the gate), `OpenPaths` (`/healthz`, `/tv`, `/api/log`, `/api/auth/state`, `/api/auth/users`,
`/api/auth/login`; segment prefixes), `CookieName` (`transit_session`), `Secret`, `DeviceKey`, `UsersPath`,
`SessionMaxAge` (400 days), `MaxFailures` (5), `LockoutTime` (60 s), the sign-in limits below (0.6.1), `Iterations` (210 000), `MediaTokenLifetime` (12 h),
`Clock`, `PreviewPaths` (0.6.0: `/tv/preview.json`, `/tv/preview`; gated, device key also as `?k=`, see section 14).

API (the same in every app):

| Call | Open | Answer |
|---|---|---|
| `GET /api/auth/state` | yes | `{ required, signedIn, name?, device }` |
| `GET /api/auth/users` | yes | `[{ name }]` (the tiles) |
| `POST /api/auth/login {name, pin}` | yes | 204 + cookie; 401 wrong; 423 `{ retryAfter }` after 5 wrong PINs per (name, IP); 429 `{ retryAfter }` over the app's sign-in limit (0.6.1); 503 gate off |
| `POST /api/auth/logout` | no | 204, cookie cleared |
| `GET /api/auth/token` | no | `{ token, expires }` (unix s, 12 h): a media token for the caller (cookie or device header) |
| `GET/POST /api/auth/admin/users`, `PUT/DELETE /api/auth/admin/users/{name}` | no | body `{ name?, pin?, jellyfinUser? }`. Any signed-in user; anyone while there is no user (the first one); devices get 403 |

- Sign-in limits (0.6.1), all `TransitAuthOptions`: the app as a whole checks `LoginBurst` (10) PINs at once, then one per
  `LoginInterval` (1 s; zero = no rate limit); more get 429 with `Retry-After`, before any hashing. `LoginReserve` (5)
  of the burst is only for names in users.json. `MaxConcurrentHashes` (1) PINs are hashed at a time and no more than
  `LoginBurst` wait. A locked pair (423) uses none of it, and requests with a session, the device key or a media token
  never touch it. Wrong PINs are forgotten after `FailureMemory` (15 min), at most `MaxTrackedFailures` (2048) pairs
  are remembered, active lockouts always. The counters are in memory, per app and per process. The remote IP is the
  connection's: behind a proxy or NAT that hides it, all callers share one lockout per name.
- Bodies (0.6.1): above `MaxBodyBytes` (4096) every `/api/auth` call answers 413, chunked bodies included.
- users.json: `{ "users": [ { name, pinHash, salt, iterations, jellyfinUser?, version } ] }`, PBKDF2-SHA256, 16-byte
  salt, constant-time compares. Written atomically (temp file + replace) under a process lock and `users.json.lock`;
  re-read when its mtime or size changes, so a user added in one app shows in the others. An unreadable file keeps
  the last good copy, or with none fails closed (nobody signs in until it is fixed).
- Cookie `transit_session`: `base64url(name|version|issued).HMAC("session:" ...)`, HttpOnly, SameSite=Lax, Path=/,
  Max-Age 400 days, not Secure (LAN http). A PIN change or rename changes the user's `version`, which ends their
  sessions and media tokens; editing yourself returns a fresh cookie.
- Media token: `base64url(name|version|expiry).HMAC("media:" ...)` (a device token is signed with the device key in
  its label, so a new key ends them). Accepted as `?tt=` only on GET/HEAD under `/api`, never under `/api/auth`.
- CORS: `WithTransitHeaders(...)` allows `X-Transit-Device`, `Content-Type`, `Range` plus the app's own headers (Line's
  `AllowAnyHeader()` already does). Preflights pass without auth; a 401 still carries the CORS headers.
- CLI (no secret needed): `printf '1234\n' | docker exec -i <app> /app/<server> --transit-set-pin kai
  [--jellyfin-user alex]` (creates or updates; the PIN is read from stdin), `--transit-delete-user <name>`,
  `--transit-list-users`. Bootstrap the first user this way or from Settings > Users while there is none.
- Tests: `npm run test:server` (`dotnet test server/tests`) builds the file with the Web SDK's usings, warnings as
  errors and the trim / AOT analyzers.

### Client (`src/auth/`)

```tsx
import { AuthGate } from './ui/transit/src/auth/gate'
import { deviceKey } from './ui/transit/src/shell/shell'
import './ui/transit/src/auth/auth.css'
<AuthGate base={serverUrl} deviceKey={deviceKey()} appName="Route" glyph="brand-route"><App /></AuthGate>
```

- `useAuthGate(base, { deviceKey })` -> `{ view: 'loading' | 'open' | 'gate', state, client, recheck }`: the app shows
  when the gate is not required, the user is signed in or the request is a device; a failed state request opens the
  app (its own offline / connect screen). `notifyUnauthorized()` (call it from the API layer on any 401) re-checks.
- `PinGate` (full screen; `client`, `onSignedIn`, `appName`, `glyph`): user tiles, then the keypad. Touch (up to 8 x 6.4rem
  keys in a 3 x 4 grid that narrows instead of wrapping, 0.5.2), keyboard digits / Backspace / Enter / Escape, TV
  remote digits, arrows (nearest key) and Back; one user is picked at once, the last one is remembered (`transit.lastUser`); 8 digits send at once, shorter on OK; a wrong PIN
  shakes the dots; 423 shows a countdown; 429 shows the server's message and keeps the digits. Its keydown listener (window, capture) keeps handled keys from the app.
- `createAuthUi(deps)` -> `{ AccountPanel, UsersPanel }` for Settings (deps as `createUpdateUi`; the same object
  works): `<AccountPanel client />` (who, Sign out; a device shows "This device"), `<UsersPanel client jellyfin? />`
  (add with name + PIN twice + optional Jellyfin user, change PIN, delete with a confirm; 403 on a device and 503 with
  the gate off show a note). Markup: the Settings classes of section 9 plus `.dialog`, `.field`.
- `auth.ts`: `createAuthClient(base, deviceKey?)` (`state`, `users`, `login`, `logout`, `adminUsers`, `addUser`,
  `updateUser`, `deleteUser`; throws `AuthError { status, retryAfter }`), `authHeaders(key)` and
  `authCredentials(key)` for the app's own fetches, `fetchMediaToken`, `keepMediaToken(base, key, onToken)` (renews at
  75% of the lifetime), `withMediaToken(url, token)`.
- The app's API layer: every request gets `headers: authHeaders(deviceKey())` and
  `credentials: authCredentials(deviceKey())` (`include` on the web; `omit` with a device key: the TV runs from
  file:// and the servers answer CORS with `*`, which a credentialed request may not use), and calls
  `notifyUnauthorized()` on a 401.
- **Media on the TV**: `<img>`, `<video>`, `<audio>` and CSS backgrounds send no header, and file:// keeps no cookie.
  Installed TV clients run `keepMediaToken(serverUrl, deviceKey(), setToken)` and pass every media URL of their server
  through `withMediaToken(url, token)`. On the web nothing changes (same-origin cookie).

### TV: the device key (SHELL_VERSION 2)

The key must not be in the public `/tv/` bundle, so it lives only in the packaged app: `assembleShell()` writes
`transit-device.js` (`window.__TRANSIT_DEVICE__ = "<key>"` from `TRANSIT_DEVICE_KEY`, else `null`) into `appDir`, and
`index.html`'s `<!--BUNDLE-->` now also loads it before boot.js, so the bundled and the cached UI both see it.
`wgt.mjs` writes `TRANSIT_DEVICE_KEY` from its own environment into the package when set and says so when the package
has no key. Build: `TRANSIT_DEVICE_KEY=<key> npm run wgt` (the same key as the servers). Do not commit `dist-tizen`.
`deviceKey()` (shell.ts) reads it; null on the web and on an older install. `SHELL_VERSION` is 2 (index.html changed):
**a one-time reinstall of each TV app** is needed for the key. Once an app's server has the gate on, raise its
`SHELL_MIN` to 2 so an old install is told "A new TV app is needed" instead of failing on 401s.

### Windows hosts

The Windows apps are thin WebView2 hosts of the server page (same origin: the cookie works), but they should be
trusted like the TV. In each host (not in transit-ui), read `deviceKey` from `<app>.json` and add the header to every
request to the server origin:

```csharp
web.CoreWebView2.AddWebResourceRequestedFilter(serverOrigin + "/*", CoreWebView2WebResourceContext.All);
web.CoreWebView2.WebResourceRequested += (_, e) =>
{
    if (!string.IsNullOrEmpty(config.DeviceKey)) e.Request.Headers.SetHeader("X-Transit-Device", config.DeviceKey);
};
```

This covers fetches and media alike, so the Windows app needs no media token.

## 13. Pull-to-refresh (0.5.2)

Pull a page down from its top on a touch screen (phone, tablet, a Windows touchscreen) to reload it. Touch events
only: a mouse never starts it, and on `html.tv` it does nothing (keep a visible refresh action for the TV and the
mouse). Files: `src/pull-refresh.ts` (framework-free), `src/use-pull-refresh.ts` (Preact hook); the indicator's CSS
(`.pull-refresh`) is in `base.css`, so there is no extra stylesheet to import.

```tsx
import { useRef } from 'preact/hooks'
import { usePullRefresh } from './ui/transit/src/use-pull-refresh'

function Library() {
  const page = useRef<HTMLDivElement>(null)
  usePullRefresh(page, () => reloadLibrary())        // return the promise: the spinner runs until it settles
  return <div class="page" data-vscroll="" ref={page}>...</div>
}
```

- `usePullRefresh(ref, onRefresh, { threshold?, enabled? })`: `ref` is the screen's own vertical scroller (the
  `.page[data-vscroll]` element that actually scrolls). `onRefresh` may return a promise; the latest function is
  used without re-attaching. `enabled: false` pauses it (e.g. while a sheet or the player is open over the page).
- Without Preact: `const detach = attachPullRefresh(el, onRefresh, { threshold?, enabled?: () => boolean })`.
- A pull starts only when the scroller, and any scroller between it and the finger, is at scrollTop 0, and the finger
  moves down more than 1.2x as far as sideways past an 8px slop: taps, scrolls and swipes in `[data-hscroll]` rows are
  untouched. Inputs, textareas, selects and anything inside `[data-no-pull]` never start one (mark a draggable
  slider or a seek bar near the top with it).
- Release past 64px of indicator travel (about 90px of finger travel; the rubber band eases to 128px) refreshes; the
  chip holds at 56px and spins at least 450ms. A second pull while one runs is ignored.
- While attached the scroller gets `overscroll-behavior-y: contain` (the browser's own pull-to-refresh and scroll
  chaining stay off); detaching restores it. touchmove is the only non-passive listener and calls preventDefault
  only during a pull. Motion is transform / opacity; `prefers-reduced-motion` drops the spin and settle transition.
- The chip (`.pull-refresh`, `aria-hidden`) is appended to `<body>` and placed at the scroller's top centre at the
  start of each pull, so it works whatever the scroller's position or the app's header.
- Data that came from the network should also be reloadable without a gesture on the TV and with a mouse (a refresh
  button or the screen's own reload on focus).

## 14. Smart Hub Preview (0.6.0)

Tiles on the Samsung TV home bar when the app's icon has focus (like Netflix's "continue watching"). Public preview
mode: no service on the TV; the TV fetches a JSON from the URL in the `.wgt`'s `config.xml` about every 10 minutes.
A tile click starts the app (or resumes it) with that tile's `action_data`. Pieces: `server/TransitPreview.cs` (set
`server`), the preview paths of `TransitAuth`, `tizen/assemble-shell.mjs` / `wgt.mjs` (config.xml) and `tizen/boot.js`
+ `src/shell/shell.ts` (the click). **Real-TV unknown:** Samsung documents Smart Hub Preview for 2016-2021 TVs; whether
a sideloaded (Apps2Samsung / developer mode) install shows the tiles is unverified, so check one TV before relying on it.

### Server: the endpoint (`server/TransitPreview.cs`)

```csharp
using Transit;
app.MapTransitPreview(async ctx =>                  // GET /tv/preview.json, application/json, no-store
{
    var p = new TransitPreviewBuilder().Section("Continue watching");
    foreach (var item in await resume.Items(ctx.RequestAborted))
        p.Tile(item.Name,
            TransitPreview.Url(ctx, "/tv/preview/img/" + item.Id + ".jpg"),   // absolute, carries the request's ?k=
            TransitPreviewBuilder.Action("play", item.Id),                     // {"a":"play","id":"..."}
            subtitle: item.Episode, ratio: TransitPreviewRatio.Wide, playable: true);
    p.Section("Next up");
    // ...
    return p.Build(DateTimeOffset.UtcNow);          // expires in 1 day (pass a lifetime; clamped to 1 min..7 days)
});
app.MapGet("/tv/preview/img/{id}", ...);            // the images (see below), also covered by the gate rules
```

- `TransitPreviewBuilder`: `Section(title)` then `Tile(title, imageUrl, actionData, subtitle?, ratio = "16by9",
  playable = false)` -> `bool`. A tile is refused (false) past **40 tiles in all** (`MaxTiles`, `Full`, `Count`), for a
  duplicate `action_data`, an empty title or action, or an image URL that is not absolute http(s); an unknown ratio
  throws. Positions follow the order added; empty sections are left out. `Build(now, lifetime?)` -> `TransitPreview`
  (`Sections`, `Expires` unix s; `ToJson()`, `FromJson()`, `Empty(now)` for "no tiles" (the TV then shows its default)).
- JSON (Samsung's names): `{ "sections": [ { "title", "position", "tiles": [ { "title", "subtitle"?, "image_url",
  "image_ratio", "action_data", "is_playable", "position" } ] } ], "expires" }`, source-generated
  (`TransitPreviewJson`), Native AOT safe like `TransitAuth.cs`.
- `MapTransitPreview(path?, build)`: default path `TransitPreviewDefaults.Path` (`/tv/preview.json`); a custom path is
  added to the gate's `PreviewPaths`. Keep the handler fast and never throwing (the TV just keeps the last tiles on an
  error): catch upstream failures and return `TransitPreview.Empty(now)` or what you have.
- **action_data convention**: compact JSON `{"a":"<action>","id":"<item>",...}` via `TransitPreviewBuilder.Action(a,
  id?, ("t", "90"), ...)` (extra fields are strings). Unique per preview, short (Samsung passes it as a string), and
  stable for the same item so a later click still means something when the TV shows slightly old tiles. Actions in use:
  `play` (start or resume the item), `open` (its detail page); add an app's own as needed.

### Server: auth (`TransitAuth`, PIN gate on)

The TV's preview fetcher cannot send `X-Transit-Device` and has no cookie, so the `.wgt` puts the device key in the URL
(`?k=`). `TransitAuthOptions.PreviewPaths` (default `/tv/preview.json` and `/tv/preview/...`, segment prefixes) are:

- gated like `/api` (with users the request needs a cookie, the device header or `k`) even though `/tv` is open;
- the only paths where `?k=<TRANSIT_DEVICE_KEY>` counts (`TransitAuth.PreviewKeyQuery`, GET/HEAD only, constant-time
  compare via `DeviceKeyMatches`); such a request is the device (`CurrentUser` = `"device"`). Elsewhere `k` is ignored.

So serve the images under `/tv/preview/` (or add their prefix to `PreviewPaths`) and build their URLs with
`TransitPreview.Url(ctx, path)`, which makes them absolute on the host the TV used and copies the request's `k`. With the
gate off or no users the paths are open. The key appears in access logs that print query strings: keep the
`Microsoft.AspNetCore` log level at Warning and treat the URL like the `.wgt` itself (LAN only).

### Images

PNG or JPG, at most **360 KB**, **250-360 px tall**, by ratio (`TransitPreviewRatio.MinSize` / `MaxSize`): `16by9`
444x250..640x360, `4by3` 333x250..480x360, `1by1` 250x250..360x360, `2by3` 167x250..240x360. No resizing helper here:
ask the upstream for the size, e.g. Jellyfin `/Items/{id}/Images/Backdrop?fillWidth=640&fillHeight=360&quality=80`
(Primary for `2by3` posters: `fillWidth=240&fillHeight=360`), YouTube `hqdefault` (480x360: `4by3`; `mqdefault` at
320x180 is too small), and proxy it from `/tv/preview/img/...` with a cache header. Check the byte size of PNGs.

### TV: config.xml (build with `TRANSIT_PREVIEW_URL`)

`assembleShell()` reads `TRANSIT_PREVIEW_URL` (the full endpoint URL the TV can reach, e.g.
`http://192.168.0.223:7335/tv/preview.json`) and, when set, adds to the `config.xml` the app copied into `appDir`:

```xml
<!-- transit-ui: Smart Hub Preview -->
<tizen:metadata key="http://samsung.com/tv/metadata/use.preview" value="endpoint_URL=http://192.168.0.223:7335/tv/preview.json?k=<key>"/>
<tizen:app-control>
  <tizen:src name="index.html" reload="disable"/>
  <tizen:operation name="http://samsung.com/appcontrol/operation/eden_resume"/>
</tizen:app-control>
<!-- /transit-ui: Smart Hub Preview -->
```

`?k=` is the URL-encoded `TRANSIT_DEVICE_KEY` when one is set. Unset: `config.xml` is unchanged (no preview). The result
has `preview` (the endpoint written, or null); a bad URL or a missing `config.xml` is in `errors`. `wgt.mjs` does the
same at package time when `TRANSIT_PREVIEW_URL` is set there (with the package's device key), replacing the block, and
prints the endpoint with the key masked. Build: `TRANSIT_DEVICE_KEY=<key> TRANSIT_PREVIEW_URL=http://<host>:<port>/tv/preview.json npm run wgt`.
Helpers: `previewEndpoint(url, key)`, `previewConfig(configXml, endpoint | null)` (assemble-shell.mjs), `withPreview(entries,
url)`, `deviceKeyOf(script)` (wgt.mjs). The block is in the packaged app only (never the `/tv/` bundle).

### TV: the click (SHELL_VERSION 3)

A click launches the app, or (reload disabled) resumes it and fires `appcontrol` on the window, with an app control
whose data key `PAYLOAD` has `value[0]` = `{"values":"<action_data>"}`. boot.js reads it at start
(`tizen.application.getCurrentApplication().getRequestedAppControl()`) and on every `appcontrol` event, unwraps
`values` and keeps it pending until the UI takes it. Loader API: `__transitShell.deepLink()` (the pending one,
consumed, or null) and `__transitShell.onDeepLink(cb)` (a pending one at once, then each click; returns unsubscribe).
Without `tizen` (web) nothing happens. In the UI, use the typed helpers (no-ops on the web and on older shells):

```tsx
import { onDeepLink, parseDeepLink } from './ui/transit/src/shell/shell'

useEffect(() => onDeepLink((data) => {
  const link = parseDeepLink(data)                  // { a, id?, ... } or null
  if (!link) return
  if (link.a === 'play' && link.id) openPlayer(link.id)
  else if (link.a === 'open' && link.id) openItem(link.id)
}), [])                                             // register once the router / player can take it (after the gate)
```

- `onDeepLink(cb)` -> unsubscribe; `takeDeepLink()` -> the pending one or null; `parseDeepLink(data)` for the
  `{"a","id"}` convention (null for anything else). `ShellInfo` has optional `deepLink?` / `onDeepLink?`.
- Register after the PIN gate opens (inside the app), so the launching click waits pending until the app can act on it.
- `SHELL_VERSION` is 3 (config.xml and the loader API changed): **each TV needs a one-time `.wgt` reinstall**, built
  with `TRANSIT_PREVIEW_URL` (and the device key). Raise an app's `SHELL_MIN` to 3 only when its UI needs the click;
  the helpers are no-ops on shell 2, so the UI itself runs on both.

### Per app

1. Re-sync (`node ../transit-ui/sync.mjs <app>`): `TransitPreview.cs` lands next to `TransitAuth.cs`.
2. Server: `MapTransitPreview(...)` with the app's sections (Terminal: Jellyfin resume + next up; Tube: recent
   playlists / mixes; Line: continue reading; Route: recent files), images under `/tv/preview/img/`, sized as above.
3. UI: `onDeepLink` + `parseDeepLink`, mapping the app's actions.
4. Build the `.wgt` with `TRANSIT_PREVIEW_URL=http://<server LAN address>:<port>/tv/preview.json` and
   `TRANSIT_DEVICE_KEY`, reinstall on each TV, then check the tiles appear (allow ~10 minutes) and a click opens the item.
