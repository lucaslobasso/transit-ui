// Tests for src/focus-shell.ts on a tiny fake DOM (geometry objects, no jsdom).
// Node >= 22.18 runs the .ts import directly (type stripping).
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  beyond, closestWith, entryTarget, forgetMainFocus, groupEntry, inReach, inShell, isBaseScope, keepInGroup,
  lastMainFocus, moveTargets, rememberMainFocus, returnTarget, shellCandidates, shellMove, trackGroupFocus,
} from '../src/focus-shell.ts'

// ---- fake DOM ------------------------------------------------------------------------------
class El {
  constructor(name, attrs = {}, box = null) {
    this.name = name
    this.attrs = { ...attrs }
    this.box = box
    this.children = []
    this.parentElement = null
    this.shown = true
  }
  add(...kids) {
    for (const k of kids) { k.parentElement = this; this.children.push(k) }
    return this
  }
  hasAttribute(a) { return Object.prototype.hasOwnProperty.call(this.attrs, a) }
  getAttribute(a) { return this.hasAttribute(a) ? this.attrs[a] : null }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n.name === 'document' }
  get displayed() { let n = this; while (n) { if (!n.shown) return false; n = n.parentElement } return true }
  get offsetWidth() { return this.displayed && this.box ? this.box.right - this.box.left : 0 }
  get offsetHeight() { return this.displayed && this.box ? this.box.bottom - this.box.top : 0 }
  getBoundingClientRect() { return this.box || { left: 0, top: 0, right: 0, bottom: 0 } }
  contains(o) { for (let n = o; n; n = n.parentElement) if (n === this) return true; return false }
  querySelectorAll(sel) {
    const m = /^\[([\w-]+)\]$/.exec(sel)
    if (!m) throw new Error('fake DOM supports [attr] only, got ' + sel)
    const out = []
    const walk = (n) => { for (const c of n.children) { if (c.hasAttribute(m[1])) out.push(c); walk(c) } }
    walk(this)
    return out
  }
  remove() { const p = this.parentElement; p.children.splice(p.children.indexOf(this), 1); this.parentElement = null }
}
const b = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h })
const f = (name, box, extra = {}) => new El(name, { 'data-f': '', ...extra }, box)

// Terminal's pickNext (the real scorer every app uses).
function pickNext(from, boxes, dir) {
  const horizontal = dir === 'left' || dir === 'right'
  const fromMid = horizontal ? (from.left + from.right) / 2 : (from.top + from.bottom) / 2
  let best = -1, bestScore = Infinity
  for (let i = 0; i < boxes.length; i++) {
    const bx = boxes[i]
    const mid = horizontal ? (bx.left + bx.right) / 2 : (bx.top + bx.bottom) / 2
    const ahead = dir === 'right' || dir === 'down' ? mid > fromMid + 1 : mid < fromMid - 1
    if (!ahead) continue
    let along
    if (dir === 'right') along = bx.left - from.right
    else if (dir === 'left') along = from.left - bx.right
    else if (dir === 'down') along = bx.top - from.bottom
    else along = from.top - bx.bottom
    if (along < 0) along = 0
    let across
    if (horizontal) across = Math.max(0, bx.top - from.bottom, from.top - bx.bottom)
    else across = Math.max(0, bx.left - from.right, from.left - bx.right)
    if (horizontal && across > 0) continue
    const align = horizontal ? Math.abs(bx.top - from.top) : Math.abs(bx.left - from.left)
    const score = along * 10 + across * 30 + align
    if (score < bestScore) { bestScore = score; best = i }
  }
  return best
}

// A 1200x800 page: rail 0..100 wide (home, search, current=library, settings at the bottom),
// a screen to its right with a 2x3 grid of cards, and a sheet overlay.
function page() {
  const doc = new El('document', {}, b(0, 0, 1200, 800))
  const navItems = {
    home: f('home', b(10, 100, 80, 60)),
    library: f('library', b(10, 170, 80, 60), { 'aria-current': 'page' }),
    search: f('search', b(10, 240, 80, 60)),
    settings: f('settings', b(10, 720, 80, 60)),
  }
  const nav = new El('nav', { 'data-f-shell': '', 'data-f-group': 'nav' }, b(0, 0, 100, 800))
  nav.add(navItems.home, navItems.library, navItems.search, navItems.settings)
  const screen = new El('screen', { 'data-f-base': '' }, b(100, 0, 1100, 800))
  const cards = []
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) cards.push(f('card' + r + c, b(140 + c * 200, 380 + r * 200, 160, 160)))
  screen.add(...cards)
  const sheet = new El('sheet', {}, b(700, 0, 500, 800))
  const sheetItems = [f('s0', b(740, 100, 400, 60)), f('s1', b(740, 180, 400, 60))]
  sheet.add(...sheetItems)
  doc.add(nav, screen, sheet)
  return { doc, nav, navItems, screen, cards, sheet, sheetItems }
}

