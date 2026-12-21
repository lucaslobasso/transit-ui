// Tests for tizen/boot.js, the shared ES5 TV loader: its pure boot decision, the app names it
// takes from window.__transitApp, and start() on a fake window (globals, IndexedDB name, state key).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const text = readFileSync(join(ROOT, 'tizen/boot.js'), 'utf8')
const load = () => { const mod = { exports: null }; new Function('module', text)(mod); return mod.exports }
const core = load()

const bundled = { version: 'bun', built: 100 }
const cur = { version: 'v2', built: 300, shellMin: 1 }
const prev = { version: 'v1', built: 200, shellMin: 1 }
const base = { shell: 1, bundled, current: cur, previous: prev, state: null }

test('boot.js is ES5: no arrows, template strings, const/let, spread', () => {
  for (const pat of ['=>', 'const ', 'let ', '`', 'class ', 'async ', 'await ', '...']) assert.ok(!text.includes(pat), pat)
  assert.ok(core.SHELL_VERSION >= 1)
})

test('chooseBoot: bundled with an empty cache; current on trial; rollback to previous', () => {
  const c0 = core.chooseBoot({ shell: 1, bundled, current: null, previous: null, state: null })
  assert.equal(c0.source, 'bundled')
  assert.deepEqual(c0.state, { trial: null, bad: [] })
  const c1 = core.chooseBoot(base)
  assert.equal(c1.slot, 'current')
  assert.equal(c1.state.trial, 'v2')
  const c2 = core.chooseBoot({ ...base, state: { trial: 'v2', bad: [] } })
  assert.equal(c2.rolledBack, 'v2')
  assert.equal(c2.slot, 'previous')
  assert.deepEqual(c2.state.bad, ['v2'])
  assert.equal(c2.state.trial, 'v1')
})
test('chooseBoot: bundled when both failed, never older/equal cache, shellMin, junk state, bad cap', () => {
  const c = core.chooseBoot({ ...base, state: { trial: 'v1', bad: ['v2'] } })
  assert.equal(c.source, 'bundled')
  assert.deepEqual(c.state.bad, ['v2', 'v1'])
  assert.equal(c.state.trial, null)
  assert.equal(core.chooseBoot({ ...base, bundled: { version: 'new', built: 400 } }).source, 'bundled')
  assert.equal(core.chooseBoot({ ...base, bundled: { version: 'v2', built: 300 } }).source, 'bundled')
  assert.equal(core.chooseBoot({ ...base, current: { ...cur, shellMin: 99 } }).slot, 'previous')
  assert.equal(core.chooseBoot({ ...base, state: 'x' }).slot, 'current')
  assert.equal(core.chooseBoot({ ...base, state: { bad: 5 } }).slot, 'current')
  const capped = core.chooseBoot({ ...base, state: { trial: 'v2', bad: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] } })
  assert.equal(capped.state.bad.length, 8)
  assert.equal(capped.state.bad[7], 'v2')
})

test('appConfig: names from window.__transitApp, derived from id, defaults without it', () => {
  assert.deepEqual(core.appConfig({ id: 'terminal' }), { id: 'terminal', dbName: 'terminal-ui', stateKey: 'terminal.shell' })
  assert.deepEqual(core.appConfig({ id: 'line', dbName: 'x-db', stateKey: 'x.key' }), { id: 'line', dbName: 'x-db', stateKey: 'x.key' })
  assert.deepEqual(core.appConfig(null), { id: 'transit', dbName: 'transit-ui', stateKey: 'transit.shell' })
  assert.equal(core.appConfig({ id: 'Bad Id' }).id, 'transit')
})

// ---- start() on a fake window -------------------------------------------------------------
function fakeIdb(records) {
  const opened = []
  return {
    opened,
    open(name) {
      opened.push(name)
      const req = {}
      setTimeout(() => {
        const db = {
          close() {},
          transaction() {
            const tx = {}
            tx.objectStore = () => ({
              get(key) {
                const r = {}
                setTimeout(() => { r.result = records[key]; if (r.onsuccess) r.onsuccess(); setTimeout(() => tx.oncomplete && tx.oncomplete(), 0) }, 0)
                return r
              },
            })
            return tx
          },
        }
        req.result = db
        req.onsuccess()
      }, 0)
      return req
    },
  }
}

function fakeWindow(extra, records) {
  const store = {}
  const appended = []
  const el = (tag) => ({ tag })
  const win = {
    Promise,
    setTimeout,
    clearTimeout,
    addEventListener() {},
    location: { reload() {} },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v } },
    indexedDB: fakeIdb(records || {}),
    document: { createElement: el, head: { appendChild: (e) => appended.push(e) }, body: { appendChild: (e) => appended.push(e) } },
    ...extra,
  }
  return { win, store, appended }
}
// Waits until start() has picked a UI (the fake IndexedDB answers through a few timers, which a
// fixed delay sometimes missed under a loaded parallel run), at most about 1.5 s.
const tick = async (win) => {
  for (let i = 0; i < 150; i++) {
    await new Promise((r) => setTimeout(r, 10))
    if (win && win.__transitShell && win.__transitShell.source) return
  }
}

