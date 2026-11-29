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
//   - small sizes: the same icon downscaled (supersampled), never a separate glyph.
import { roundedPolygon, unionBounds, transform, transformPaint, phi } from './scene.mjs'

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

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
  const [hue, sat, val] = rgbToHsv(APPS[app].tile ?? APPS[app].identity)
  return {
    hue,
    base: tint(CLAUDE_BASE, hue),
    glow: hsvToRgb([hue, sat, Math.min(1, val * GLOW_V)]),
    shade: tint(GLANCE_SHADOW, hue),
  }
}

// `identity` is the first colour of the app's Coolors palette (docs/palettes.md); src/accents/<app>.css derives the UI accent from it.
// `tile` (optional) is the colour the icon tile is tinted to when the identity is too dark to read as the app's colour:
// Tube's Molten Lava is near-black, so its tile uses the UI accent (src/accents/tube.css --accent, #df6449 since 0.4.0).
export const APPS = {
  terminal: { name: 'Terminal', identity: rgb('#477998') },
  tube: { name: 'Tube', identity: rgb('#6f1a07'), tile: rgb('#df6449') },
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
  // A single hand-drawn-looking squiggle: 2 periods of a sine, horizontal, round caps (a "line").
  line: () => ({
    accent: [{ t: 'stroke', pts: squiggle(120, 392, 256, 46, 2), w: STROKE }],
    light: [],
    nudge: [0, 0],
  }),
}

// ---------- Tube: a pipe overflowing the tile ----------

/** Convex polygon sampled from an ellipse centred (cx, cy): semi-axis `a` along unit vector `n`, `b` along `u`. */
const ellipsePoly = (cx, cy, a, b, n, u, steps = 64) =>
  Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * Math.PI * 2
    return [cx + a * Math.cos(t) * n[0] + b * Math.sin(t) * u[0], cy + a * Math.cos(t) * n[1] + b * Math.sin(t) * u[1]]
  })

// Pipe variants: `angle` (degrees above horizontal, toward the top-right), `r` radius, `ratio` mouth ellipse
// minor/major, `m` the mouth centre in the 512 grid (tile centre = 256).
export const PIPE_VARIANTS = {
  p40: { angle: 40, r: 92, ratio: 0.42, m: [186, 330] },
  s15: { angle: 40, r: 78, ratio: 0.42, m: [196, 318] },
  s20: { angle: 40, r: 74, ratio: 0.42, m: [200, 314] },
  p35: { angle: 35, r: 98, ratio: 0.34, m: [182, 322] },
  p45: { angle: 45, r: 86, ratio: 0.52, m: [190, 326] },
}
let pipeVariant = 's20'
/** Picks the variant Tube's pipe is built from (the generator applies the default; the variants sheet tries the rest). */
export const usePipeVariant = (name) => {
  if (!PIPE_VARIANTS[name]) throw new Error(`unknown pipe variant ${name}`)
  pipeVariant = name
}

/**
 * The pipe's shapes in the 512 grid scaled by `k` about the centre and:
 * silhouette (rod + mouth ellipse), the rim, the hollow, and two lengthwise shade strips. `len` is long enough to leave
 * every canvas.
 */
function pipeShapes({ angle, r, ratio, m }, k, mix2 = {}, len = 2400) {
  const th = (angle * Math.PI) / 180
  const u = [Math.cos(th), -Math.sin(th)] // along the pipe, toward the top-right
  const n = [Math.sin(th), Math.cos(th)] // across it (down-right)
  const S = (p) => [C + (p[0] - C) * k, C + (p[1] - C) * k]
  const [mx, my] = S(m)
  r *= k
  const b = r * ratio
  const at = (s, t) => [mx + u[0] * s + n[0] * t, my + u[1] * s + n[1] * t]
  const rod = { t: 'poly', pts: [at(0, -r), at(len, -r), at(len, r), at(0, r)], r: 0 }
  const mouth = { t: 'poly', pts: ellipsePoly(mx, my, r, b, n, u), r: 0 }
  const rim = Math.max(2, 13 * k * (mix2.rim ?? 1))
  const hollow = { t: 'poly', pts: ellipsePoly(mx + u[0] * b * 0.12, my + u[1] * b * 0.12, r - rim, b - rim * 0.7, n, u), r: 0 }
  const strip = (t0, t1) => ({ t: 'poly', pts: [at(0, t0 * r), at(len, t0 * r), at(len, t1 * r), at(0, t1 * r)], r: 0 })
  return { rod, mouth, hollow, low: strip(0.3, 1), high: strip(-1, -0.62), mx, my, r, b }
}

function pipeLayers(app, k, clip, f = 1) {
  const { base, shade } = palette(app)
  const g = pipeShapes(PIPE_VARIANTS[pipeVariant], k)
  const top = C - TILE.a * k
  const paint = { t: 'depth', y0: top, y1: g.my + g.r, light: WHITE, dark: shade, sigma: 16.8 * k, shapes: [g.rod, g.mouth] }
  const L = (shape, p, extra = {}) => ({ shape, paint: p, ...(clip ? { clip } : {}), ...extra })
  const dim = (c, s) => c.map((v) => Math.round(v * s))
  return [
    L(g.rod, paint),
    L(g.low, { t: 'solid', c: shade, a: 0.5 }),
    L(g.high, { t: 'solid', c: shade, a: 0.22 }),
    L(g.mouth, paint),
    L(g.hollow, { t: 'solid', c: dim(base, 0.7) }),
  ]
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

function glyphLayers(app, k, clip) {
  if (app === 'tube') return pipeLayers(app, k, clip)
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
    layers: [...background(app, TILE, C - TILE.a, C - TILE.b, 2 * TILE.a), ...glyphLayers(app, k, TILE)],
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
  const clip = glyphOnly ? transform(TILE, k, C * (1 - k), C * (1 - k)) : undefined
  for (const L of glyphLayers(app, k, clip)) {
    layers.push({ ...L, shape: transform(L.shape, 1, dx, dy), paint: transformPaint(L.paint, 1, dx, dy), ...(L.clip ? { clip: transform(L.clip, 1, dx, dy) } : {}) })
  }
  return { w, h, layers }
}

// ---------- small sizes ----------

// There is no separate small-size glyph: every size (tray, every .ico entry, the PNG fallbacks) is the same vector
// icon rendered with supersampling, so the glyph keeps the same proportions and position at all sizes.

/**
 * rasterize() view that maps the tile's own box onto a whole size x size frame (the notification-area style: the tile
 * fills the frame). Use it with tileScene(app).
 */
export function trayView(size) {
  const k = size / (2 * TILE.a)
  return { k, tx: -(C - TILE.a) * k, ty: -(C - TILE.b) * k }
}
