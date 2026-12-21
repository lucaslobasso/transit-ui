// Tests for src/shell/shell.ts (pure update logic and the app config / loader lookup).
// Node >= 22.18 runs the .ts import directly (type stripping).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTO_CHECK_EVERY_MS, autoCheckDue, decideUpdate, defineTransitApp, describeShell, findShell, onDeepLink, parseDeepLink,
  parseManifest, serverName, shellInfo, takeDeepLink, toHex, transitApp, verifyFile,
} from '../src/shell/shell.ts'

const SHA = 'a'.repeat(64)
const raw = {
  version: 'abc123',
  built: 2000,
  shellMin: 1,
  files: [{ name: 'app.js', size: 10, sha256: SHA }, { name: 'app.css', size: 5, sha256: SHA }],
  fonts: ['FiraCode-400.woff2'],
}
const m = parseManifest(raw)
const running = { shell: 1, version: 'old111', built: 1000, fonts: ['FiraCode-400.woff2'], bad: [] }
const auto = { manual: false, dismissed: null }

test('parseManifest accepts a well-formed manifest', () => {
  assert.equal(m.version, 'abc123')
  assert.equal(m.files.length, 2)
})
test('parseManifest rejects missing files, bad hashes and odd versions', () => {
  assert.equal(parseManifest(null), null)
  assert.equal(parseManifest({ ...raw, files: [raw.files[0]] }), null)
  assert.equal(parseManifest({ ...raw, files: [{ name: 'app.js', size: 10, sha256: 'x' }, raw.files[1]] }), null)
  assert.equal(parseManifest({ ...raw, files: [{ name: 'app.js', size: 0, sha256: SHA }, raw.files[1]] }), null)
  assert.equal(parseManifest({ ...raw, version: '../x y' }), null)
  assert.equal(parseManifest({ ...raw, shellMin: '1' }), null)
})
test('parseManifest treats missing fonts as none', () => {
  assert.deepEqual(parseManifest({ ...raw, fonts: undefined }).fonts, [])
})

test('decideUpdate: current for the same version or an older server build', () => {
  assert.equal(decideUpdate(m, { ...running, version: 'abc123' }, auto).kind, 'current')
  assert.equal(decideUpdate(m, { ...running, built: 3000 }, auto).kind, 'current')
})
test('decideUpdate: offers a newer version', () => {
  assert.deepEqual(decideUpdate(m, running, auto), { kind: 'update', version: 'abc123' })
})
test('decideUpdate: reinstall when the shell is too old or a font is missing', () => {
  assert.equal(decideUpdate({ ...m, shellMin: 2 }, running, auto).kind, 'reinstall')
  assert.equal(decideUpdate({ ...m, fonts: ['New.woff2'] }, running, auto).kind, 'reinstall')
})
test('decideUpdate: quiet on automatic checks for a dismissed or failed version, not on a manual one', () => {
  assert.equal(decideUpdate(m, running, { manual: false, dismissed: 'abc123' }).kind, 'quiet')
  assert.equal(decideUpdate(m, { ...running, bad: ['abc123'] }, auto).kind, 'quiet')
  assert.equal(decideUpdate(m, running, { manual: true, dismissed: 'abc123' }).kind, 'update')
  assert.equal(decideUpdate(m, { ...running, bad: ['abc123'] }, { manual: true, dismissed: null }).kind, 'update')
  assert.equal(decideUpdate(m, running, { manual: false, dismissed: 'older' }).kind, 'update')
})

test('autoCheckDue: first chance, then every few hours', () => {
  assert.equal(autoCheckDue(0, 5), true)
  assert.equal(autoCheckDue(1000, 1000 + AUTO_CHECK_EVERY_MS - 1), false)
  assert.equal(autoCheckDue(1000, 1000 + AUTO_CHECK_EVERY_MS), true)
})
test('toHex and verifyFile', () => {
  assert.equal(toHex(new Uint8Array([0, 15, 255]).buffer), '000fff')
  const f = { name: 'app.js', size: 3, sha256: SHA }
  assert.equal(verifyFile(f, 3, SHA), null)
  assert.equal(verifyFile(f, 3, null), null)
  assert.match(verifyFile(f, 4, SHA), /expected 3 bytes, got 4/)
  assert.match(verifyFile(f, 3, 'b'.repeat(64)), /checksum/)
})
test('describeShell', () => {
  assert.equal(describeShell({ shell: 1, version: 'v1', source: 'cached' }), 'shell 1 · UI v1 (updated)')
  assert.equal(describeShell({ shell: 1, version: null, source: 'bundled' }), 'shell 1 · UI ? (bundled)')
})

