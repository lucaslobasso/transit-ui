// The transit app-icon family: palette, glyphs and scene builders. Every output is built from these.
//
// The style is Taskbar Glance's (and Claude Taskbar's): the tile of Claude's desktop app icon in the app's hue.
//   - tile: squircle (superellipse n=4.5, fitted to the claude.exe tile Glance uses, ~92% of the frame), a very
//     dark base and a big soft glow rising from the bottom, both Claude's tile colours moved to the app's accent
//     hue (Glance's tint(): same saturation and value, new hue). Full-bleed variants (maskable, Apple, Tizen)
//     drop the squircle.
//   - glyph: white, with Glance's depth: ~15% darker from its top to its bottom plus an inner shadow over the
//     bottom half; the shade is white pulled toward the tile's hue. 44-unit strokes / 30-unit corner radii,
//     fitted to the same optical box (~280 x 210) and centred by its bounds. Its two parts (the old accent and
//     light elements) are separate shapes, so no gap is needed between them.
//   - small glyph: a 16-unit pixel-grid redraw (2-px bars) for 16-32 px, white on the same tinted tile.
import { roundedPolygon, unionBounds, transform, transformPaint, phi } from './scene.mjs'

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

export const NEUTRAL = {
  bg: rgb('#0e1015'),
  s1: rgb('#161920'),
  s2: rgb('#1f232c'),
  s3: rgb('#2a2f3a'),
  text: rgb('#ecebe8'),
}
const WHITE = [255, 255, 255]

// ---------- Glance's tint: Claude's tile colours moved to another hue ----------

function rgbToHsv([r, g, b]) {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [((h * 60) + 360) % 360, max ? d / max : 0, max]
}

function hsvToRgb([h, s, v]) {
  const f = (n) => {
    const k = (n + h / 60) % 6
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255)
  }
  return [f(5), f(3), f(1)]
}

/** `c` with its hue replaced by `hue`, keeping saturation and value (make_icon.py's tint()). */
export const tint = (c, hue) => {
  const [, s, v] = rgbToHsv(c)
  return hsvToRgb([hue, s, v])
}

// Glance's sources: Claude's tile base and glow (dark browns) and the glyph's full shade (white leaning blue).
const CLAUDE_BASE = [19, 11, 5]
const CLAUDE_GLOW = [84, 46, 31]
const GLANCE_SHADOW = [190, 205, 228]

/** Share of the identity colour's value the glow reaches (Claude's own glow is much dimmer than its accent). */
const GLOW_V = 0.9

/**
 * The tile and glyph colours of an app. The base is Glance's dark tint at the identity hue; the glow is the identity
 * colour itself (its saturation and value, scaled by GLOW_V) so the tile reads as that colour; the glyph shade is
 * white pulled toward the hue.
 */
export function palette(app) {
  const [hue, sat, val] = rgbToHsv(APPS[app].identity)
  return {
    hue,
    base: tint(CLAUDE_BASE, hue),
    glow: hsvToRgb([hue, sat, Math.min(1, val * GLOW_V)]),
    shade: tint(GLANCE_SHADOW, hue),
  }
}

// `identity` is the first colour of the app's Coolors palette (docs/palettes.md); src/accents/<app>.css derives the UI accent from it.
export const APPS = {
  terminal: { name: 'Terminal', identity: rgb('#477998') },
  tube: { name: 'Tube', identity: rgb('#6f1a07') },
  line: { name: 'Line', identity: rgb('#4c956c') },
}

const STROKE = 44
const C = 256 // grid centre

// ---------- full glyphs (accent shapes + light shapes), drawn roughly, then centred by bounds ----------

const GLYPHS = {
  // `>_` where the prompt is a play button: a rounded play triangle and a blinking-cursor bar on its baseline.
  terminal: () => ({
    accent: [roundedPolygon([[140, 132], [140, 348], [328, 240]], 30)],
    light: [{ t: 'stroke', pts: [[330, 348 - STROKE / 2], [398, 348 - STROKE / 2]], w: STROKE }],
    nudge: [6, 0], // the triangle's mass sits left of its bounds centre
  }),
  // Equalizer: four bottom-aligned bars, the tallest one lit.
  tube: () => {
    const base = 352 - STROKE / 2
    const xs = [148, 220, 292, 364]
    const tops = [250, 140, 196, 276]
    const bars = xs.map((x, i) => ({ t: 'stroke', pts: [[x, tops[i]], [x, base]], w: STROKE }))
    return { accent: [bars[0], bars[2], bars[3]], light: [bars[1]], nudge: [0, 0] }
  },
  // A single hand-drawn-looking squiggle: 2 periods of a sine, horizontal, round caps (a "line").
  line: () => ({
    accent: [{ t: 'stroke', pts: squiggle(120, 392, 256, 46, 2), w: STROKE }],
    light: [],
    nudge: [0, 0],
  }),
}