beforeEach(() => forgetMainFocus())

// ---- helpers -----------------------------------------------------------------------------
test('beyond: wholly on the given side, 1px tolerance', () => {
  const a = b(100, 100, 100, 100)
  assert.equal(beyond(a, b(0, 0, 100, 800), 'left'), true)
  assert.equal(beyond(a, b(0, 0, 101.5, 800), 'left'), false)
  assert.equal(beyond(a, b(300, 0, 10, 10), 'right'), true)
  assert.equal(beyond(a, b(0, 0, 50, 99), 'up'), true)
  assert.equal(beyond(a, b(0, 250, 50, 99), 'down'), true)
  assert.equal(beyond(a, b(0, 150, 50, 99), 'down'), false)
})

test('closestWith walks up to the attribute holder', () => {
  const { nav, navItems } = page()
  assert.equal(closestWith(navItems.home, 'data-f-group'), nav)
  assert.equal(closestWith(navItems.home, 'data-nope'), null)
})

test('isBaseScope reads data-f-base', () => {
  const { screen, sheet } = page()
  assert.equal(isBaseScope(screen), true)
  assert.equal(isBaseScope(sheet), false)
  assert.equal(isBaseScope(null), false)
})

// ---- (a) shell candidates ---------------------------------------------------------------------
test('shellCandidates adds the shell items to a base scope only', () => {
  const { doc, screen, sheet, cards, navItems, sheetItems } = page()
  const base = shellCandidates(screen, true, doc)
  assert.equal(base.length, cards.length + 4)
  assert.ok(base.includes(navItems.settings))
  const overlay = shellCandidates(sheet, false, doc)
  assert.deepEqual(overlay, sheetItems)
})

test('shellCandidates skips hidden items and a shell inside the scope', () => {
  const { doc, nav, navItems, screen } = page()
  navItems.search.shown = false
  assert.equal(shellCandidates(screen, true, doc).includes(navItems.search), false)
  // Tube: one app scope that contains the nav: counted once.
  const app = new El('app', { 'data-f-base': '' }, b(0, 0, 1200, 800))
  nav.remove(); screen.remove()
  app.add(nav, screen)
  doc.add(app)
  const all = shellCandidates(app, true, doc)
  assert.equal(all.length, new Set(all).size)
  assert.equal(all.filter((e) => e === navItems.home).length, 1)
})

test('inReach accepts shell items only in a base scope', () => {
  const { screen, sheet, navItems, cards } = page()
  assert.equal(inShell(navItems.home), true)
  assert.equal(inShell(cards[0]), false)
  assert.equal(inShell(null), false)
  assert.equal(inReach(cards[0], screen, true), true)
  assert.equal(inReach(navItems.home, screen, true), true)
  assert.equal(inReach(navItems.home, sheet, false), false)
})

// ---- (b) group entry --------------------------------------------------------------------------
test('groupEntry prefers data-f-entry, then aria-current', () => {
  const { nav, navItems } = page()
  assert.equal(groupEntry(nav), navItems.library)
  navItems.search.attrs['data-f-entry'] = ''
  assert.equal(groupEntry(nav), navItems.search)
  delete navItems.search.attrs['data-f-entry']
  navItems.library.attrs['aria-current'] = 'false'
  assert.equal(groupEntry(nav), null)
})

test('entryTarget redirects into a group from outside, not within it', () => {
  const { navItems, cards } = page()
  assert.equal(entryTarget(cards[0], navItems.home), navItems.library)
  assert.equal(entryTarget(navItems.search, navItems.home), navItems.home)
  assert.equal(entryTarget(cards[0], cards[1]), cards[1])
})

