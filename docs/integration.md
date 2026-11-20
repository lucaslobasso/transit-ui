# Shell nav + focus-shell: wiring each app

How Terminal, Station and Line adopt `src/nav.css`, `src/Nav.tsx` and `src/focus-shell.ts`
(phase 1 units T1 / S1 / L1). Line numbers point at each repo's `main` as of 2026-11-20.
After `node ../transit-ui/sync.mjs <app>` the files sit at `client/src/ui/transit/src/`.

## 1. What the shared pieces do

| Piece | Role |
|---|---|
| `nav.css` | Rail at >=900px and always on `html.tv` (fixed left, `--rail-w` 8rem); bottom bar below 900px when not TV (fixed bottom, `--tabbar-h` 5rem plus the safe area). Sets `--nav-offset-left` / `--nav-offset-bottom` on `.app-shell`. Content helpers: `.app-main` (padded flow), `.app-stage` (fixed box for absolutely positioned screens), `.nav-bleed` (a child that runs under the rail). `.app-shell.nav-off` hides the nav and zeroes the offsets. |
| `Nav.tsx` | `<Nav brand items footerItems current onSelect variant />`. Renders `<nav class="nav" data-f-shell data-f-group="nav">` with `<button class="nav-item" data-f data-fk="nav-<id>" tabIndex={-1} aria-current>` items. |
| `focus-shell.ts` | Pure helpers each app's own `focus.ts` calls: shell candidates (a), group entry (b), return to the content (c). `shellMove()` does all three. |

### Nav API

```ts
interface NavItem {
  id: string; label: string; icon: IconName
  badge?: number | boolean   // count (99+), or true for a dot
  hidden?: boolean           // not rendered (Line's Books when disabled)
  only?: 'rail' | 'bar'      // one layout only (Terminal's libraries vs one "Library")
  entry?: boolean            // focus enters the nav here instead of on the current item
}
<Nav
  brand={{ name: 'Terminal', markSvg }}   // markSvg: appicons/<app>/mark.svg text (currentColor)
  items={ITEMS} footerItems={FOOT}        // footer: pinned to the rail bottom; last on the bar
  current={tabOf(stack[0].route)}         // ROOT of the route stack, never the top
  onSelect={(id, { reselect }) => ...}    // reselect: the current tab chosen again
  variant="cinematic"                     // Terminal only
/>
```

Bar rule: at most 6 items visible on the bar (`items` + `footerItems`, minus `only: 'rail'`).
Nav warns in dev when there are more. Labels are one line with ellipsis; keep them short
(monospace): "Playing", not "Now playing".

`markSvg`: import the synced asset as text, e.g. `import markSvg from '/mark.svg?raw'` (Vite),
or inline the string. It is trusted build-time markup.

### Behaviour every app implements in `onSelect`

- `reselect === true`: scroll the tab's root screen to the top and pop anything above the root
  (`apply([s[0]])`). Never remount the root (same `key`), so filters and scroll state of the
  other tabs survive.
- Otherwise switch tabs with a history **replace**, not a push: tabs are not a back stack. Back
  from a tab root goes to the first tab (Line already does this, `app.tsx:347-356`), then exits.
