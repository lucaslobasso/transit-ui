// One geometry source, two back-ends: a supersampled rasterizer and an SVG writer.
//
// A scene is { w, h, layers: [{ shape, paint, clip?, opacity? }] } in its own units (512 for icons).
// Shapes:
//   { t: 'se', cx, cy, a, b, n }        superellipse (squircle when n is ~5)
//   { t: 'rect', x, y, w, h, r }        rounded rectangle
//   { t: 'circle', cx, cy, r }
//   { t: 'stroke', pts, w }             polyline with round caps and joins
//   { t: 'poly', pts, r }               convex polygon `pts` grown by `r` (round corners); see roundedPolygon()
//   { t: 'diff', a, b }                 a minus b (se/rect/circle only, for rings)
// Paints:
//   { t: 'solid', c: [r,g,b], a? }
//   { t: 'linear', x1, y1, x2, y2, stops: [[offset, [r,g,b], a?], ...] }
//   { t: 'radial', cx, cy, r, sy?, stops }   sy: vertical scale (an elliptical gradient, ry = r * sy)
//   { t: 'depth', y0, y1, light, dark, sigma, shapes }
//       a glyph fill with depth: darker toward y1, plus an inner shadow (deep inside darker than near the
//       edges) over the bottom half; `shapes` is the whole glyph, for the distance to its edge. The SVG
//       writer approximates it with a vertical gradient.
//   { t: 'current', a? }                 currentColor (SVG only)

// ---------- geometry ----------

function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax
  const dy = by - ay
  const l2 = dx * dx + dy * dy
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0
  t = t < 0 ? 0 : t > 1 ? 1 : t
  const ex = px - (ax + t * dx)
  const ey = py - (ay + t * dy)
  return ex * ex + ey * ey
}

function inConvex(pts, x, y) {
  let sign = 0
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i]
    const [bx, by] = pts[(i + 1) % pts.length]
    const s = (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    if (s !== 0) {
      if (sign === 0) sign = Math.sign(s)
      else if (Math.sign(s) !== sign) return false
    }
  }
  return true
}

/** Returns an inside(x, y) predicate for a shape. */
export function insideFn(s) {
  switch (s.t) {
    case 'se': {
      const { cx, cy, a, b, n } = s
      return (x, y) => Math.abs((x - cx) / a) ** n + Math.abs((y - cy) / b) ** n <= 1
    }
    case 'rect': {
      const { x: x0, y: y0, w, h, r } = s
      const x1 = x0 + w
      const y1 = y0 + h
      return (x, y) => {
        if (x < x0 || x > x1 || y < y0 || y > y1) return false
        const qx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x
        const qy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y
        return (x - qx) ** 2 + (y - qy) ** 2 <= r * r
      }
    }
    case 'circle': {
      const { cx, cy, r } = s
      return (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r
    }
    case 'stroke': {
      const { pts } = s
      const r2 = (s.w / 2) ** 2
      return (x, y) => {
        for (let i = 0; i < pts.length - 1; i++)
          if (segDist2(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) <= r2) return true
        return pts.length === 1 && (x - pts[0][0]) ** 2 + (y - pts[0][1]) ** 2 <= r2
      }
    }
    case 'poly': {
      const { pts } = s
      const r2 = s.r * s.r
      return (x, y) => {
        if (inConvex(pts, x, y)) return true
        for (let i = 0; i < pts.length; i++) {
          const [ax, ay] = pts[i]
          const [bx, by] = pts[(i + 1) % pts.length]
          if (segDist2(x, y, ax, ay, bx, by) <= r2) return true
        }
        return false
      }
    }
    case 'diff': {
      const a = insideFn(s.a)
      const b = insideFn(s.b)
      return (x, y) => a(x, y) && !b(x, y)
    }
  }
  throw new Error(`unknown shape ${s.t}`)
}

/**
 * Returns dist(x, y): the distance from (x, y) to the shape's edge when inside (> 0), <= 0 outside.
 * Exact for strokes, polys and circles; rects ignore the corner rounding; superellipses are approximate.
 */
export function insideDistFn(s) {
  switch (s.t) {
    case 'stroke': {
      const { pts } = s
      const h = s.w / 2
      return (x, y) => {
        let m = Infinity
        for (let i = 0; i < pts.length - 1; i++) m = Math.min(m, segDist2(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]))
        if (pts.length === 1) m = (x - pts[0][0]) ** 2 + (y - pts[0][1]) ** 2
        return h - Math.sqrt(m)
      }
    }
    case 'poly': {
      const { pts, r } = s
      return (x, y) => {
        let m = Infinity
        for (let i = 0; i < pts.length; i++) {
          const [ax, ay] = pts[i]
          const [bx, by] = pts[(i + 1) % pts.length]
          m = Math.min(m, segDist2(x, y, ax, ay, bx, by))
        }
        m = Math.sqrt(m)
        return inConvex(pts, x, y) ? r + m : r - m
      }
    }
    case 'circle':
      return (x, y) => s.r - Math.hypot(x - s.cx, y - s.cy)
    case 'rect':
      return (x, y) => Math.min(x - s.x, s.x + s.w - x, y - s.y, s.y + s.h - y)
    case 'se':
      return (x, y) => (1 - (Math.abs((x - s.cx) / s.a) ** s.n + Math.abs((y - s.cy) / s.b) ** s.n) ** (1 / s.n)) * Math.min(s.a, s.b)
  }
  throw new Error(`no distance for ${s.t}`)
}