test('Left from the first column enters the rail on the current tab', () => {
  const { doc, screen, cards, navItems } = page()
  // Row 0 sits at y 380..540: no rail item is level with it, yet the rail is reached.
  assert.equal(shellMove(cards[0], 'left', screen, true, pickNext, doc), navItems.library)
  assert.equal(shellMove(cards[3], 'left', screen, true, pickNext, doc), navItems.library)
})

test('Left from an inner column stays in the content', () => {
  const { doc, screen, cards } = page()
  assert.equal(shellMove(cards[1], 'left', screen, true, pickNext, doc), cards[0])
})

test('Up/Down in the content never slide into a side rail', () => {
  const { doc, screen, cards } = page()
  assert.equal(shellMove(cards[0], 'up', screen, true, pickNext, doc), null)
  assert.equal(shellMove(cards[3], 'down', screen, true, pickNext, doc), null)
})

test('moveTargets scores the whole group as one box', () => {
  const { doc, screen, cards, nav, navItems } = page()
  const t = moveTargets(cards[0], shellCandidates(screen, true, doc), 'left')
  const railTargets = t.filter((x) => nav.contains(x.el))
  assert.equal(railTargets.length, 1)
  assert.equal(railTargets[0].el, navItems.library)
  assert.deepEqual(railTargets[0].box, nav.box)
})

test('without an entry item the group members score one by one', () => {
  const { doc, screen, cards, navItems } = page()
  delete navItems.library.attrs['aria-current']
  // Row 1 (y 580..740) overlaps only settings (720..780).
  assert.equal(shellMove(cards[3], 'left', screen, true, pickNext, doc), navItems.settings)
})

test('inside the rail, Up/Down move item to item', () => {
  const { doc, screen, navItems } = page()
  assert.equal(shellMove(navItems.library, 'up', screen, true, pickNext, doc), navItems.home)
  assert.equal(shellMove(navItems.library, 'down', screen, true, pickNext, doc), navItems.search)
})

test('an overlay scope traps: the rail is not reachable', () => {
  const { doc, sheet, sheetItems } = page()
  assert.equal(shellMove(sheetItems[0], 'left', sheet, false, pickNext, doc), null)
})

// ---- (c) return -------------------------------------------------------------------------------
test('Right from the rail returns to the last focused content element', () => {
  const { doc, screen, cards, navItems } = page()
  rememberMainFocus(cards[4])
  rememberMainFocus(navItems.library) // ignored: inside the group
  assert.equal(lastMainFocus(), cards[4])
  assert.equal(returnTarget(navItems.home, 'right', screen), cards[4])
  assert.equal(shellMove(navItems.settings, 'right', screen, true, pickNext, doc), cards[4])
})

test('return only fires when leaving across the edge toward the element', () => {
  const { screen, cards, navItems } = page()
  rememberMainFocus(cards[4])
  assert.equal(returnTarget(navItems.home, 'up', screen), null)
  assert.equal(returnTarget(navItems.home, 'left', screen), null)
  assert.equal(returnTarget(cards[0], 'right', screen), null) // not in a group
})

test('return skips an element that is gone, hidden or outside the scope', () => {
  const { doc, screen, sheet, cards, navItems } = page()
  rememberMainFocus(cards[4])
  assert.equal(returnTarget(navItems.home, 'right', sheet), null)
  cards[4].shown = false
  assert.equal(returnTarget(navItems.home, 'right', screen), null)
  cards[4].shown = true
  cards[4].remove()
  assert.equal(returnTarget(navItems.home, 'right', screen), null)
  // Falls back to the geometric move: library (170..230) is level with nothing; home neither.
  rememberMainFocus(null)
  assert.equal(shellMove(navItems.home, 'right', screen, true, pickNext, doc), null)
})

test('bottom bar: Down enters on the current tab, Up returns', () => {
  const doc = new El('document', {}, b(0, 0, 400, 800))
  const bar = new El('nav', { 'data-f-shell': '', 'data-f-group': 'nav' }, b(0, 740, 400, 60))
  const tabs = [0, 1, 2, 3].map((i) => f('t' + i, b(i * 100, 740, 100, 60), i === 2 ? { 'aria-current': 'page' } : {}))
  bar.add(...tabs)
  const screen = new El('screen', { 'data-f-base': '' }, b(0, 0, 400, 740))
  const items = [f('a', b(20, 100, 360, 80)), f('z', b(20, 600, 160, 80))]
  screen.add(...items)
  doc.add(screen, bar)
  assert.equal(shellMove(items[1], 'down', screen, true, pickNext, doc), tabs[2])
  assert.equal(shellMove(items[1], 'left', screen, true, pickNext, doc), null)
  rememberMainFocus(items[1])
  assert.equal(shellMove(tabs[0], 'up', screen, true, pickNext, doc), items[1])
  assert.equal(shellMove(tabs[0], 'right', screen, true, pickNext, doc), tabs[1])
})


