// The size scale (0.4.0, DESIGN.md "Sizes"): tokens on the 0.4rem grid, the nav and the controls
// sized from them, touch targets >= 44px on phones, and the nav brand glyphs equal to their generator.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ICONS } from '../src/icons.ts'
import { navGlyphs } from '../tools/appicons/nav-glyphs.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
const tokens = read('src/tokens.css')
const nav = read('src/nav.css')
const base = read('src/base.css')

/** The value of a custom property in the first :root block. */
function token(name) {
  const root = tokens.slice(tokens.indexOf(':root {'), tokens.indexOf('\n}', tokens.indexOf(':root {')))
  const m = root.match(new RegExp('\\s' + name.replace(/-/g, '\\-') + ':\\s*([^;]+);'))
  assert.ok(m, name + ' is defined')
  return m[1].trim()
}
const rem = (v) => {
  const m = /^(-?[\d.]+)rem$/.exec(v)
  assert.ok(m, v + ' is a rem length')
  return +m[1]
}
const onGrid = (x, step) => Math.abs(x / step - Math.round(x / step)) < 1e-9

/** The declarations of the first rule whose selector list is exactly `sel` (optionally inside a block). */
function rule(css, sel, from = 0) {
  const i = css.indexOf('\n' + sel + ' {', from)
  assert.ok(i >= 0, 'rule ' + sel)
  return css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i))
}

test('spacing and sizing tokens sit on the 0.4rem grid (half-steps only where named)', () => {
  for (const n of ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6', '--s7', '--pad', '--icon-sm', '--icon-md', '--hit-min',
    '--ctl-h', '--ctl-h-sm', '--ctl-h-lg', '--pill-h', '--title-lh', '--rail-w', '--nav-tile', '--nav-gap', '--tabbar-h', '--tab-h']) {
    assert.ok(onGrid(rem(token(n)), 0.4), n + ' = ' + token(n) + ' is a multiple of 0.4rem')
  }
  // Half-steps: the named half unit and the page top (brand centre line 3.8rem minus half a title row).
  assert.equal(rem(token('--s0')), 0.2)
  assert.ok(onGrid(rem(token('--page-top')), 0.2))
})

test('the page title row centres on the rail brand line', () => {
  const pad = /padding:\s*([\d.]+)rem 0/.exec(rule(nav, '.nav'))
  assert.ok(pad, '.nav padding-top in rem')
  const brandCentre = +pad[1] + rem(token('--nav-tile')) / 2
  assert.ok(Math.abs(rem(token('--page-top')) + rem(token('--title-lh')) / 2 - brandCentre) < 1e-9,
    'page-top + title-lh / 2 = ' + brandCentre + 'rem')
})

test('touch targets reach 44px at the smallest phone rem; the phone raises the controls to it', () => {
  // tokens.css: below 1280px the rem is 11.5px - 0.0651vw; at a 320px phone that is ~11.29px.
  const phoneRem = 11.5 - 0.0651 * 3.2
  assert.ok(rem(token('--hit-min')) * phoneRem >= 44, '--hit-min >= 44px')
  assert.ok(rem(token('--tab-h')) * phoneRem >= 44, 'phone bar slots >= 44px')
  assert.match(tokens, /@media \(max-width: 899\.98px\)\s*{\s*:root {[^}]*}\s*html:not\(\.tv\)\s*{\s*--ctl-h:\s*var\(--hit-min\);\s*--ctl-h-sm:\s*var\(--hit-min\);/)
})

test('nav icons, the brand glyph and the rows take their sizes from the tokens', () => {
  const n = rule(nav, '.nav')
  assert.match(n, /--nv-tile:\s*var\(--nav-tile\)/)
  assert.match(n, /--nv-icon:\s*var\(--icon-md\)/)
  assert.match(n, /--nv-pad:\s*calc\(\(var\(--nv-tile\) - var\(--nv-icon\)\) \/ 2\)/)
  for (const sel of ['.nav-icon', '.nav-mark']) {
    const r = rule(nav, sel)
    assert.match(r, /width:\s*var\(--nv-icon\)/, sel + ' width')
    assert.match(r, /height:\s*var\(--nv-icon\)/, sel + ' height')
    assert.match(r, /top:\s*var\(--nv-pad\)/, sel + ' top')
    assert.match(r, /left:\s*var\(--nv-pad\)/, sel + ' left')
  }
  const brand = rule(nav, '.nav-brand')
  assert.match(brand, /width:\s*var\(--nv-tile\)/)
  assert.match(brand, /height:\s*var\(--nv-tile\)/)
  assert.match(rule(nav, '.nav-item'), /margin:\s*0 0 var\(--nav-gap\) var\(--nv-x\)/)
  // The phone bar: the same icon size as the rail, slots of --tab-h.
  const bar = nav.slice(nav.indexOf('@media (max-width: 899.98px)'))
  assert.match(bar, /html:not\(\.tv\) \.nav-icon {[^}]*width:\s*var\(--icon-md\);[^}]*height:\s*var\(--icon-md\);/)
  assert.match(bar, /height:\s*var\(--tab-h\)/)
  assert.match(bar, /height:\s*var\(--tabbar-h\)/)
})

test('controls take their heights from the tokens', () => {
  assert.match(rule(base, '.btn'), /height:\s*var\(--ctl-h\)/)
  assert.match(base, /\.btn-icon { width: var\(--ctl-h\); padding: 0; }/)
  assert.match(base, /\.btn-sm { height: var\(--ctl-h-sm\);/)
  assert.match(rule(base, '.chip, .btn-chip'), /height:\s*var\(--ctl-h-sm\)/)
  assert.match(rule(base, '.field'), /height:\s*var\(--ctl-h-lg\)/)
  assert.match(rule(base, '.title-paper'), /height:\s*var\(--pill-h\)/)
  assert.match(rule(base, '.list-item'), /min-height:\s*var\(--hit-min\)/)
})

test('the nav brand glyphs in icons.ts are the generator output', () => {
  const g = navGlyphs()
  assert.deepEqual(Object.keys(g), ['brand-terminal', 'brand-tube', 'brand-line', 'brand-route'])
  for (const [k, v] of Object.entries(g)) assert.equal(ICONS[k], v, k + ' matches tools/appicons/nav-glyphs.mjs')
})

test('Nav draws brand.glyph with the icon set, not the app-icon tile', () => {
  const src = readFileSync(join(ROOT, 'src/Nav.tsx'), 'utf8')
  assert.match(src, /glyph\?: IconName/)
  assert.match(src, /<span class="nav-mark nav-mark-glyph" aria-hidden="true"><Icon name={glyph} \/><\/span>/)
})