/** Standard normal CDF (Abramowitz-Stegun erf, |error| < 1.5e-7). */
export function phi(z) {
  const x = Math.abs(z) / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * x)
  const e = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return z >= 0 ? (1 + e) / 2 : (1 - e) / 2
}

/** Shade 0..1 of a 'depth' paint at relative height t (0 top .. 1 bottom) and inner-shadow factor `inner`. */
export function depthShade(t, inner) {
  t = t < 0 ? 0 : t > 1 ? 1 : t
  const lower = Math.max(0, (t - 0.45) / 0.55)
  return Math.min(1, 0.42 * t + 0.55 * lower * inner)
}

/** Axis-aligned bounds [x0, y0, x1, y1] of a shape. */
export function bounds(s) {
  switch (s.t) {
    case 'se':
      return [s.cx - s.a, s.cy - s.b, s.cx + s.a, s.cy + s.b]
    case 'rect':
      return [s.x, s.y, s.x + s.w, s.y + s.h]
    case 'circle':
      return [s.cx - s.r, s.cy - s.r, s.cx + s.r, s.cy + s.r]
    case 'stroke':
    case 'poly': {
      const g = s.t === 'stroke' ? s.w / 2 : s.r
      const xs = s.pts.map((p) => p[0])
      const ys = s.pts.map((p) => p[1])
      return [Math.min(...xs) - g, Math.min(...ys) - g, Math.max(...xs) + g, Math.max(...ys) + g]
    }
    case 'diff':
      return bounds(s.a)
  }
}

export function unionBounds(shapes) {
  const bs = shapes.map(bounds)
  return [Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1])), Math.max(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))]
}

/** Scales a shape by k about the origin, then translates by (dx, dy). */
export function transform(s, k, dx = 0, dy = 0) {
  const P = ([x, y]) => [x * k + dx, y * k + dy]
  switch (s.t) {
    case 'se':
      return { ...s, cx: s.cx * k + dx, cy: s.cy * k + dy, a: s.a * k, b: s.b * k }
    case 'rect':
      return { ...s, x: s.x * k + dx, y: s.y * k + dy, w: s.w * k, h: s.h * k, r: s.r * k }
    case 'circle':
      return { ...s, cx: s.cx * k + dx, cy: s.cy * k + dy, r: s.r * k }
    case 'stroke':
      return { ...s, pts: s.pts.map(P), w: s.w * k }
    case 'poly':
      return { ...s, pts: s.pts.map(P), r: s.r * k }
    case 'diff':
      return { ...s, a: transform(s.a, k, dx, dy), b: transform(s.b, k, dx, dy) }
  }
}

export function transformPaint(p, k, dx = 0, dy = 0) {
  if (p.t === 'linear') return { ...p, x1: p.x1 * k + dx, y1: p.y1 * k + dy, x2: p.x2 * k + dx, y2: p.y2 * k + dy }
  if (p.t === 'radial') return { ...p, cx: p.cx * k + dx, cy: p.cy * k + dy, r: p.r * k }
  if (p.t === 'depth') return { ...p, y0: p.y0 * k + dy, y1: p.y1 * k + dy, sigma: p.sigma * k, shapes: p.shapes.map((s) => transform(s, k, dx, dy)) }
  return p
}

/**
 * A convex polygon (clockwise or not) with every corner rounded to radius r, keeping its outer outline:
 * the edges are pushed inward by r and the result is a 'poly' grown back by r.
 */
