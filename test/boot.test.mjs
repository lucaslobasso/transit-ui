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
const tick = () => new Promise((r) => setTimeout(r, 30))

test('start: bundled UI; exposes __transitShell and the legacy __terminalShell; Terminal names', async () => {
  const { win, store, appended } = fakeWindow({
    __transitApp: { id: 'terminal', dbName: 'terminal-ui', stateKey: 'terminal.shell' },
    __transitBundle: { version: 'b1', built: 100, fonts: [] },
  })
  core.start(win)
  await tick()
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
  await tick()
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
  await tick()
  assert.equal(win.__transitShell.bundled.version, 'old')
})
