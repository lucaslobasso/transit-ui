// Tests for src/pull-refresh.ts: the rubber band, the direction read, the gesture state machine,
// and attachPullRefresh against a fake scroller / document (no jsdom).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lintCss } from '../tools/lint-css.mjs'

// pull-refresh.ts imports './icons' the way the apps' bundlers resolve it (no extension).
registerHooks({
  resolve(spec, ctx, next) {
    try { return next(spec, ctx) } catch (e) {
      if (spec.startsWith('.') && !/\.[a-z]+$/.test(spec)) return next(spec + '.ts', ctx)
      throw e
    }
  },
})
const {
  PULL_HOLD, PULL_IDLE, PULL_MAX, PULL_MIN_SPIN, PULL_SLOP, PULL_THRESHOLD, atTop, attachPullRefresh, pullDirection,
  pullReducer, resist,
} = await import('../src/pull-refresh.ts')

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const run = (events, s = PULL_IDLE) => events.reduce((a, e) => pullReducer(a, e), s)
const start = (y = 100, x = 50, top = true) => ({ type: 'start', x, y, atTop: top })
const move = (dy, dx = 0) => ({ type: 'move', x: 50 + dx, y: 100 + dy })

test('resist: 0 for no or upward travel, ~1:1 at first, monotonic, capped at PULL_MAX', () => {
  assert.equal(resist(0), 0)
  assert.equal(resist(-30), 0)
  assert.equal(resist(NaN), 0)
  assert.ok(resist(4) > 3.9 && resist(4) <= 4)
  let prev = 0
  for (let dy = 10; dy <= 2000; dy += 10) {
    const r = resist(dy)
    assert.ok(r > prev && r < PULL_MAX, 'dy ' + dy)
    assert.ok(r <= dy)
    prev = r
  }
  // The threshold takes a comfortable but deliberate drag (about 90px of finger travel).
  const need = -PULL_MAX * Math.log(1 - PULL_THRESHOLD / PULL_MAX)
  assert.ok(need > 70 && need < 120, String(need))
  assert.ok(PULL_THRESHOLD >= 64 && PULL_THRESHOLD <= 72)
})

test('pullDirection: waits inside the slop, pulls only down and mostly vertical', () => {
  assert.equal(pullDirection(0, 0), 'wait')
  assert.equal(pullDirection(PULL_SLOP - 1, -(PULL_SLOP - 1)), 'wait')
  assert.equal(pullDirection(0, PULL_SLOP), 'pull')
  assert.equal(pullDirection(5, 20), 'pull')
  assert.equal(pullDirection(0, -20), 'none', 'upward is a scroll')
  assert.equal(pullDirection(30, 10), 'none', 'sideways is an hscroll swipe')
  assert.equal(pullDirection(-20, 20), 'none', 'diagonal is not a pull')
  assert.equal(pullDirection(20, 25), 'pull')
})

test('reducer: start arms only at the top; a tap is not a pull', () => {
  assert.equal(run([start(100, 50, false)]), PULL_IDLE)
  const armed = run([start()])
  assert.equal(armed.phase, 'armed')
  assert.equal(run([move(3, 2)], armed), armed, 'inside the slop: unchanged object')
  assert.equal(run([{ type: 'end' }], armed), PULL_IDLE)
  assert.equal(run([move(-20)], armed), PULL_IDLE, 'scroll up')
  assert.equal(run([move(5, 40)], armed), PULL_IDLE, 'horizontal swipe')
  assert.equal(run([move(30), { type: 'move', x: 50, y: 300 }], run([start(100, 50, false)])), PULL_IDLE, 'not armed: moves ignored')
})

test('reducer: pull follows the finger with resistance; release past the threshold refreshes', () => {
  let s = run([start(), move(40)])
  assert.equal(s.phase, 'pulling')
  assert.equal(s.dist, resist(40))
  s = run([move(200)], s)
  assert.ok(s.dist >= PULL_THRESHOLD)
  assert.equal(run([move(200)], s), s, 'same distance: same object')
  // Pushing back above the start reads 0 but stays a pull until the finger lifts.
  assert.equal(run([move(-10)], s).dist, 0)
  assert.equal(run([move(-10)], s).phase, 'pulling')
  const r = run([{ type: 'end' }], s)
  assert.equal(r.phase, 'refreshing')
  assert.equal(r.dist, PULL_HOLD)
  // Released short of it: back to idle.
  assert.equal(run([start(), move(40), { type: 'end' }]), PULL_IDLE)
  // A custom threshold.
  assert.equal(pullReducer(run([start(), move(40)]), { type: 'end' }, 30).phase, 'refreshing')
  // Cancel (a second finger, touchcancel) drops it.
  assert.equal(run([start(), move(200), { type: 'cancel' }]), PULL_IDLE)
})