/** Polyline of a sine wave from x0 to x1 around y = cy: `periods` periods, amplitude `amp`, starting downward. */
function squiggle(x0, x1, cy, amp, periods, n = 72) {
  const pts = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    pts.push([x0 + (x1 - x0) * t, cy + amp * Math.sin(2 * Math.PI * periods * t)])
  }
  return pts
}

// 'union' is a design-level helper: expand it into separate layers with the same paint.
const flat = (shapes) => shapes.flatMap((s) => (s.t === 'union' ? s.parts : [s]))

const FIT = [272, 244] // glyph box (w, h) at k = 1 in the 512 grid

/** Glyph shapes centred on (256, 256) and scaled by k about the centre. */
export function glyph(app, k = 1) {
  const g = GLYPHS[app]()
  const accent = flat(g.accent)
  const light = flat(g.light)
  const [x0, y0, x1, y1] = unionBounds([...accent, ...light])
  const dx = C - (x0 + x1) / 2 + g.nudge[0]
  const dy = C - (y0 + y1) / 2 + g.nudge[1]
  // Fit every glyph to the same optical box (Glance's glyph is 0.63 x 0.56 of its tile; ours carry heavier strokes,
  // so the box is a little smaller: 0.58 x 0.52 of the 470-unit tile), then apply the target's own scale k.
  const fit = Math.min(FIT[0] / (x1 - x0), FIT[1] / (y1 - y0))
  const place = (s) => transform(transform(s, 1, dx - C, dy - C), k * fit, C, C)
  return { accent: accent.map(place), light: light.map(place) }
}

function glyphLayers(app, k) {
  const g = glyph(app, k)
  const shapes = [...g.accent, ...g.light]
  const [, y0, , y1] = unionBounds(shapes)
  // Inner-shadow blur: Glance's 0.03 of the frame, i.e. ~16.8 units of a 470-unit tile.
  const paint = { t: 'depth', y0, y1, light: WHITE, dark: palette(app).shade, sigma: 16.8 * k, shapes }
  return shapes.map((shape) => ({ shape, paint }))
}

// ---------- full icon scenes (512 x 512) ----------

// Fitted to the claude.exe tile in taskbar-glance's assets/icon.png (234 px of 256, n ~4.5).
export const TILE = { t: 'se', cx: C, cy: C, a: 235, b: 235, n: 4.5 }

/**
 * Glance's glow: a filled ellipse blurred by 0.12 of the frame, rising from below the tile. Drawn as an elliptical
 * radial gradient whose profile is a blurred edge (normal CDF across the rim), least-squares fitted to the
 * background of taskbar-glance's icon.png: relative to the tile box (x, y, side) centre (0.5, 1.1), radii
 * 0.5 x 0.4, edge blur 0.25 of the radius.
 */
function glowPaint(glow, x, y, side) {
  const rx = 0.5 * side
  const ry = 0.4 * side
  const q = 0.25
  const U = 2 // the gradient runs to 2 radii, where the glow is gone
  const stops = []
  for (let i = 0; i <= 20; i++) {
    const u = (i / 20) * U
    stops.push([u / U, glow, Math.round(phi((1 - u) / q) * 1000) / 1000])
  }
  // Drop the stops inside a flat run (fully on near the centre, gone past the rim): same picture, smaller SVG.
  const same = (i, j) => stops[i][2] === stops[j][2]
  const kept = stops.filter((_, i) => i === 0 || i === stops.length - 1 || !(same(i, i - 1) && same(i, i + 1)))
  return { t: 'radial', cx: x + 0.5 * side, cy: y + 1.1 * side, r: rx * U, sy: ry / rx, stops: kept }
}

/** Base + glow layers filling `shape`; (x, y, side) is the tile box the glow is placed in. */
function background(app, shape, x = 0, y = 0, side = 512) {
  const { base, glow } = palette(app)
  return [
    { shape, paint: { t: 'solid', c: base } },
    { shape, paint: glowPaint(glow, x, y, side) },
  ]
}

/** The standard icon: squircle tile with transparent corners (favicon, PWA "any", Windows .ico, brand mark). */
export function tileScene(app, { k = 1 } = {}) {
  return {
    w: 512,
    h: 512,
    layers: [...background(app, TILE, C - TILE.a, C - TILE.b, 2 * TILE.a), ...glyphLayers(app, k)],
  }
}