export function roundedPolygon(outer, r) {
  const n = outer.length
  // Orientation: positive area -> counter-clockwise in y-down screen space means inward normal flips.
  let area = 0
  for (let i = 0; i < n; i++) {
    const [ax, ay] = outer[i]
    const [bx, by] = outer[(i + 1) % n]
    area += ax * by - bx * ay
  }
  const sgn = area > 0 ? 1 : -1
  const lines = outer.map((a, i) => {
    const b = outer[(i + 1) % n]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy)
    // Inward normal.
    const nx = (-dy / len) * sgn
    const ny = (dx / len) * sgn
    return { p: [a[0] + nx * r, a[1] + ny * r], d: [dx, dy] }
  })
  const pts = lines.map((L, i) => {
    const M = lines[(i + n - 1) % n]
    // Intersect M (previous edge) with L.
    const [px, py] = M.p
    const [rx, ry] = M.d
    const [qx, qy] = L.p
    const [sx, sy] = L.d
    const den = rx * sy - ry * sx
    const t = ((qx - px) * sy - (qy - py) * sx) / den
    return [px + t * rx, py + t * ry]
  })
  return { t: 'poly', pts, r }
}

// ---------- paint ----------

function stopAt(stops, t) {
  t = t < 0 ? 0 : t > 1 ? 1 : t
  if (t <= stops[0][0]) return [...stops[0][1], stops[0][2] ?? 1]
  for (let i = 1; i < stops.length; i++) {
    const [o1, c1, a1 = 1] = stops[i]
    if (t <= o1) {
      const [o0, c0, a0 = 1] = stops[i - 1]
      const u = o1 > o0 ? (t - o0) / (o1 - o0) : 1
      return [c0[0] + (c1[0] - c0[0]) * u, c0[1] + (c1[1] - c0[1]) * u, c0[2] + (c1[2] - c0[2]) * u, a0 + (a1 - a0) * u]
    }
  }
  const last = stops[stops.length - 1]
  return [...last[1], last[2] ?? 1]
}

function paintFn(p) {
  if (p.t === 'solid') {
    const v = [...p.c, p.a ?? 1]
    return () => v
  }
  if (p.t === 'linear') {
    const dx = p.x2 - p.x1
    const dy = p.y2 - p.y1
    const l2 = dx * dx + dy * dy
    return (x, y) => stopAt(p.stops, ((x - p.x1) * dx + (y - p.y1) * dy) / l2)
  }
  if (p.t === 'radial') {
    const sy = p.sy ?? 1
    return (x, y) => stopAt(p.stops, Math.hypot(x - p.cx, (y - p.cy) / sy) / p.r)
  }
  if (p.t === 'depth') {
    const dists = p.shapes.map(insideDistFn)
    const span = p.y1 - p.y0
    return (x, y) => {
      let d = 0
      for (const f of dists) d = Math.max(d, f(x, y))
      const u = depthShade((y - p.y0) / span, phi(d / p.sigma))
      return [p.light[0] + (p.dark[0] - p.light[0]) * u, p.light[1] + (p.dark[1] - p.light[1]) * u, p.light[2] + (p.dark[2] - p.light[2]) * u, 1]
    }
  }
  throw new Error(`paint ${p.t} cannot be rasterized`)
}

// ---------- rasterizer ----------

/**
 * Renders a scene into a w x h pixel buffer. The scene's (sw, sh) box is mapped onto the pixels with
 * `view` = { k, tx, ty } (pixel = scene * k + t); by default it is scaled to fit.
 * ss = supersamples per axis (coverage), paints are sampled at the pixel centre.
 * Returns straight RGBA bytes.
 */
