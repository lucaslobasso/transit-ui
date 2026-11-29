// The nav brand glyphs (0.4.0): each app icon's glyph alone, redrawn on the 24-unit icon grid so the rail,
// drawer and phone bar show it like any other nav icon (currentColor, --nav-text, the --icon-md box). The app icons
// themselves (tile, depth, PNG / ICO / Tizen) stay as tools/make-appicons.mjs draws them.
//
// Geometry comes from design.mjs (same shapes, same proportions):
//   - terminal: the rounded play triangle (140,132)(140,348)(328,240) and the cursor bar 330..398 on y 326, 44-unit
//     stroke, nudged 6 right (GLYPHS.terminal). The filled triangle keeps the icon family's 2-unit round stroke, so
//     its vertices are pulled in by about one unit to keep the outer edge on the source hull.
//   - tube: the pipe, PIPE_VARIANTS.s20 (40 degrees, r 74, mouth 0.5 wide here so the hollow reads at 24 px), the rod
//     cut square instead of running off the tile. Silhouette minus the hollow (evenodd), no stroke.
//   - line: the squiggle, two sine periods from x 120 to 392, amplitude 46, 44-unit stroke (GLYPHS.line).
//   - route (0.5.0): the two stops and the S path (ROUTE), the path as an SVG cubic with the 44-unit stroke, the stops
//     filled with the family's 2-unit stroke on top, so their radius is pulled in by one unit.
// Each glyph is centred on (12, 12) by its bounds and fits about 3..21, like the rest of the set.
//
// `node tools/appicons/nav-glyphs.mjs` prints the markup; src/icons.ts holds it as brand-<app> (tested equal).
import { pathToFileURL } from 'node:url'
import { PIPE_VARIANTS, ROUTE } from './design.mjs'

const f = (n) => String(+n.toFixed(2))
const poly = (pts) => pts.map(([x, y], i) => (i ? 'L' : 'M') + f(x) + ' ' + f(y)).join('')

function terminal(s = 0.066) {
  const X = (x) => 12 + (x - 274) * s
  const Y = (y) => 12 + (y - 240) * s
  const tri = [[140, 132], [140, 348], [328, 240]].map(([x, y]) => [X(x), Y(y)])
  const g = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3]
  const inset = tri.map(([x, y]) => {
    const dx = x - g[0]
    const dy = y - g[1]
    const k = (Math.hypot(dx, dy) - 1.9) / Math.hypot(dx, dy)
    return [g[0] + dx * k, g[1] + dy * k]
  })
  return `<path d="${poly(inset)}Z" fill="currentColor"/><path d="M${f(X(330))} ${f(Y(326))}H${f(X(398))}" stroke-width="${f(44 * s)}"/>`
}

function tube(s = 0.057, len = 300, ratio = 0.5, rim = 26) {
  const { angle, r, m } = PIPE_VARIANTS.s20
  const th = (angle * Math.PI) / 180
  const u = [Math.cos(th), -Math.sin(th)]
  const n = [Math.sin(th), Math.cos(th)]
  const b = r * ratio
  const at = (sv, tv) => [m[0] + u[0] * sv + n[0] * tv, m[1] + u[1] * sv + n[1] * tv]
  const onEllipse = (c, a, bb, t) => [c[0] + a * Math.cos(t) * n[0] + bb * Math.sin(t) * u[0], c[1] + a * Math.cos(t) * n[1] + bb * Math.sin(t) * u[1]]
  const ex = Math.hypot(r * n[0], b * u[0])
  const ey = Math.hypot(r * n[1], b * u[1])
  const xs = [at(len, -r)[0], at(len, r)[0], m[0] - ex, m[0] + ex]
  const ys = [at(len, -r)[1], at(len, r)[1], m[1] - ey, m[1] + ey]
  const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
  const T = ([x, y]) => [12 + (x - c[0]) * s, 12 + (y - c[1]) * s]
  // Outline: the rod's far corners, then the mouth's back half (the rod's sides are tangent to it at t = 0 and -pi).
  const arc = Array.from({ length: 33 }, (_, i) => T(onEllipse(m, r, b, (-i / 32) * Math.PI)))
  const outline = [T(at(len, -r)), T(at(len, r)), ...arc]
  const hc = [m[0] + u[0] * b * 0.12, m[1] + u[1] * b * 0.12]
  const hollow = Array.from({ length: 48 }, (_, i) => T(onEllipse(hc, r - rim, b - rim * 0.7, (i / 48) * Math.PI * 2)))
  return `<path d="${poly(outline)}Z${poly(hollow)}Z" fill="currentColor" fill-rule="evenodd" stroke="none"/>`
}

function line(s = 0.06) {
  const pts = []
  for (let i = 0; i <= 48; i++) {
    const t = i / 48
    pts.push([12 + (120 + 272 * t - 256) * s, 12 + 46 * s * Math.sin(2 * Math.PI * 2 * t)])
  }
  return `<path d="${poly(pts)}" stroke-width="${f(44 * s)}"/>`
}

function route(s = 0.054) {
  const { from, to, r, path } = ROUTE
  const c = [(from[0] - r + to[0] + r) / 2, (to[1] - r + from[1] + r) / 2]
  const T = ([x, y]) => f(12 + (x - c[0]) * s) + ' ' + f(12 + (y - c[1]) * s)
  const dot = ([x, y]) => `<circle cx="${f(12 + (x - c[0]) * s)}" cy="${f(12 + (y - c[1]) * s)}" r="${f(r * s - 1)}" fill="currentColor"/>`
  return `<path d="M${T(path[0])}C${T(path[1])} ${T(path[2])} ${T(path[3])}" stroke-width="${f(44 * s)}"/>${dot(from)}${dot(to)}`
}

export function navGlyphs() {
  return { 'brand-terminal': terminal(), 'brand-tube': tube(), 'brand-line': line(), 'brand-route': route() }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [k, v] of Object.entries(navGlyphs())) console.log(`  '${k}':\n    '${v}',`)
}