// ---- (d) along the group ----------------------------------------------------------------------
test('rail: Down from the last-but-one item reaches the footer item past a nearer card', () => {
  const { doc, screen, cards, navItems } = page()
  // card00 (140..300, 380..540) scores better than settings (720) from search (240..300).
  assert.equal(pickNext(navItems.search.box, [cards[0].box, navItems.settings.box], 'down'), 0)
  assert.equal(shellMove(navItems.search, 'down', screen, true, pickNext, doc), navItems.settings)
  assert.equal(shellMove(navItems.settings, 'up', screen, true, pickNext, doc), navItems.search)
})

test('rail: Down from the last item returns null even with content below it', () => {
  const { doc, screen, navItems } = page()
  screen.add(f('low', b(140, 760, 160, 30)))
  assert.equal(shellMove(navItems.settings, 'down', screen, true, pickNext, doc), null)
  assert.equal(shellMove(navItems.home, 'up', screen, true, pickNext, doc), null)
})

test('rail: Right still leaves the rail for content that is not wholly beyond it', () => {
  const { navItems } = page()
  // A cinematic hero button that starts under the rail's right edge.
  const under = f('under', b(60, 100, 200, 60))
  assert.equal(keepInGroup(navItems.home, under, 'right', pickNext), under)
  assert.equal(keepInGroup(navItems.home, under, 'down', pickNext), navItems.library)
})

test('bar: Left/Right along the bar stay in the bar', () => {
  const doc = new El('document', {}, b(0, 0, 400, 800))
  const bar = new El('nav', { 'data-f-shell': '', 'data-f-group': 'nav' }, b(0, 740, 400, 60))
  const t0 = f('t0', b(0, 740, 80, 60), { 'aria-current': 'page' })
  const t1 = f('t1', b(200, 740, 80, 60))
  bar.add(t0, t1)
  const screen = new El('screen', { 'data-f-base': '' }, b(0, 0, 400, 740))
  // A floating button overlapping the bar's top edge, between the two tabs.
  const fab = f('fab', b(90, 730, 40, 40))
  screen.add(fab)
  doc.add(screen, bar)
  assert.equal(pickNext(t0.box, [fab.box, t1.box], 'right'), 0)
  assert.equal(shellMove(t0, 'right', screen, true, pickNext, doc), t1)
  assert.equal(shellMove(t1, 'left', screen, true, pickNext, doc), t0)
  assert.equal(shellMove(t0, 'left', screen, true, pickNext, doc), null)
  assert.equal(shellMove(t1, 'right', screen, true, pickNext, doc), null)
})

test('trackGroupFocus: the open class follows focus in and out of the group', () => {
  const group = new El('nav', { 'data-f-group': 'nav' })
  const item = new El('item', { 'data-f': '' })
  const other = new El('card', { 'data-f': '' })
  group.add(item)
  const handlers = {}
  const classes = new Set()
  group.addEventListener = (t, fn) => { handlers[t] = fn }
  group.removeEventListener = (t) => { delete handlers[t] }
  group.classList = { add: (c) => classes.add(c), remove: (c) => classes.delete(c) }
  const off = trackGroupFocus(group)
  handlers.focusin({})
  assert.ok(classes.has('is-open'))
  handlers.focusout({ relatedTarget: item })
  assert.ok(classes.has('is-open'), 'moving inside the group keeps it open')
  handlers.focusout({ relatedTarget: other })
  assert.ok(!classes.has('is-open'), 'leaving for the content closes it')
  handlers.focusin({})
  handlers.focusout({ relatedTarget: null })
  assert.ok(!classes.has('is-open'), 'blur to nothing closes it')
  handlers.focusin({})
  off()
  assert.ok(!classes.has('is-open') && !handlers.focusin, 'uninstall removes the class and listeners')
})
