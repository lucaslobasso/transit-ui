// Every size of an app icon (tray, every .ico entry, the PNG fallbacks) is the same vector icon downscaled, so the
// glyph-to-tile proportions and position must match icon-512 at all sizes: within 0.03, or 1 px where a pixel is
// worth more than that (below 25 px the edge estimate itself is only good to about a pixel).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { measureApp } from '../tools/appicon-ratios.mjs'

const tol = (size) => Math.max(0.03, 1 / size)
for (const app of ['terminal', 'tube', 'line', 'route']) {
  test(`${app}: glyph proportions match icon-512 at every size`, () => {
    const all = measureApp(app)
    const ref = all.find((m) => m.name === 'icon-512.png')
    for (const m of all) {
      for (const k of ['w', 'h', 'cx', 'cy']) {
        assert.ok(Math.abs(m[k] - ref[k]) <= tol(m.size), `${app} ${m.name} ${k}: ${m[k].toFixed(3)} vs ${ref[k].toFixed(3)}`)
      }
    }
  })
}
