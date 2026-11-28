// Measures the glyph-to-tile proportions of every generated app icon raster (icon PNGs, every .ico / tray.ico entry,
// tray PNGs) and compares them to icon-512. Used by test/appicons.test.mjs; `node tools/appicon-ratios.mjs` prints the table.
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'appicons')

/** Decodes an 8-bit RGB/RGBA non-interlaced PNG into { w, h, px } (straight RGBA). */
export function decodePng(buf) {
  let p = 8, w = 0, h = 0, bpp = 4
  const idat = []
  while (p < buf.length) {
    const len = buf.readUInt32BE(p)
    const t = buf.toString('ascii', p + 4, p + 8)
    const d = buf.subarray(p + 8, p + 8 + len)
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bpp = d[9] === 6 ? 4 : 3 }
    if (t === 'IDAT') idat.push(d)
    p += 12 + len
  }
  const raw = inflateSync(Buffer.concat(idat))
  const st = w * bpp
  const px = new Uint8Array(w * h * 4)
  let prev = new Uint8Array(st)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (st + 1)]
    const line = new Uint8Array(raw.subarray(y * (st + 1) + 1, (y + 1) * (st + 1)))
    for (let i = 0; i < st; i++) {
      const a = i >= bpp ? line[i - bpp] : 0
      const b = prev[i]
      const c = i >= bpp ? prev[i - bpp] : 0
      let v = line[i]
      if (f === 1) v += a
      else if (f === 2) v += b
      else if (f === 3) v += (a + b) >> 1
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c }
      line[i] = v & 255
    }
    for (let x = 0; x < w; x++) px.set([line[x * bpp], line[x * bpp + 1], line[x * bpp + 2], bpp === 4 ? line[x * bpp + 3] : 255], (y * w + x) * 4)
    prev = line
  }
  return { w, h, px }
}

/** PNG images inside an .ico: [{ size, png }]. */
export function icoImages(buf) {
  const n = buf.readUInt16LE(4)
  return Array.from({ length: n }, (_, i) => {
    const e = 6 + i * 16
    const size = buf[e] || 256
    const len = buf.readUInt32LE(e + 8)
    const off = buf.readUInt32LE(e + 12)
    return { size, png: buf.subarray(off, off + len) }
  })
}

/** Edge estimate with sub-pixel partial coverage: profile `m` (0..1 per column/row) -> [lo, hi] in pixels. */
function extent(m) {
  let lo = m.findIndex((v) => v > 0.08)
  let hi = m.length - 1 - [...m].reverse().findIndex((v) => v > 0.08)
  if (lo < 0) return [0, 0]
  return [lo + (1 - Math.min(1, m[lo])), hi + Math.min(1, m[hi])]
}

/**
 * Glyph box relative to the tile box, as fractions: { w, h, cx, cy } (centre offsets from the tile centre).
 * Glyph = the white shape (min channel well above the tile's colours), tile = opaque pixels.
 */
export function measure({ w, h, px }) {
  const cols = new Float64Array(w), rows = new Float64Array(h), tc = new Float64Array(w), tr = new Float64Array(h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4
    const a = px[o + 3] / 255
    const g = Math.max(0, Math.min(1, (Math.min(px[o], px[o + 1], px[o + 2]) - 60) / 165)) * a
    cols[x] = Math.max(cols[x], g); rows[y] = Math.max(rows[y], g)
    tc[x] = Math.max(tc[x], a); tr[y] = Math.max(tr[y], a)
  }
  const [gx0, gx1] = extent(cols), [gy0, gy1] = extent(rows), [tx0, tx1] = extent(tc), [ty0, ty1] = extent(tr)
  const tw = tx1 - tx0, th = ty1 - ty0
  return { w: (gx1 - gx0) / tw, h: (gy1 - gy0) / th, cx: ((gx0 + gx1) / 2 - (tx0 + tx1) / 2) / tw, cy: ((gy0 + gy1) / 2 - (ty0 + ty1) / 2) / th }
}

/** Every measurable raster of an app: [{ name, size, ...ratios }]. */
export function measureApp(app) {
  const dir = join(root, app)
  const out = []
  const add = (name, size, png) => out.push({ name, size, ...measure(decodePng(png)) })
  for (const f of ['icon-192.png', 'icon-512.png']) add(f, f.includes('512') ? 512 : 192, readFileSync(join(dir, f)))
  for (const s of [16, 20, 24, 32]) add(`tray-${s}.png`, s, readFileSync(join(dir, `tray-${s}.png`)))
  for (const f of [`${app}.ico`, 'tray.ico']) {
    if (!existsSync(join(dir, f))) continue
    for (const e of icoImages(readFileSync(join(dir, f)))) add(`${f}[${e.size}]`, e.size, e.png)
  }
  return out
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const app of ['terminal', 'tube', 'line']) {
    console.log(app)
    for (const m of measureApp(app)) console.log(`  ${m.name.padEnd(18)} w ${m.w.toFixed(3)}  h ${m.h.toFixed(3)}  dx ${m.cx.toFixed(3)}  dy ${m.cy.toFixed(3)}`)
  }
}
