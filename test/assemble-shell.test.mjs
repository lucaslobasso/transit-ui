// Tests for tizen/assemble-shell.mjs (the shared part of an app's Tizen assemble step).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import {
  assembleShell, builtTime, compatGuard, deviceScript, injectBundle, normalizeAppConfig, previewConfig, previewEndpoint, sha256,
  shellVersionOf, uiVersion,
} from '../tizen/assemble-shell.mjs'
import { deviceKeyOf, wgtNameOf, withDeviceKey, withPreview } from '../tizen/wgt.mjs'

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
  assert.equal(r.shellVersion, 3)
  assert.equal(r.preview, null)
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

// Smart Hub Preview (0.6.0, SHELL_VERSION 3): TRANSIT_PREVIEW_URL goes into config.xml.
const CONFIG = `<?xml version="1.0" encoding="UTF-8"?>
<widget xmlns="http://www.w3.org/ns/widgets" xmlns:tizen="http://tizen.org/ns/widgets" id="x" version="0.1.0">
  <tizen:application id="TerminalTv.Terminal" package="TerminalTv" required_version="5.0"/>
  <content src="index.html"/>
</widget>
`

test('previewEndpoint: appends the URL-encoded device key as k, keeps a query and a hash', () => {
  assert.equal(previewEndpoint('http://192.168.0.223:7335/tv/preview.json', null), 'http://192.168.0.223:7335/tv/preview.json')
  assert.equal(previewEndpoint(' http://h:1/tv/preview.json ', ''), 'http://h:1/tv/preview.json')
  assert.equal(previewEndpoint('http://h:1/tv/preview.json', 'a b&c=d/+'), 'http://h:1/tv/preview.json?k=a%20b%26c%3Dd%2F%2B')
  assert.equal(previewEndpoint('https://h/p?x=1#f', 'k1'), 'https://h/p?x=1&k=k1#f')
  for (const bad of ['', 'ftp://h/p', '/tv/preview.json', 'http://', 'http://h/a b', null]) assert.throws(() => previewEndpoint(bad, 'k'), /TRANSIT_PREVIEW_URL/, String(bad))
})

test('previewConfig: adds the metadata + eden_resume app-control before </widget>, escaped, idempotent', () => {
  const out = previewConfig(CONFIG, 'http://h:7335/tv/preview.json?x=1&k=a%26b')
  assert.ok(out.includes('<tizen:metadata key="http://samsung.com/tv/metadata/use.preview" value="endpoint_URL=http://h:7335/tv/preview.json?x=1&amp;k=a%26b"/>'))
  assert.ok(out.includes('<tizen:src name="index.html" reload="disable"/>'))
  assert.ok(out.includes('<tizen:operation name="http://samsung.com/appcontrol/operation/eden_resume"/>'))
  assert.ok(out.indexOf('use.preview') > out.indexOf('<content'))
  assert.ok(out.trimEnd().endsWith('</widget>'))
  assert.ok(out.startsWith(CONFIG.slice(0, CONFIG.indexOf('</widget>'))))
  // a second run replaces the block; null removes it and gives back the original
  const again = previewConfig(out, 'http://other/p')
  assert.equal(again.split('use.preview').length, 2)
  assert.ok(again.includes('endpoint_URL=http://other/p"'))
  assert.equal(previewConfig(again, null), CONFIG)
  assert.equal(previewConfig(CONFIG, null), CONFIG)
  // CRLF files stay CRLF
  const crlf = previewConfig(CONFIG.replace(/\n/g, '\r\n'), 'http://h/p')
  assert.ok(!/[^\r]\n/.test(crlf))
  assert.throws(() => previewConfig('<widget>', 'http://h/p'), /<\/widget>/)
  assert.throws(() => previewConfig('<widget></widget>', 'http://h/p'), /xmlns:tizen/)
})

test('assembleShell: TRANSIT_PREVIEW_URL writes the preview block with ?k=; unset leaves config.xml alone', () => {
  const base = mkdtempSync(join(tmpdir(), 'transit-prev-'))
  const shellDir = join(base, 'shell')
  const appDir = join(base, 'app')
  const tvDir = join(base, 'tv')
  mkdirSync(shellDir)
  mkdirSync(appDir)
  copyFileSync(join(ROOT, 'tizen/boot.js'), join(shellDir, 'boot.js'))
  writeFileSync(join(shellDir, 'index.html'), '<body><!--BUNDLE--><script src="boot.js"></script></body>')
  writeFileSync(join(appDir, 'config.xml'), CONFIG)
  const args = { shellDir, appDir, tvDir, app: TERMINAL, jsBuf: Buffer.from('x'), cssBuf: Buffer.from('y'), shellMin: 1 }
  const plain = assembleShell({ ...args, env: { TRANSIT_DEVICE_KEY: 'key-1' } })
  assert.equal(plain.preview, null)
  assert.equal(readFileSync(join(appDir, 'config.xml'), 'utf8'), CONFIG)
  const r = assembleShell({ ...args, env: { TRANSIT_DEVICE_KEY: 'key 1', TRANSIT_PREVIEW_URL: 'http://192.168.0.223:7335/tv/preview.json' } })
  assert.deepEqual(r.errors, [])
  assert.equal(r.preview, 'http://192.168.0.223:7335/tv/preview.json?k=key%201')
  const xml = readFileSync(join(appDir, 'config.xml'), 'utf8')
  assert.ok(xml.includes('value="endpoint_URL=http://192.168.0.223:7335/tv/preview.json?k=key%201"'))
  for (const f of readdirSync(tvDir)) assert.ok(!readFileSync(join(tvDir, f), 'utf8').includes('key%201'), f)
  const noKey = assembleShell({ ...args, env: { TRANSIT_PREVIEW_URL: 'http://h/tv/preview.json' } })
  assert.equal(noKey.preview, 'http://h/tv/preview.json')
  assert.equal(readFileSync(join(appDir, 'config.xml'), 'utf8').split('use.preview').length, 2)
  const bad = assembleShell({ ...args, env: { TRANSIT_PREVIEW_URL: 'nope' } })
  assert.equal(bad.errors.length, 1)
  assert.match(bad.errors[0], /Smart Hub Preview/)
  rmSync(join(appDir, 'config.xml'))
  assert.match(assembleShell({ ...args, env: { TRANSIT_PREVIEW_URL: 'http://h/p' } }).errors[0], /config\.xml/)
  rmSync(base, { recursive: true, force: true })
})

test('wgt.mjs withPreview: the package-time URL with the packaged device key; unset keeps config.xml', () => {
  assert.equal(deviceKeyOf(deviceScript('k"1')), 'k"1')
  assert.equal(deviceKeyOf(deviceScript(null)), null)
  assert.equal(deviceKeyOf('junk'), null)
  const entries = withDeviceKey([{ name: 'config.xml', data: Buffer.from(CONFIG) }], 'pkg-key').entries
  const same = withPreview(entries, undefined)
  assert.equal(same.entries, entries)
  assert.equal(same.preview, null)
  const w = withPreview(entries, 'http://h:7335/tv/preview.json')
  assert.equal(w.preview, 'http://h:7335/tv/preview.json?k=pkg-key')
  assert.ok(w.entries.find((e) => e.name === 'config.xml').data.toString().includes('endpoint_URL=http://h:7335/tv/preview.json?k=pkg-key"'))
  assert.deepEqual(w.entries.map((e) => e.name), entries.map((e) => e.name))
  assert.throws(() => withPreview([{ name: 'boot.js', data: Buffer.from('') }], 'http://h/p'), /config\.xml/)
})
