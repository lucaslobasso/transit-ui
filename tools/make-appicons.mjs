#!/usr/bin/env node
// Generates the transit app-icon family into appicons/<app>/ (node only, zero npm deps).
// Usage: node tools/make-appicons.mjs [terminal|station|line|all]   (default: all)
//
// Per app: favicon.svg, mark.svg, icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png,
// <app>.ico (16/24/32/48/64/256), tray-16/20/24/32.png, tray.ico, tizen/icon.png (+ Seller Office artwork).
// Plus appicons/preview.html. Output is deterministic: same input, same bytes.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rasterize, toSvg, unionBounds } from './appicons/scene.mjs'
import { encodePng, encodeIco, inspectIco, inspectPng } from './appicons/png.mjs'
import { APPS, NEUTRAL, tileScene, bleedScene, markScene, wideScene, smallScene, glyph } from './appicons/design.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outRoot = join(root, 'appicons')

const arg = (process.argv[2] ?? 'all').toLowerCase()
const apps = arg === 'all' ? Object.keys(APPS) : [arg]
for (const a of apps) {
  if (!APPS[a]) {
    console.error(`Unknown app "${a}". Use one of: ${Object.keys(APPS).join(', ')}, all`)
    process.exit(1)
  }
}

const ss = (size) => (size <= 64 ? 8 : size <= 256 ? 6 : 5) // supersamples per axis
const png = (scene, w, h = w, opts = {}) => encodePng(w, h, rasterize(scene, w, h, { ss: ss(Math.min(w, h)), ...opts }), opts)

// Full-glyph tile down to 48 px; below that the pixel-grid redraw takes over.
const ICO_SIZES = [16, 24, 32, 48, 64, 256]
const TRAY_SIZES = [16, 20, 24, 32]
const appIcoPng = (app, size) => (size < 48 ? png(smallScene(app, size, 'tile'), size) : png(tileScene(app), size))

// Glyph-proportion presets per target (glyph scale inside the 512 grid).
const K_MASKABLE = 0.74 // inside the 80% safe circle with room to spare
const K_APPLE = 0.9
const K_TIZEN = 0.9

function write(path, data) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
  return path
}

const written = []
for (const app of apps) {
  const dir = join(outRoot, app)
  const t0 = Date.now()
  const out = (name, data) => written.push(write(join(dir, name), data))

  out('favicon.svg', toSvg(tileScene(app)))
  // mark.svg: tight square viewBox around the glyph, so it can be sized like any UI icon.
  const g = glyph(app)
  const [x0, y0, x1, y1] = unionBounds([...g.accent, ...g.light])
  const side = Math.max(x1 - x0, y1 - y0)
  const vb = [(x0 + x1) / 2 - side / 2, (y0 + y1) / 2 - side / 2, side, side].map((v) => Math.round(v * 100) / 100).join(' ')
  out('mark.svg', toSvg(markScene(app), { viewBox: vb }))

  out('icon-192.png', png(tileScene(app), 192))
  out('icon-512.png', png(tileScene(app), 512))
  out('maskable-512.png', png(bleedScene(app, { k: K_MASKABLE }), 512, 512, { opaque: true }))
  out('apple-touch-icon.png', png(bleedScene(app, { k: K_APPLE }), 180, 180, { opaque: true }))

  // Tizen: config.xml <icon src="icon.png"/>; the launcher scales it, a square full-bleed image survives
  // Smart Hub's squircle mask. Seller Office artwork (512x423 RGB, 1920x1080 RGBA logo + RGB background).
  out('tizen/icon.png', png(bleedScene(app, { k: K_TIZEN }), 512, 512, { opaque: true }))
  out('tizen/store-logo-512x423.png', png(wideScene(app, 512, 423, { k: 0.74 }), 512, 423, { opaque: true }))
  out('tizen/store-logo-1920x1080.png', encodePng(1920, 1080, rasterize(wideScene(app, 1920, 1080, { k: 1.6, glyphOnly: true }), 1920, 1080, { ss: 4 })))
  out('tizen/store-bg-1920x1080.png', encodePng(1920, 1080, rasterize({ ...wideScene(app, 1920, 1080), layers: wideScene(app, 1920, 1080).layers.slice(0, 2) }, 1920, 1080, { ss: 1 }), { opaque: true }))

  out(`${app}.ico`, encodeIco(ICO_SIZES.map((size) => ({ size, png: appIcoPng(app, size) }))))

  const tray = TRAY_SIZES.map((size) => ({ size, png: png(smallScene(app, size, 'tray'), size) }))
  for (const t of tray) out(`tray-${t.size}.png`, t.png)
  out('tray.ico', encodeIco(tray))

  // Self-check: every PNG decodes with valid CRCs, every ICO directory matches its images.
  inspectPng(readFileSync(join(dir, 'icon-512.png')))
  const ico = inspectIco(readFileSync(join(dir, `${app}.ico`)))
  const trayIco = inspectIco(readFileSync(join(dir, 'tray.ico')))
  console.log(`${app}: ${app}.ico [${ico.map((e) => e.size).join(',')}] tray.ico [${trayIco.map((e) => e.size).join(',')}] (${Date.now() - t0} ms)`)
}

written.push(write(join(outRoot, 'preview.html'), previewHtml()))
console.log(`Wrote ${written.length} files under ${outRoot}`)