test('reducer: while refreshing, touches are ignored until done', () => {
  const r = run([start(), move(300), { type: 'end' }])
  assert.equal(r.phase, 'refreshing')
  for (const e of [start(), move(300), { type: 'end' }, { type: 'cancel' }]) assert.equal(pullReducer(r, e), r)
  assert.equal(pullReducer(r, { type: 'done' }), PULL_IDLE)
  assert.equal(pullReducer(PULL_IDLE, { type: 'done' }), PULL_IDLE)
})

test('atTop: the target and every scroller up to the root must be at 0', () => {
  const root = { scrollTop: 0, parentElement: null }
  const row = { scrollTop: 0, parentElement: root }
  const leaf = { scrollTop: 0, parentElement: row }
  assert.equal(atTop(root, leaf), true)
  row.scrollTop = 5
  assert.equal(atTop(root, leaf), false, 'a nested scroller scrolled down')
  row.scrollTop = 0
  root.scrollTop = 1
  assert.equal(atTop(root, leaf), false)
  root.scrollTop = 0
  assert.equal(atTop(root, null), true)
})

// ---- attachPullRefresh with fakes ---------------------------------------------------------------

function fakeEl(tag = 'DIV') {
  const attrs = {}
  const style = { props: {}, setProperty(k, v) { this.props[k] = v }, getPropertyValue(k) { return this.props[k] || '' }, removeProperty(k) { delete this.props[k] } }
  return {
    tagName: tag, style, children: [], parentNode: null, parentElement: null, scrollTop: 0, className: '', innerHTML: '',
    setAttribute(k, v) { attrs[k] = v }, appendChild(c) { this.children.push(c); c.parentNode = this; return c },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null },
    closest() { return null },
  }
}

function setup({ tv = false } = {}) {
  const timers = []
  const html = { classList: { contains: (c) => tv && c === 'tv' } }
  const body = fakeEl('BODY')
  const win = { setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length }, clearTimeout() {} }
  const doc = { documentElement: html, body, defaultView: win, createElement: (t) => fakeEl(t.toUpperCase()) }
  const listeners = {}
  const el = fakeEl()
  el.ownerDocument = doc
  el.getBoundingClientRect = () => ({ left: 0, top: 60, width: 400, height: 700 })
  el.addEventListener = (t, fn, o) => { (listeners[t] = listeners[t] || []).push({ fn, o }) }
  el.removeEventListener = (t, fn) => { listeners[t] = (listeners[t] || []).filter((l) => l.fn !== fn) }
  const fire = (type, ys = [], target = el) => {
    const ev = { type, target, cancelable: true, prevented: false, preventDefault() { this.prevented = true },
      touches: ys.map((y) => ({ clientX: 50, clientY: y })) }
    ;(listeners[type] || []).forEach((l) => l.fn(ev))
    return ev
  }
  const flush = () => { while (timers.length) timers.shift().fn() }
  return { el, body, listeners, fire, flush, timers }
}

test('attach: passive listeners except touchmove, overscroll contained, all undone on detach', () => {
  const { el, listeners } = setup()
  el.style.setProperty('overscroll-behavior-y', 'auto')
  const detach = attachPullRefresh(el, () => undefined)
  assert.equal(el.style.props['overscroll-behavior-y'], 'contain')
  for (const t of ['touchstart', 'touchend', 'touchcancel']) assert.equal(listeners[t][0].o.passive, true, t)
  assert.equal(listeners.touchmove[0].o.passive, false)
  detach()
  assert.equal(el.style.props['overscroll-behavior-y'], 'auto', 'restores the previous value')
  for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) assert.equal(listeners[t].length, 0, t)
})

