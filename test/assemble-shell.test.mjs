// Tests for tizen/assemble-shell.mjs (the shared part of an app's Tizen assemble step).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import {
  assembleShell, builtTime, compatGuard, deviceScript, injectBundle, normalizeAppConfig, sha256, shellVersionOf, uiVersion,
} from '../tizen/assemble-shell.mjs'
import { wgtNameOf, withDeviceKey } from '../tizen/wgt.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TERMINAL = { id: 'terminal', name: 'Terminal', storagePrefix: 'terminal.', tokenHeader: 'X-Terminal-Token', dbName: 'terminal-ui', stateKey: 'terminal.shell', wgtName: 'Terminal.wgt' }

test('normalizeAppConfig: defaults match the pre-0.2.0 Terminal names', () => {
  assert.deepEqual(normalizeAppConfig({ id: 'terminal', name: 'Terminal', tokenHeader: 'X-Terminal-Token' }), TERMINAL)
  assert.equal(normalizeAppConfig({ id: 'line', name: 'Line' }).tokenHeader, null)
  assert.throws(() => normalizeAppConfig({ id: 'Bad', name: 'x' }), /id/)
  assert.throws(() => normalizeAppConfig({ id: 'a' }), /name/)
})

test('helpers: version stamp, built time, shell version, guard', () => {
  const v = uiVersion(Buffer.from('js'), Buffer.from('css'))
  assert.equal(v, sha256(Buffer.from('js\ncss')).slice(0, 12))
  assert.equal(builtTime({ SOURCE_DATE_EPOCH: '10' }, 5), 10000)
  assert.equal(builtTime({}, 5), 5)
  assert.equal(shellVersionOf('x\n  var SHELL_VERSION = 3\n'), 3)
  assert.throws(() => shellVersionOf('nope'), /SHELL_VERSION/)
  const g = compatGuard('a.css', 'x{gap:1px} y{aspect-ratio:1}', ['aspect-ratio'], /(^|[^-\w])gap\s*:/g)
  assert.equal(g.errors.length, 1)
  assert.equal(g.warnings.length, 1)
})