function previewHtml() {
  const all = Object.keys(APPS)
  const hexc = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('')
  // mark.svg inlined (an <img> cannot inherit currentColor); read from disk, written above or earlier.
  const mark = (app) => {
    try {
      return readFileSync(join(outRoot, app, 'mark.svg'), 'utf8').trim()
    } catch {
      return ''
    }
  }
  const fig = (src, size, cap, cls = '') =>
    `<figure><img src="${src}" width="${size}" height="${size}"${cls ? ` class="${cls}"` : ''} alt=""><figcaption>${cap}</figcaption></figure>`
  const col = (app) => {
    const a = APPS[app]
    const accent = hexc(a.accent)
    const m = mark(app)
    return `<section class="app" style="--accent:${accent}">
  <h2><span class="m" style="width:22px;height:22px">${m}</span>${a.name} <code>${accent}</code></h2>
  <div class="row">${fig(`${app}/icon-512.png`, 160, 'icon-512')}${fig(`${app}/maskable-512.png`, 160, 'maskable, circle mask', 'mask-circle')}</div>
  <div class="row">${fig(`${app}/apple-touch-icon.png`, 96, 'apple-touch 180', 'mask-ios')}${fig(`${app}/tizen/icon.png`, 96, 'tizen icon.png', 'mask-squircle')}${fig(`${app}/favicon.svg`, 96, 'favicon.svg')}</div>
  <div class="row"><figure><img src="${app}/tizen/store-logo-512x423.png" width="200" height="165" alt=""><figcaption>Seller Office 512x423</figcaption></figure></div>
  <h3>favicon.svg 16 &ndash; 256</h3>
  <div class="row sizes">${[16, 20, 24, 32, 48, 64, 96, 128, 192, 256].map((s) => `<img src="${app}/favicon.svg" width="${s}" height="${s}" title="${s}px" alt="">`).join('')}</div>
  <h3>Raster 1:1 (tray 16/20/24/32, icon-192 at 48)</h3>
  <div class="row sizes px">${[16, 20, 24, 32].map((s) => `<img src="${app}/tray-${s}.png" width="${s}" height="${s}" alt="">`).join('')}<img src="${app}/icon-192.png" width="48" height="48" alt=""></div>
  <h3>Tray at 4x</h3>
  <div class="row sizes px">${[16, 20, 24, 32].map((s) => `<img src="${app}/tray-${s}.png" width="${s * 4}" height="${s * 4}" alt="">`).join('')}</div>
  <h3>mark.svg (currentColor)</h3>
  <div class="row sizes marks">${[16, 24, 32, 48, 96].map((s) => `<span class="m" style="width:${s}px;height:${s}px">${m}</span>`).join('')}
    <span class="navchip"><span class="m" style="width:22px;height:22px">${m}</span>${a.name}</span></div>
</section>`
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Transit app icons</title>
<link rel="icon" href="terminal/favicon.svg" type="image/svg+xml">
<style>
  :root { --bg: ${hexc(NEUTRAL.bg)}; --s2: ${hexc(NEUTRAL.s2)}; --text: ${hexc(NEUTRAL.text)}; --muted: #8b919d; color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 14px/1.4 ui-monospace, "Fira Code", Consolas, monospace; }
  header { padding: 24px 16px 8px; max-width: 1400px; margin: 0 auto; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  header p { color: var(--muted); margin: 0; }
  .theme { padding: 16px; }
  .theme.light { background: #f3f2ef; color: #1b1d22; --muted: #5d636e; --s2: #e3e2de; }
  .theme > h2 { max-width: 1400px; margin: 8px auto 12px; font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
  .family { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; max-width: 1400px; margin: 0 auto; }
  .app { border: 1px solid rgba(127,127,127,.2); border-radius: 16px; padding: 16px; min-width: 0; }
  .app h2 { display: flex; align-items: center; gap: 10px; font-size: 16px; margin: 0 0 12px; }
  .app h2 code { color: var(--muted); font-size: 12px; font-weight: 400; }
  .app h3 { font-size: 11px; font-weight: 500; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); margin: 16px 0 8px; }
  .row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; margin-bottom: 12px; }
  figure { margin: 0; display: grid; gap: 6px; justify-items: center; }
  figure img, .sizes img { max-width: 100%; height: auto; display: block; }
  figcaption { font-size: 11px; color: var(--muted); }
  .mask-circle { border-radius: 50%; }
  .mask-ios { border-radius: 22.5%; }
  .mask-squircle { border-radius: 28%; }
  .px img { image-rendering: pixelated; }
  .m { display: inline-block; flex: none; color: var(--accent); }
  .m svg { width: 100%; height: 100%; display: block; }
  .theme.light .marks > .m { color: #1b1d22; }
  .navchip { display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 10px; background: var(--s2); }
</style>
</head>
<body>
<header><h1>Transit app icons</h1><p>Generated by <code>node tools/make-appicons.mjs</code>. Squircle tile, surface gradient, accent glow; one accent + one light element per glyph.</p></header>
<div class="theme dark"><h2>On dark</h2><div class="family">${all.map(col).join('\n')}</div></div>
<div class="theme light"><h2>On light</h2><div class="family">${all.map(col).join('\n')}</div></div>
</body>
</html>
`
}