- `current` comes from `tabOf(stack[0].route)` so the tab stays lit on pages opened from it
  (fixes Station's highlight going dark on album/artist pages, `station app.tsx:269`).

### focus-shell API

```ts
isBaseScope(scope)                 // scope has data-f-base (ScreenFrame root / Station app root)
inReach(el, scope, base)           // scope.contains(el) || (base && el is inside [data-f-shell])
inShell(el)                        // el is inside [data-f-shell]
shellCandidates(scope, base, root?)// visible [data-f] in scope (+ shell items when base)
groupEntry(group)                  // [data-f-entry] || [aria-current] (not "false") || null
entryTarget(from, candidate)       // candidate, or its group's entry when entering the group
moveTargets(from, candidates, dir) // {el, box}[]: a group outside `from` is one target with the
                                   // group's box, only when it lies wholly on the dir side
rememberMainFocus(el)              // remember the last content element (group items ignored)
returnTarget(from, dir, scope?)    // leaving the group toward the remembered element -> it
shellMove(from, dir, scope, base, pickNext, root?)  // all of the above -> element or null
```

Rules in practice: from anywhere in the content, Left (rail) or Down (bar) enters the nav on
the current tab, even where no nav item is level with the focus; Up/Down along the content
never slide into a side rail; Right out of the rail (Up out of the bar) returns to the element
that had focus before; sheets/dialogs (scopes without `data-f-base`) still trap focus.

## 2. The focus.ts patch (same in all three apps)

Each app keeps its own `focus.ts` (they differ: Station's `reveal` lacks the near-top rule).
Patch these functions (Terminal/Line lines; Station in brackets):

```ts
import { inReach, isBaseScope, rememberMainFocus, shellMove } from './transit/src/focus-shell'

// focused()  terminal/line focus.ts:81-87 [station :81-87]
export function focused(): HTMLElement | null {
  const scope = currentScope()
  const a = document.activeElement as HTMLElement | null
  if (!scope || !a || a === document.body) return null
  const holder = a.hasAttribute('data-f') ? a : (a.closest('[data-f]') as HTMLElement | null)
  return holder && inReach(holder, scope, isBaseScope(scope)) ? holder : null
}

// focusEl()  terminal/line :116-121 [station :109-114]
export function focusEl(el: HTMLElement | null): boolean {
  if (!el) return false
  el.focus()
  reveal(el)
  rememberMainFocus(el)
  return true
}

// move()  terminal/line :144-153 [station :137-146]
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
// in the focusin listener (terminal app.tsx:264-268, station :116-120, line :203-207):
if (holder) { last.current = holder; rememberMainFocus(holder) }
// on activation (terminal :272-276, line :211-217): a tab switch made from the rail keeps
// focus on the rail, so only restore / ensure focus when the nav does not hold it:
pushScope(el)
if (!inShell(document.activeElement as HTMLElement | null)) {
  if (!(last.current && el.contains(last.current) && focusEl(last.current))) ensureFocus()
}
```

(Station has no per-screen scope; see its section.)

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
    `bottom: calc(var(--nav-offset-bottom) + var(--s6))`;
  - fixed player bars (Station, a Terminal mini player): `left: var(--nav-offset-left);
    bottom: var(--nav-offset-bottom); z-index: var(--z-player)`; then add the player bar's
    height to the content's bottom padding.
- Full-screen routes (Terminal `player`/`trailer`, Line `reader`/`book`) set `.nav-off` on
  `.app-shell` while on top: the nav hides and both offsets become 0.
- z-scale (tokens): rail/bar `--z-rail` 10, sticky headers 20, player bar 30, sheets 40,
  dialogs 50, toasts 60. Screens stay at `z-index: auto`.
- The rail/bar layout is pure CSS (900px and `html.tv`), so `html.tv` must be set on Tizen
  **before first paint** and never clobbered: use `classList`, never `className =`.

### Root sizing replacement

tokens.css owns `html { font-size }`: `calc(100vw / 120)` at >=1280px and on `html.tv`, else
`calc(11.5px - 0.0651vw)` (continuous, no jumps). Delete each app's own rules:

- Terminal `styles.css:68-80` (`/120`, `/90`, `/60`, `/34` steps). Its `--pad`, `--poster-w`
  overrides at 900/560 stay but move to the 899.98px / 599.98px queries.
- Station `styles.css:16-17` (`/120`, then a fixed 10px under 1200px).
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
  <Nav brand={{ name: 'Terminal', markSvg }} variant="cinematic" items={ITEMS} footerItems={FOOT}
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

## 5. Station (`station/client/src/ui/`)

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
// Root of the stack decides. Station's tab() keeps [home, section], so the section is entry 1:
function tabOf(stack: Entry[]): string {
  const r = (stack[1] || stack[0]).route
  return r.name === 'search' || r.name === 'now' || r.name === 'settings' ? r.name : 'home'
}
<div class="app app-shell" ref={root} data-f-base="">
  <Nav brand={{ name: 'Station', markSvg }} items={ITEMS} footerItems={FOOT}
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
   `classList.add('tv')` on Tizen.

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
  <Nav brand={{ name: 'Line', markSvg }} items={ITEMS} footerItems={FOOT}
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

## 7. Checklist per app

- [ ] `nav.css` loaded after `base.css`, before the app's own styles.
- [ ] `.app-shell` wraps nav, stage, toast, player bar, sheets.
- [ ] `current = tabOf(root)`, reselect pops/scrolls without remount, tab switches replace history.
- [ ] `focus.ts` patched (`focused`, `focusEl`, `move`), ScreenFrame root has `data-f-base`.
- [ ] Old root `font-size` rules removed; `html.tv` set on Tizen with `classList`.
- [ ] Full-screen routes set `.nav-off`.
- [ ] Screenshots at 375x812, 820x1180, 1440x900, 1920x1080 + `html.tv` (rail, bar, focus on a
      nav item, Left from content, Right back).