/** Full-bleed square (maskable, apple-touch, Tizen): the platform applies its own mask. */
export function bleedScene(app, { k = 0.8 } = {}) {
  const sq = { t: 'rect', x: 0, y: 0, w: 512, h: 512, r: 0 }
  return { w: 512, h: 512, layers: [...background(app, sq), ...glyphLayers(app, k)] }
}

/** The tile's own box, as an SVG viewBox (the brand mark is the tile, cropped to it). */
export const TILE_VIEWBOX = [C - TILE.a, C - TILE.b, 2 * TILE.a, 2 * TILE.b].join(' ')

/** A wide canvas (store artwork): background fills w x h, glyph centred at scale k. */
export function wideScene(app, w, h, { k = 1, glyphOnly = false } = {}) {
  // Re-centre the 512 design on the wide canvas.
  const dx = w / 2 - C
  const dy = h / 2 - C
  const layers = []
  if (!glyphOnly) {
    // The glow keeps its proportions to the canvas height, centred.
    layers.push(...background(app, { t: 'rect', x: 0, y: 0, w, h, r: 0 }, w / 2 - h / 2, 0, h))
  }
  for (const L of glyphLayers(app, k)) {
    layers.push({ shape: transform(L.shape, 1, dx, dy), paint: transformPaint(L.paint, 1, dx, dy) })
  }
  return { w, h, layers }
}

// ---------- small sizes: pixel-grid glyphs ----------

// Designed on a 16-unit grid; rects are snapped to whole pixels at every output size.
const SMALL = {
  terminal: () => [
    { t: 'tri', pts: [[3.5, 3], [3.5, 13], [11.5, 8]], r: 0.9 },
    { t: 'rect', x: 10, y: 11, w: 3.5, h: 2, r: 0.5 },
  ],
  tube: () => [
    { t: 'rect', x: 3, y: 7, w: 2, h: 6, r: 0.5 },
    { t: 'rect', x: 7, y: 3, w: 2, h: 10, r: 0.5 },
    { t: 'rect', x: 11, y: 9, w: 2, h: 4, r: 0.5 },
  ],
  // A 2-px wave, ~1.5 periods on the grid: round-capped polyline (drawn as a stroke, not snapped).
  line: () => [{ t: 'stroke', pts: squiggle(3.5, 12.5, 8, 2.1, 1.5, 48), w: 2 }],
}

function smallGlyph(app, size, inset) {
  const k = (size - 2 * inset) / 16
  const snap = (v) => Math.round(v)
  return flat(SMALL[app]()).map((s) => {
    if (s.t === 'rect') {
      const x0 = snap(inset + s.x * k)
      const y0 = snap(inset + s.y * k)
      const x1 = snap(inset + (s.x + s.w) * k)
      const y1 = snap(inset + (s.y + s.h) * k)
      return { t: 'rect', x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0), r: Math.min(s.r * k, 1.2) }
    }
    if (s.t === 'stroke') return { t: 'stroke', pts: s.pts.map(([x, y]) => [inset + x * k, inset + y * k]), w: s.w * k }
    if (s.t === 'poly') return { t: 'poly', pts: s.pts.map(([x, y]) => [inset + x * k, inset + y * k]), r: s.r * k }
    return roundedPolygon(s.pts.map(([x, y]) => [inset + x * k, inset + y * k]), s.r * k)
  })
}

/**
 * Small icon at `size` px (scene units = pixels): the tinted tile + white pixel-grid glyph, the same tile as the
 * big icon (and as the taskbar strips') with a lighter depth gradient on the glyph.
 *  style 'tray': the tile fills the frame (notification area).
 *  style 'tile': the tile at the big icon's proportion (the small entries of the app .ico).
 */
export function smallScene(app, size, style) {
  const { shade } = palette(app)
  const half = style === 'tray' ? size / 2 : (size * TILE.a) / 512
  const tile = { t: 'se', cx: size / 2, cy: size / 2, a: half, b: half, n: TILE.n }
  const layers = background(app, tile, size / 2 - half, size / 2 - half, 2 * half)
  const shapes = smallGlyph(app, size, 0)
  const [, y0, , y1] = unionBounds(shapes)
  const fg = { t: 'linear', x1: 0, y1: y0, x2: 0, y2: y1, stops: [[0, WHITE], [1, mix(WHITE, shade, 0.45)]] }
  for (const shape of shapes) layers.push({ shape, paint: fg })
  return { w: size, h: size, layers }
}
