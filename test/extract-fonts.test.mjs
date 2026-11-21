// Tests for tools/extract-fonts.mjs (vendored to each app as src/ui/transit/extract-fonts.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dropFallbacks, extractFonts, findUrls, fontKind } from '../tools/extract-fonts.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const FONTS = join(ROOT, 'fonts')
const TOOL = join(ROOT, 'tools', 'extract-fonts.mjs')
const b64 = (f) => readFileSync(join(FONTS, f)).toString('base64')
const tmp = () => mkdtempSync(join(tmpdir(), 'xf-'))

// What Vite's library build makes of src/fonts.css: minified, unquoted data: URLs.
function viteCss(weights = [400, 500, 600, 700]) {
  return weights.map((w) =>
    `@font-face{font-family:Fira Code;font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b64(`FiraCode-${w}.woff2`)}) format("woff2"),url(data:font/woff;base64,${b64(`FiraCode-${w}.woff`)}) format("woff")}`,
  ).join('') + 'body{font-family:Fira Code,monospace;background:url(data:image/svg+xml;utf8,%3Csvg%3E%3C/svg%3E)}'
}

test('findUrls / fontKind read quoted, unquoted and data URLs', () => {
  const u = findUrls(`a{b:url( "x.png" )} c{d:url(data:font/woff2;base64,AA==)} e{f:URL('y.woff?v=1')}`)
  assert.deepEqual(u.map((x) => x.value), ['x.png', 'data:font/woff2;base64,AA==', 'y.woff?v=1'])
  assert.equal(fontKind('data:font/woff2;base64,AA'), 'woff2')
  assert.equal(fontKind('data:application/font-woff;base64,AA'), 'woff')
  assert.equal(fontKind('data:application/x-font-truetype;base64,AA'), 'ttf')
  assert.equal(fontKind('data:image/png;base64,AA'), null)
  assert.equal(fontKind('fonts/a.woff2?x'), 'woff2')
})

test('extracts every inlined face under its vendored name, keeps woff by default', () => {
  const out = tmp()
  try {
    const r = extractFonts(viteCss(), { outDir: out, fontsSource: FONTS })
    assert.equal(r.files.length, 8)
    assert.ok(r.files.includes('FiraCode-700.woff2'))
    assert.equal(r.dropped, 0)
    assert.match(r.css, /url\("fonts\/FiraCode-400\.woff2"\) format\("woff2"\),url\("fonts\/FiraCode-400\.woff"\)/)
    assert.doesNotMatch(r.css, /data:font/)
    assert.match(r.css, /data:image\/svg\+xml/) // non-font data: URLs stay
    assert.deepEqual(readFileSync(join(out, 'fonts', 'FiraCode-600.woff2')), readFileSync(join(FONTS, 'FiraCode-600.woff2')))
    assert.ok(existsSync(join(out, 'fonts', 'OFL.txt')))
  } finally { rmSync(out, { recursive: true, force: true }) }
})

test('--woff2-only drops the woff fallbacks (minified and pretty CSS)', () => {
  const out = tmp()
  try {
    const r = extractFonts(viteCss([400, 700]), { outDir: out, woff2Only: true, fontsSource: FONTS })
    assert.deepEqual(r.files.sort(), ['FiraCode-400.woff2', 'FiraCode-700.woff2'])
    assert.equal(r.dropped, 2)
    assert.doesNotMatch(r.css, /woff"\)|\.woff"/)
    assert.match(r.css, /src:url\("fonts\/FiraCode-400\.woff2"\) format\("woff2"\)\}/)
    assert.deepEqual(readdirSync(join(out, 'fonts')).sort(), ['FiraCode-400.woff2', 'FiraCode-700.woff2', 'OFL.txt'])
  } finally { rmSync(out, { recursive: true, force: true }) }
  const pretty = '@font-face {\n  font-family: "X";\n  src: local("X"), url("a.woff2") format("woff2"),\n       url("a.woff") format("woff");\n}\n@font-face { font-family: "Y"; src: url("y.woff") format("woff"); }'
  const d = dropFallbacks(pretty)
  assert.equal(d.dropped, 1)
  assert.match(d.css, /src: local\("X"\), url\("a\.woff2"\) format\("woff2"\);\n\}/)
  assert.match(d.css, /src: url\("y\.woff"\) format\("woff"\); \}/) // no woff2 in the list: kept
})

test('unknown fonts get a content-hash name; duplicates are written once', () => {
  const out = tmp()
  try {
    const data = Buffer.from('not really a font').toString('base64')
    const css = `@font-face{src:url("data:font/woff2;base64,${data}")}@font-face{src:url(data:font/woff2;base64,${data})}`
    const r = extractFonts(css, { outDir: out, fontsSource: null })
    assert.equal(r.files.length, 1)
    assert.match(r.files[0], /^font-[0-9a-f]{10}\.woff2$/)
    assert.equal(r.css.split(r.files[0]).length, 3)
    assert.equal(existsSync(join(out, 'fonts', 'OFL.txt')), false)
  } finally { rmSync(out, { recursive: true, force: true }) }
})

test('fails on relative or root-relative url()s that do not resolve', () => {
  const out = tmp()
  try {
    assert.throws(() => extractFonts('a{background:url(img/missing.png)}', { outDir: out }), /img\/missing\.png/)
    assert.throws(() => extractFonts('a{background:url(/icons/x.png)}', { outDir: out }), /root-relative/)
    mkdirSync(join(out, 'img'))
    writeFileSync(join(out, 'img', 'ok.png'), '')
    const r = extractFonts('a{background:url("img/ok.png?v=2#x")}b{c:url(https://x/y.png)}d{e:url(#f)}', { outDir: out })
    assert.equal(r.files.length, 0)
    // write:false only computes: nothing written, no file checks.
    const dry = extractFonts(viteCss([400]), { outDir: join(out, 'nope'), write: false, fontsSource: FONTS })
    assert.equal(dry.files.length, 2)
    assert.equal(existsSync(join(out, 'nope')), false)
  } finally { rmSync(out, { recursive: true, force: true }) }
})

test('CLI: <app.css> <outDir> [--woff2-only]', () => {
  const dir = tmp()
  try {
    const src = join(dir, 'build')
    mkdirSync(src)
    writeFileSync(join(src, 'app.css'), viteCss())
    const app = join(dir, 'app')
    const ok = spawnSync(process.execPath, [TOOL, join(src, 'app.css'), app, '--woff2-only'], { encoding: 'utf8' })
    assert.equal(ok.status, 0, ok.stderr)
    assert.match(ok.stdout, /4 font file\(s\).*4 fallback src entries dropped/)
    const css = readFileSync(join(app, 'app.css'), 'utf8')
    assert.ok(css.length < 2000)
    assert.equal(readdirSync(join(app, 'fonts')).filter((f) => f.endsWith('.woff2')).length, 4)
    writeFileSync(join(src, 'bad.css'), 'a{b:url(gone.png)}')
    const bad = spawnSync(process.execPath, [TOOL, join(src, 'bad.css'), app], { encoding: 'utf8' })
    assert.equal(bad.status, 1)
    assert.match(bad.stderr, /gone\.png/)
    const usage = spawnSync(process.execPath, [TOOL], { encoding: 'utf8' })
    assert.equal(usage.status, 2)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