export function rasterize(scene, w, h, { ss = 4, view } = {}) {
  const k = view?.k ?? w / scene.w
  const tx = view?.tx ?? 0
  const ty = view?.ty ?? 0
  const buf = new Float64Array(w * h * 4) // premultiplied, 0..1
  const n = ss * ss
  const offs = []
  for (let i = 0; i < ss; i++) offs.push((i + 0.5) / ss)
  for (const layer of scene.layers) {
    const inside = insideFn(layer.shape)
    const clip = layer.clip ? insideFn(layer.clip) : null
    const paint = paintFn(layer.paint)
    const op = layer.opacity ?? 1
    let [bx0, by0, bx1, by1] = bounds(layer.shape)
    if (layer.clip) {
      const c = bounds(layer.clip)
      bx0 = Math.max(bx0, c[0]); by0 = Math.max(by0, c[1]); bx1 = Math.min(bx1, c[2]); by1 = Math.min(by1, c[3])
    }
    const px0 = Math.max(0, Math.floor(bx0 * k + tx))
    const py0 = Math.max(0, Math.floor(by0 * k + ty))
    const px1 = Math.min(w, Math.ceil(bx1 * k + tx))
    const py1 = Math.min(h, Math.ceil(by1 * k + ty))
    for (let py = py0; py < py1; py++) {
      for (let px = px0; px < px1; px++) {
        let cov = 0
        for (const oy of offs) {
          const y = (py + oy - ty) / k
          for (const ox of offs) {
            const x = (px + ox - tx) / k
            if (inside(x, y) && (!clip || clip(x, y))) cov++
          }
        }
        if (!cov) continue
        const [r, g, b, a] = paint((px + 0.5 - tx) / k, (py + 0.5 - ty) / k)
        const sa = (a * op * cov) / n
        const o = (py * w + px) * 4
        const inv = 1 - sa
        buf[o] = (r / 255) * sa + buf[o] * inv
        buf[o + 1] = (g / 255) * sa + buf[o + 1] * inv
        buf[o + 2] = (b / 255) * sa + buf[o + 2] * inv
        buf[o + 3] = sa + buf[o + 3] * inv
      }
    }
  }
  const out = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const a = buf[i * 4 + 3]
    out[i * 4 + 3] = Math.round(a * 255)
    for (let c = 0; c < 3; c++) out[i * 4 + c] = a > 0 ? Math.round(Math.min(1, buf[i * 4 + c] / a) * 255) : 0
  }
  return out
}

// ---------- SVG writer ----------

const num = (v) => {
  const r = Math.round(v * 100) / 100
  return Object.is(r, -0) ? '0' : String(r)
}
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/** Superellipse outline as a closed path, sampled by angle (dense where the corners turn). */
function sePath(s, steps = 160) {
  const pts = []
  for (let i = 0; i < steps; i++) {
    const th = (i / steps) * Math.PI * 2
    const c = Math.cos(th)
    const sn = Math.sin(th)
    const r = (Math.abs(c / s.a) ** s.n + Math.abs(sn / s.b) ** s.n) ** (-1 / s.n)
    pts.push(`${num(s.cx + r * c)} ${num(s.cy + r * sn)}`)
  }
  return `M${pts.join('L')}Z`
}

function rectPath(s) {
  const { x, y, w, h, r } = s
  if (!r) return `M${num(x)} ${num(y)}H${num(x + w)}V${num(y + h)}H${num(x)}Z`
  return (
    `M${num(x + r)} ${num(y)}H${num(x + w - r)}A${num(r)} ${num(r)} 0 0 1 ${num(x + w)} ${num(y + r)}` +
    `V${num(y + h - r)}A${num(r)} ${num(r)} 0 0 1 ${num(x + w - r)} ${num(y + h)}` +
    `H${num(x + r)}A${num(r)} ${num(r)} 0 0 1 ${num(x)} ${num(y + h - r)}` +
    `V${num(y + r)}A${num(r)} ${num(r)} 0 0 1 ${num(x + r)} ${num(y)}Z`
  )
}

function circlePath(s) {
  const { cx, cy, r } = s
  return `M${num(cx - r)} ${num(cy)}A${num(r)} ${num(r)} 0 1 0 ${num(cx + r)} ${num(cy)}A${num(r)} ${num(r)} 0 1 0 ${num(cx - r)} ${num(cy)}Z`
}

function areaPath(s) {
  if (s.t === 'se') return sePath(s)
  if (s.t === 'rect') return rectPath(s)
  if (s.t === 'circle') return circlePath(s)
  throw new Error(`no path for ${s.t}`)
}

/** The vertical gradient that stands in for a 'depth' paint in SVG (inner shadow at its typical strength). */
export function depthAsLinear(p, inner = 0.75) {
  const stops = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    const u = depthShade(t, inner)
    stops.push([t, p.light.map((v, j) => v + (p.dark[j] - v) * u)])
  }
  return { t: 'linear', x1: 0, y1: p.y0, x2: 0, y2: p.y1, stops }
}

/**
 * Serializes a scene. `viewBox` overrides the default 0 0 w h; `idPrefix` keeps gradient/clip ids unique
 * when several SVGs are inlined into one page.
 */