test('attach: a pull past the threshold calls onRefresh once, spins until it settles, then hides', async () => {
  const { el, body, fire, flush, timers } = setup()
  let calls = 0
  let resolve
  const detach = attachPullRefresh(el, () => { calls++; return new Promise((r) => { resolve = r }) })
  fire('touchstart', [100])
  assert.equal(fire('touchmove', [104]).prevented, false, 'inside the slop: the browser keeps the move')
  assert.equal(fire('touchmove', [160]).prevented, true, 'pulling: the scroll is cancelled')
  const chip = body.children[0]
  assert.ok(chip && /pull-refresh/.test(chip.className))
  assert.ok(/<svg/.test(chip.children[0].innerHTML), 'the refresh glyph')
  assert.equal(chip.style.top, '60px')
  assert.equal(chip.style.left, '200px')
  fire('touchmove', [300])
  assert.ok(/is-ready/.test(chip.className))
  fire('touchend', [])
  assert.equal(calls, 1)
  assert.ok(/is-refreshing/.test(chip.className))
  assert.equal(chip.style.transform, 'translate3d(-50%, ' + PULL_HOLD + 'px, 0)')
  fire('touchstart', [100])
  fire('touchmove', [400])
  fire('touchend', [])
  assert.equal(calls, 1, 'no second refresh while one runs')
  resolve()
  await new Promise((r) => setImmediate(r))
  assert.ok(timers.length && timers[0].ms <= PULL_MIN_SPIN)
  flush()
  assert.ok(!/is-shown/.test(chip.className))
  assert.equal(chip.style.opacity, '0')
  detach()
  assert.equal(body.children.length, 0, 'the chip is removed')
})

test('attach: short pulls, horizontal swipes, scrolled pages, two fingers, TV and disabled do nothing', () => {
  const s = setup()
  let calls = 0
  let enabled = true
  attachPullRefresh(s.el, () => { calls++ }, { enabled: () => enabled })
  s.fire('touchstart', [100]); s.fire('touchmove', [130]); s.fire('touchend', [])
  // Horizontal: touches with clientX moving.
  s.fire('touchstart', [100])
  const ev = { type: 'touchmove', target: s.el, cancelable: true, prevented: false, preventDefault() { this.prevented = true }, touches: [{ clientX: 150, clientY: 110 }] }
  s.listeners.touchmove.forEach((l) => l.fn(ev))
  assert.equal(ev.prevented, false, 'a sideways swipe is never cancelled')
  s.fire('touchmove', [400]); s.fire('touchend', [])
  s.el.scrollTop = 20
  s.fire('touchstart', [100]); assert.equal(s.fire('touchmove', [400]).prevented, false); s.fire('touchend', [])
  s.el.scrollTop = 0
  s.fire('touchstart', [100, 120]); s.fire('touchmove', [400, 420]); s.fire('touchend', [])
  enabled = false
  s.fire('touchstart', [100]); s.fire('touchmove', [400]); s.fire('touchend', [])
  assert.equal(calls, 0)
  enabled = true
  s.fire('touchstart', [100]); s.fire('touchmove', [400]); s.fire('touchend', [])
  assert.equal(calls, 1, 'still works after all that')

  const tv = setup({ tv: true })
  let tvCalls = 0
  attachPullRefresh(tv.el, () => { tvCalls++ })
  tv.fire('touchstart', [100]); assert.equal(tv.fire('touchmove', [400]).prevented, false); tv.fire('touchend', [])
  assert.equal(tvCalls, 0, 'never on html.tv')
})

test('pull-refresh CSS is in base.css, Chromium 63 clean, transform / opacity motion only', () => {
  const css = readFileSync(join(ROOT, 'src/base.css'), 'utf8').replace(/\r\n/g, '\n')
  assert.deepEqual(lintCss(css), [])
  const block = css.slice(css.indexOf('.pull-refresh {'), css.indexOf('}', css.indexOf('.pull-refresh {')))
  assert.match(block, /position: fixed/)
  assert.match(block, /transition: transform [^;]*, opacity [^;]*;/)
  assert.match(css, /html\.tv \.pull-refresh \{ display: none; \}/)
  const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'))
  assert.match(reduced, /\.pull-refresh \{ transition: none; \}/)
  assert.match(reduced, /\.pull-refresh\.is-refreshing \.pull-refresh-glyph \{ animation: none; \}/)
  const src = readFileSync(join(ROOT, 'src/pull-refresh.ts'), 'utf8')
  assert.ok(!/\.style\.(top|left|height|width)\s*=/.test(src.slice(src.indexOf('const paint'), src.indexOf('const place'))), 'paint moves by transform only')
})