test('injectBundle writes __transitApp and __transitBundle and escapes <', () => {
  const html = injectBundle('<body><!--BUNDLE--></body>', { ...TERMINAL, name: 'T</script>' }, { version: 'v', built: 1, shellMin: 1, fonts: [] })
  assert.match(html, /window\.__transitApp = \{"id":"terminal"/)
  assert.match(html, /window\.__transitBundle = \{"version":"v"/)
  assert.ok(!html.includes('T</script>'))
  assert.throws(() => injectBundle('<body></body>', TERMINAL, {}), /BUNDLE/)
})

test('assembleShell writes boot.js, index.html and the /tv/ bundle in the Terminal format', () => {
  const base = mkdtempSync(join(tmpdir(), 'transit-asm-'))
  const shellDir = join(base, 'shell')
  const appDir = join(base, 'app')
  const tvDir = join(base, 'tv')
  mkdirSync(shellDir)
  mkdirSync(join(appDir, 'fonts'), { recursive: true })
  copyFileSync(join(ROOT, 'tizen/boot.js'), join(shellDir, 'boot.js'))
  writeFileSync(join(shellDir, 'index.html'), '<body><!--BUNDLE--><script src="boot.js"></script></body>')
  writeFileSync(join(appDir, 'fonts/FiraCode-400.woff2'), 'f')
  writeFileSync(join(appDir, 'fonts/OFL.txt'), 'l')
  const jsBuf = Buffer.from('console.log(1)')
  const cssBuf = Buffer.from('a{}')
  const r = assembleShell({ shellDir, appDir, tvDir, app: TERMINAL, jsBuf, cssBuf, shellMin: 1, jsForbidden: ['globalThis'], env: { SOURCE_DATE_EPOCH: '2' } })
  assert.deepEqual(r.errors, [])
  assert.equal(r.shellVersion, 2)
  assert.equal(r.built, 2000)
  assert.deepEqual(r.fonts, ['FiraCode-400.woff2'])
  const manifest = JSON.parse(readFileSync(join(tvDir, 'manifest.json'), 'utf8'))
  assert.deepEqual(Object.keys(manifest), ['version', 'built', 'shellMin', 'files', 'fonts'])
  assert.deepEqual(manifest.files, [
    { name: 'app.js', size: jsBuf.length, sha256: sha256(jsBuf) },
    { name: 'app.css', size: cssBuf.length, sha256: sha256(cssBuf) },
  ])
  assert.equal(manifest.version, r.version)
  assert.equal(readFileSync(join(tvDir, 'app.js'), 'utf8'), 'console.log(1)')
  const html = readFileSync(join(appDir, 'index.html'), 'utf8')
  assert.match(html, /"dbName":"terminal-ui","stateKey":"terminal\.shell"/)
  assert.match(html, new RegExp('"version":"' + r.version + '","built":2000,"shellMin":1,"fonts":\\["FiraCode-400.woff2"\\]'))
  assert.equal(readFileSync(join(appDir, 'boot.js'), 'utf8'), readFileSync(join(ROOT, 'tizen/boot.js'), 'utf8'))
  // SHELL_MIN above the loader and ES2015 syntax in boot.js are reported
  writeFileSync(join(shellDir, 'boot.js'), 'var SHELL_VERSION = 1\nvar f = () => 1\n')
  const bad = assembleShell({ shellDir, appDir, tvDir, app: TERMINAL, jsBuf, cssBuf, shellMin: 3, env: {} })
  assert.equal(bad.errors.length, 2)
  rmSync(base, { recursive: true, force: true })
})

test('wgtNameOf', () => {
  assert.equal(wgtNameOf(TERMINAL), 'Terminal.wgt')
  assert.equal(wgtNameOf({ name: 'Line' }), 'Line.wgt')
  assert.equal(wgtNameOf({ wgtName: '../x.wgt' }), 'app.wgt')
  assert.equal(wgtNameOf(null), 'app.wgt')
})

// PIN gate (0.5.0, SHELL_VERSION 2): the device key goes into the packaged app only.
test('device key: transit-device.js in the package before boot.js, never in the /tv/ bundle', () => {
  const run = (src) => { const w = {}; vm.runInNewContext(src, { window: w }); return w.__TRANSIT_DEVICE__ }
  assert.equal(run(deviceScript('k-1')), 'k-1')
  assert.equal(run(deviceScript('')), null)
  assert.equal(run(deviceScript(null)), null)
  assert.equal(run(deviceScript('a</script>')), 'a</script>')
  assert.ok(!deviceScript('a</script>').includes('</script>'))
  assert.ok(!/=>|`|\blet |\bconst /.test(deviceScript('k')), 'ES5')

  const html = injectBundle('<body><!--BUNDLE--><script src="boot.js"></script></body>', TERMINAL, { version: 'v', built: 1, shellMin: 1, fonts: [] })
  assert.ok(html.indexOf('<script src="transit-device.js"></script>') > html.indexOf('__transitBundle'))
  assert.ok(html.indexOf('transit-device.js') < html.indexOf('boot.js'))

  const base = mkdtempSync(join(tmpdir(), 'transit-dev-'))
  const shellDir = join(base, 'shell')
  const appDir = join(base, 'app')
  const tvDir = join(base, 'tv')
  mkdirSync(shellDir)
  mkdirSync(appDir)
  copyFileSync(join(ROOT, 'tizen/boot.js'), join(shellDir, 'boot.js'))
  writeFileSync(join(shellDir, 'index.html'), '<body><!--BUNDLE--><script src="boot.js"></script></body>')
  const r = assembleShell({ shellDir, appDir, tvDir, app: TERMINAL, jsBuf: Buffer.from('x'), cssBuf: Buffer.from('y'), shellMin: 1, env: { TRANSIT_DEVICE_KEY: 'secret-key-9' } })
  assert.equal(r.device, true)
  assert.equal(run(readFileSync(join(appDir, 'transit-device.js'), 'utf8')), 'secret-key-9')
  for (const f of readdirSync(tvDir)) assert.ok(!readFileSync(join(tvDir, f), 'utf8').includes('secret-key-9'), f)
  assert.ok(!existsSync(join(tvDir, 'transit-device.js')))
  const none = assembleShell({ shellDir, appDir, tvDir, app: TERMINAL, jsBuf: Buffer.from('x'), cssBuf: Buffer.from('y'), shellMin: 2, env: {} })
  assert.equal(none.device, false)
  assert.deepEqual(none.errors, [])
  assert.equal(run(readFileSync(join(appDir, 'transit-device.js'), 'utf8')), null)
  rmSync(base, { recursive: true, force: true })

  // wgt.mjs: a key at package time wins; without one the built file stays; no file -> a null one
  const built = [{ name: 'boot.js', data: Buffer.from('b') }, { name: 'transit-device.js', data: Buffer.from(deviceScript('from-build')) }]
  const a = withDeviceKey(built, 'from-wgt')
  assert.equal(run(a.entries.find((e) => e.name === 'transit-device.js').data.toString()), 'from-wgt')
  assert.equal(a.hasKey, true)
  const b = withDeviceKey(built, undefined)
  assert.equal(run(b.entries.find((e) => e.name === 'transit-device.js').data.toString()), 'from-build')
  const c = withDeviceKey([{ name: 'boot.js', data: Buffer.from('b') }], '')
  assert.equal(c.hasKey, false)
  assert.deepEqual(c.entries.map((e) => e.name), ['boot.js', 'transit-device.js'])
})
