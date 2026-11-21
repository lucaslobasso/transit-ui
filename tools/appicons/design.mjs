// The transit app-icon family: palette, glyphs and scene builders. Every output is built from these.
//
// Shape language (512-unit grid):
//   - tile: squircle (superellipse n=5) on a dark surface gradient, an accent glow behind the glyph and a
//     hairline top highlight; full-bleed variants (maskable, Apple, Tizen) drop the squircle and the rim.
//   - glyph: one solid accent element + one light element, 44-unit strokes / 30-unit corner radii,
//     fitted to the same optical box (~280 x 210) and centred by its bounds.
//   - small glyph: a 16-unit pixel-grid redraw (2-px bars, no secondary element) for 16-32 px.
import { roundedPolygon, unionBounds, transform, transformPaint } from './scene.mjs'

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

export const APPS = {
  terminal: { name: 'Terminal', accent: rgb('#e9a53f') },
  station: { name: 'Station', accent: rgb('#ff5a52') },
  line: { name: 'Line', accent: rgb('#7aa7ff') },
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
  station: () => {
    const base = 352 - STROKE / 2
    const xs = [148, 220, 292, 364]
    const tops = [250, 140, 196, 276]
    const bars = xs.map((x, i) => ({ t: 'stroke', pts: [[x, tops[i]], [x, base]], w: STROKE }))
    return { accent: [bars[0], bars[2], bars[3]], light: [bars[1]], nudge: [0, 0] }
  },
  // Page lines with a bookmark ribbon tucked into the short lines' margin.
  line: () => {
    const ys = [164, 244, 324]
    return {
      accent: [
        { t: 'stroke', pts: [[140, ys[0]], [276, ys[0]]], w: STROKE },
        { t: 'stroke', pts: [[140, ys[1]], [276, ys[1]]], w: STROKE },
        { t: 'stroke', pts: [[140, ys[2]], [384, ys[2]]], w: STROKE },
      ],
      light: [ribbon(324, 116, 392, 278, 30)],
      nudge: [0, 0],
    }
  },
}

/** Bookmark ribbon: rectangle with a V notch cut into its bottom edge, corners rounded. */
function ribbon(x0, y0, x1, y1, notch, r = 10) {
  // Concave notch, so it is the union of two convex rounded halves meeting at the notch apex.
  // Each half runs 3r past the middle so its rounded inner corners hide inside the other half.
  const o = 3 * r
  const mx = (x0 + x1) / 2
  const ay = y1 - notch // notch apex
  return {
    t: 'union',
    parts: [
      roundedPolygon([[x0, y0], [mx + o, y0], [mx + o, ay - (notch * o) / (mx - x0)], [x0, y1]], r),
      roundedPolygon([[mx - o, y0], [x1, y0], [x1, y1], [mx - o, ay - (notch * o) / (x1 - mx)]], r),
    ],
  }
}

// 'union' is a design-level helper: expand it into separate layers with the same paint.
const flat = (shapes) => shapes.flatMap((s) => (s.t === 'union' ? s.parts : [s]))

/** Glyph shapes centred on (256, 256) and scaled by k about the centre. */
export function glyph(app, k = 1) {
  const g = GLYPHS[app]()
  const accent = flat(g.accent)
  const light = flat(g.light)
  const [x0, y0, x1, y1] = unionBounds([...accent, ...light])
  const dx = C - (x0 + x1) / 2 + g.nudge[0]
  const dy = C - (y0 + y1) / 2 + g.nudge[1]
  const place = (s) => transform(transform(s, 1, dx - C, dy - C), k, C, C)
  return { accent: accent.map(place), light: light.map(place) }
}

function glyphLayers(app, k) {
  const { accent: A } = APPS[app]
  const g = glyph(app, k)
  const [, y0, , y1] = unionBounds([...g.accent, ...g.light])
  const accentPaint = { t: 'linear', x1: 0, y1: y0, x2: 0, y2: y1, stops: [[0, mix(A, WHITE, 0.2)], [1, mix(A, NEUTRAL.bg, 0.06)]] }
  const lightPaint = { t: 'linear', x1: 0, y1: y0, x2: 0, y2: y1, stops: [[0, mix(NEUTRAL.text, WHITE, 0.5)], [1, mix(NEUTRAL.text, NEUTRAL.s3, 0.12)]] }
  return [...g.accent.map((shape) => ({ shape, paint: accentPaint })), ...g.light.map((shape) => ({ shape, paint: lightPaint }))]
}

// ---------- full icon scenes (512 x 512) ----------

const TILE = { t: 'se', cx: C, cy: C, a: 240, b: 240, n: 5 }

function background(app, shape) {
  const { accent: A } = APPS[app]
  return [
    {
      shape,
      paint: { t: 'linear', x1: 150, y1: 0, x2: 362, y2: 512, stops: [[0, mix(NEUTRAL.s3, WHITE, 0.03)], [0.55, NEUTRAL.s1], [1, mix(NEUTRAL.bg, [0, 0, 0], 0.15)]] },
    },
    {
      shape: { t: 'circle', cx: C, cy: 236, r: 300 },
      clip: shape,
      paint: { t: 'radial', cx: C, cy: 236, r: 300, stops: [[0, A, 0.42], [0.35, A, 0.19], [0.7, A, 0.04], [1, A, 0]] },
    },
  ]
}