export function toSvg(scene, { viewBox, width, height, idPrefix = '' } = {}) {
  const defs = []
  const gradIds = new Map() // identical paints share one gradient
  let id = 0
  const paintRef = (p) => {
    if (p.t === 'solid') return { v: hex(p.c), a: p.a ?? 1 }
    if (p.t === 'current') return { v: 'currentColor', a: p.a ?? 1 }
    if (p.t === 'depth') p = depthAsLinear(p)
    const key = JSON.stringify(p)
    if (gradIds.has(key)) return { v: `url(#${gradIds.get(key)})`, a: 1 }
    const gid = `${idPrefix}g${id++}`
    gradIds.set(key, gid)
    const stops = p.stops
      .map(([o, c, a = 1]) => `<stop offset="${num(o)}" stop-color="${hex(c)}"${a !== 1 ? ` stop-opacity="${num(a)}"` : ''}/>`)
      .join('')
    if (p.t === 'linear')
      defs.push(`<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${num(p.x1)}" y1="${num(p.y1)}" x2="${num(p.x2)}" y2="${num(p.y2)}">${stops}</linearGradient>`)
    else {
      const sy = p.sy ?? 1
      const tf = sy !== 1 ? ` gradientTransform="translate(0 ${num(p.cy * (1 - sy))}) scale(1 ${num(sy)})"` : ''
      defs.push(`<radialGradient id="${gid}" gradientUnits="userSpaceOnUse" cx="${num(p.cx)}" cy="${num(p.cy)}" r="${num(p.r)}"${tf}>${stops}</radialGradient>`)
    }
    return { v: `url(#${gid})`, a: 1 }
  }
  const clipIds = new Map()
  const clipRef = (shape) => {
    const key = JSON.stringify(shape)
    if (!clipIds.has(key)) {
      const cid = `${idPrefix}c${clipIds.size}`
      clipIds.set(key, cid)
      defs.push(`<clipPath id="${cid}"><path d="${areaPath(shape)}"/></clipPath>`)
    }
    return clipIds.get(key)
  }
  const items = scene.layers.map((L) => {
    const p = paintRef(L.paint)
    const op = (L.opacity ?? 1) * p.a
    let extra = op !== 1 ? ` opacity="${num(op)}"` : ''
    if (L.clip) extra += ` clip-path="url(#${clipRef(L.clip)})"`
    const s = L.shape
    switch (s.t) {
      case 'se':
      case 'rect':
      case 'circle':
        if (s.t === 'rect') return `<rect x="${num(s.x)}" y="${num(s.y)}" width="${num(s.w)}" height="${num(s.h)}"${s.r ? ` rx="${num(s.r)}"` : ''} fill="${p.v}"${extra}/>`
        if (s.t === 'circle') return `<circle cx="${num(s.cx)}" cy="${num(s.cy)}" r="${num(s.r)}" fill="${p.v}"${extra}/>`
        return `<path d="${areaPath(s)}" fill="${p.v}"${extra}/>`
      case 'diff':
        return `<path d="${areaPath(s.a)}${areaPath(s.b)}" fill-rule="evenodd" fill="${p.v}"${extra}/>`
      case 'stroke':
        return `<polyline points="${s.pts.map(([x, y]) => `${num(x)} ${num(y)}`).join(' ')}" fill="none" stroke="${p.v}" stroke-width="${num(s.w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`
      case 'poly':
        return `<polygon points="${s.pts.map(([x, y]) => `${num(x)} ${num(y)}`).join(' ')}" fill="${p.v}" stroke="${p.v}" stroke-width="${num(s.r * 2)}" stroke-linejoin="round"${extra}/>`
    }
  })
  // Consecutive layers sharing a 'g' value are wrapped in one <g opacity> so overlaps do not double up.
  const body = []
  for (let i = 0; i < items.length; ) {
    const g = scene.layers[i].g
    if (g === undefined) { body.push(items[i++]); continue }
    let j = i
    while (j < items.length && scene.layers[j].g === g) j++
    body.push('<g opacity="' + num(g) + '">' + items.slice(i, j).join('') + '</g>')
    i = j
  }
  const vb = viewBox ?? `0 0 ${num(scene.w)} ${num(scene.h)}`
  const size = (width ? ` width="${width}"` : '') + (height ? ` height="${height}"` : '')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${size}>${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${body.join('')}</svg>\n`
}