test('start: bundled UI; exposes __transitShell and the legacy __terminalShell; Terminal names', async () => {
  const { win, store, appended } = fakeWindow({
    __transitApp: { id: 'terminal', dbName: 'terminal-ui', stateKey: 'terminal.shell' },
    __transitBundle: { version: 'b1', built: 100, fonts: [] },
  })
  core.start(win)
  await tick(win)
  assert.equal(win.__transitShell, win.__terminalShell)
  assert.equal(win.__transitShell.source, 'bundled')
  assert.equal(win.__transitShell.version, 'b1')
  assert.deepEqual(win.indexedDB.opened, ['terminal-ui'])
  assert.deepEqual(JSON.parse(store['terminal.shell']), { trial: null, bad: [] })
  assert.ok(appended.some((e) => e.src === 'app.js'))
})

test('start: cached UI from the Terminal IndexedDB, sourceURL named after the app', async () => {
  const rec = { version: 'c2', built: 500, shellMin: 1, js: 'window.x = 1', css: 'a{}' }
  const { win, store, appended } = fakeWindow({
    __transitApp: { id: 'terminal' },
    __transitBundle: { version: 'b1', built: 100, fonts: [] },
  }, { current: rec })
  core.start(win)
  await tick(win)
  assert.equal(win.__terminalShell.source, 'cached')
  assert.equal(win.__terminalShell.version, 'c2')
  assert.equal(JSON.parse(store['terminal.shell']).trial, 'c2')
  const script = appended.filter((e) => e.tag === 'script')[0]
  assert.match(script.text, /sourceURL=terminal-ui-c2\.js$/)
  win.__transitShell.ready()
  assert.equal(JSON.parse(store['terminal.shell']).trial, null)
})

test('start: reads the bundle stamp from the legacy __<id>Bundle too', async () => {
  const { win } = fakeWindow({ __transitApp: { id: 'terminal' }, __terminalBundle: { version: 'old', built: 1 } })
  core.start(win)
  await tick(win)
  assert.equal(win.__transitShell.bundled.version, 'old')
})

// ---- Smart Hub Preview deep links (SHELL_VERSION 3) ----------------------------------------
const payload = (actionData) => ({
  operation: 'http://samsung.com/appcontrol/operation/eden_resume',
  data: [{ key: 'OTHER', value: ['x'] }, { key: 'PAYLOAD', value: [JSON.stringify({ values: actionData })] }],
})

test('previewAction: unwraps PAYLOAD {"values"}; null for other launches and junk', () => {
  assert.equal(core.SHELL_VERSION, 3)
  assert.equal(core.previewAction(payload('{"a":"play","id":"42"}')), '{"a":"play","id":"42"}')
  assert.equal(core.previewAction(null), null)
  assert.equal(core.previewAction({ operation: 'x', data: [] }), null)
  assert.equal(core.previewAction({ data: [{ key: 'PAYLOAD', value: [] }] }), null)
  assert.equal(core.previewAction({ data: [{ key: 'PAYLOAD', value: ['not json'] }] }), null)
  assert.equal(core.previewAction({ data: [{ key: 'PAYLOAD', value: ['{"values":5}'] }] }), null)
  assert.equal(core.previewAction({ data: [{ key: 'PAYLOAD', value: ['{"values":""}'] }] }), null)
  assert.equal(core.previewAction({ data: 'x' }), null)
})

function tizenWindow(initial) {
  let current = initial
  const listeners = {}
  const { win } = fakeWindow({
    __transitApp: { id: 'terminal' },
    __transitBundle: { version: 'b1', built: 100, fonts: [] },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn) },
    tizen: { application: { getCurrentApplication: () => ({ getRequestedAppControl: () => (current ? { appControl: current } : null) }) } },
  })
  return { win, resume(ac) { current = ac; for (const fn of listeners.appcontrol || []) fn({}) } }
}

test('start: the launching tile is pending until taken; deepLink() consumes it', async () => {
  const { win } = tizenWindow(payload('{"a":"play","id":"1"}'))
  core.start(win)
  await tick(win)
  assert.equal(win.__transitShell.shell, 3)
  assert.equal(win.__transitShell.deepLink(), '{"a":"play","id":"1"}')
  assert.equal(win.__transitShell.deepLink(), null)
})

test('start: onDeepLink gets the pending link at once, then each appcontrol resume; unsubscribe', async () => {
  const { win, resume } = tizenWindow(payload('first'))
  core.start(win)
  await tick(win)
  const got = []
  const bad = () => { throw new Error('listener error') }
  win.__transitShell.onDeepLink(bad)
  const off = win.__transitShell.onDeepLink((v) => got.push(v))
  assert.deepEqual(got, [])  // the first listener already took it (and threw)
  resume(payload('second'))
  assert.deepEqual(got, ['second'])
  resume({ operation: 'http://tizen.org/appcontrol/operation/default', data: [] }) // a plain launch: nothing
  assert.deepEqual(got, ['second'])
  assert.equal(win.__transitShell.deepLink(), null)
  off()
  resume(payload('third'))
  assert.deepEqual(got, ['second'])
  assert.equal(typeof win.__transitShell.onDeepLink(null), 'function')
})

test('start: a listener registered later still gets the launching tile; no tizen (web) is inert', async () => {
  const { win } = tizenWindow(payload('launch'))
  core.start(win)
  await tick(win)
  const got = []
  win.__transitShell.onDeepLink((v) => got.push(v))
  assert.deepEqual(got, ['launch'])
  const web = fakeWindow({ __transitApp: { id: 'line' } }).win
  core.start(web)
  await tick(web)
  assert.equal(web.__transitShell.deepLink(), null)
  const broken = fakeWindow({ tizen: { application: { getCurrentApplication() { throw new Error('no') } } } }).win
  core.start(broken)
  await tick(broken)
  assert.equal(broken.__transitShell.deepLink(), null)
})