/** The standard icon: squircle tile with transparent corners (favicon, PWA "any", Windows .ico). */
export function tileScene(app, { k = 1 } = {}) {
  const rim = { t: 'diff', a: TILE, b: { ...TILE, cy: C + 3, a: 237, b: 237 } }
  return {
    w: 512,
    h: 512,
    layers: [
      ...background(app, TILE),
      { shape: rim, paint: { t: 'linear', x1: 0, y1: 16, x2: 0, y2: 180, stops: [[0, WHITE, 0.24], [1, WHITE, 0]] } },
      ...glyphLayers(app, k),
    ],
  }
}

/** Full-bleed square (maskable, apple-touch, Tizen): the platform applies its own mask. */
export function bleedScene(app, { k = 0.8 } = {}) {
  const sq = { t: 'rect', x: 0, y: 0, w: 512, h: 512, r: 0 }
  return { w: 512, h: 512, layers: [...background(app, sq), ...glyphLayers(app, k)] }
}

/** Glyph only, in currentColor (the in-app brand mark); the light element is drawn at reduced opacity. */
export function markScene(app) {
  const g = glyph(app, 1)
  return {
    w: 512,
    h: 512,
    layers: [...g.accent.map((shape) => ({ shape, paint: { t: 'current' } })), ...g.light.map((shape) => ({ shape, paint: { t: 'current' }, g: 0.55 }))],
  }
}

/** A wide canvas (store artwork): background fills w x h, glyph centred at scale k. */
export function wideScene(app, w, h, { k = 1, glyphOnly = false } = {}) {
  // Re-centre the 512 design on the wide canvas.
  const dx = w / 2 - C
  const dy = h / 2 - C
  const layers = []
  if (!glyphOnly) {
    const A = APPS[app].accent
    const s = Math.max(w, h) / 512
    layers.push(
      { shape: { t: 'rect', x: 0, y: 0, w, h, r: 0 }, paint: { t: 'linear', x1: w * 0.3, y1: 0, x2: w * 0.7, y2: h, stops: [[0, mix(NEUTRAL.s3, WHITE, 0.03)], [0.55, NEUTRAL.s1], [1, mix(NEUTRAL.bg, [0, 0, 0], 0.15)]] } },
      { shape: { t: 'rect', x: 0, y: 0, w, h, r: 0 }, paint: { t: 'radial', cx: w / 2, cy: h / 2 - 20 * s, r: 300 * s, stops: [[0, A, 0.42], [0.35, A, 0.19], [0.7, A, 0.04], [1, A, 0]] } },
    )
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
  station: () => [
    { t: 'rect', x: 3, y: 7, w: 2, h: 6, r: 0.5 },
    { t: 'rect', x: 7, y: 3, w: 2, h: 10, r: 0.5 },
    { t: 'rect', x: 11, y: 9, w: 2, h: 4, r: 0.5 },
  ],
  line: () => [
    { t: 'rect', x: 3, y: 3.5, w: 6, h: 2, r: 0.5 },
    { t: 'rect', x: 3, y: 7.5, w: 6, h: 2, r: 0.5 },
    { t: 'rect', x: 3, y: 11.5, w: 10.5, h: 2, r: 0.5 },
    ribbon(10, 2, 13.5, 10, 1.6, 0.35),
  ],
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
    if (s.t === 'poly') return { t: 'poly', pts: s.pts.map(([x, y]) => [inset + x * k, inset + y * k]), r: s.r * k }
    return roundedPolygon(s.pts.map(([x, y]) => [inset + x * k, inset + y * k]), s.r * k)
  })
}

/**
 * Small icon at `size` px (scene units = pixels).
 *  style 'tray': accent tile + dark glyph (reads on light and dark taskbars).
 *  style 'tile': dark tile + accent glyph (the small entries of the app .ico, matching the big tile).
 */
export function smallScene(app, size, style) {
  const A = APPS[app].accent
  const tileR = Math.max(2, Math.round(size * 0.22))
  const tile = { t: 'rect', x: 0, y: 0, w: size, h: size, r: tileR }
  const layers =
    style === 'tray'
      ? [{ shape: tile, paint: { t: 'linear', x1: 0, y1: 0, x2: 0, y2: size, stops: [[0, mix(A, WHITE, 0.12)], [1, mix(A, NEUTRAL.bg, 0.08)]] } }]
      : [
          { shape: tile, paint: { t: 'linear', x1: 0, y1: 0, x2: 0, y2: size, stops: [[0, NEUTRAL.s3], [1, NEUTRAL.bg]] } },
          { shape: tile, paint: { t: 'radial', cx: size / 2, cy: size * 0.45, r: size * 0.7, stops: [[0, A, 0.3], [1, A, 0]] } },
        ]
  const fg = style === 'tray' ? { t: 'solid', c: NEUTRAL.bg } : { t: 'solid', c: mix(A, WHITE, 0.08) }
  for (const shape of smallGlyph(app, size, 0)) layers.push({ shape, paint: fg })
  return { w: size, h: size, layers }
}