// ---- app config and loader lookup -------------------------------------------------------
const loader = (n) => ({ shell: n, install() {}, ready() {}, clear() {} })

test('findShell: __transitShell first, else the legacy __<id>Shell of an old boot.js', () => {
  const neu = loader(1)
  const old = loader(1)
  assert.equal(findShell({ __transitShell: neu, __terminalShell: old }, 'terminal'), neu)
  assert.equal(findShell({ __terminalShell: old }, 'terminal'), old)
  assert.equal(findShell({ __terminalShell: old }, 'line'), null)
  assert.equal(findShell({ __terminalShell: old }, null), null)
  assert.equal(findShell({ __transitShell: { shell: '1' } }, null), null)
  assert.equal(findShell(null, 'terminal'), null)
})

test('defineTransitApp fills defaults, registers on window; shellInfo reads the legacy global', () => {
  const prev = globalThis.window
  globalThis.window = {}
  try {
    assert.throws(() => transitApp(), /no app config/)
    assert.equal(serverName(), 'server')
    const a = defineTransitApp({ id: 'terminal', name: 'Terminal', tokenHeader: 'X-Terminal-Token' })
    assert.deepEqual(a, {
      id: 'terminal', name: 'Terminal', storagePrefix: 'terminal.', tokenHeader: 'X-Terminal-Token',
      dbName: 'terminal-ui', stateKey: 'terminal.shell', wgtName: 'Terminal.wgt',
    })
    assert.equal(globalThis.window.__transitApp, a)
    assert.equal(transitApp(), a)
    assert.equal(serverName(), 'Terminal server')
    assert.equal(shellInfo(), null)
    const old = loader(1)
    globalThis.window.__terminalShell = old
    assert.equal(shellInfo(), old)
    assert.equal(defineTransitApp({ id: 'line', name: 'Line', tokenHeader: '' }).tokenHeader, null)
  } finally {
    globalThis.window = prev
  }
})

// ---- Smart Hub Preview deep links (SHELL_VERSION 3) ----------------------------------------
test('onDeepLink / takeDeepLink: use the loader on shell 3, no-ops on older loaders and the web', () => {
  let pending = 'x'
  const subs = []
  const v3 = {
    ...loader(3),
    deepLink() { const v = pending; pending = null; return v },
    onDeepLink(cb) { subs.push(cb); return () => subs.splice(subs.indexOf(cb), 1) },
  }
  const w = { __transitShell: v3 }
  assert.equal(takeDeepLink(w), 'x')
  assert.equal(takeDeepLink(w), null)
  const got = []
  const off = onDeepLink((v) => got.push(v), w)
  subs.forEach((cb) => cb('y'))
  assert.deepEqual(got, ['y'])
  off()
  assert.equal(subs.length, 0)

  for (const old of [{ __transitShell: loader(2) }, {}, null]) {
    assert.equal(takeDeepLink(old), null)
    const o = onDeepLink(() => assert.fail('never'), old)
    assert.equal(typeof o, 'function')
    o()
  }
  // a throwing loader does not break the UI
  const boom = { __transitShell: { ...loader(3), deepLink() { throw new Error('x') }, onDeepLink() { throw new Error('x') } } }
  assert.equal(takeDeepLink(boom), null)
  assert.equal(typeof onDeepLink(() => {}, boom), 'function')
  // without a window argument: the global one (none in node) -> no-op
  assert.equal(takeDeepLink(), null)
})

test('parseDeepLink: the compact {"a","id"} convention; null for anything else', () => {
  assert.deepEqual(parseDeepLink('{"a":"play","id":"42","t":"123"}'), { a: 'play', id: '42', t: '123' })
  assert.deepEqual(parseDeepLink('{"a":"open","n":5}'), { a: 'open' })
  for (const bad of [null, undefined, '', 'play:42', '[1]', '{"id":"1"}', '{"a":""}', '"a"']) assert.equal(parseDeepLink(bad), null, String(bad))
})
