import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintCss, isWebOnly } from '../tools/lint-css.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The custom properties of the first `:root { }` block. */
function rootVars(file) {
  const m = /:root\s*\{([^}]*)\}/.exec(read(file));
  const out = {};
  for (const d of m[1].split(';')) {
    const i = d.indexOf(':');
    if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  }
  return out;
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const ROLES = ['--bg', '--bg-rgb', '--surface-1', '--surface-1-rgb', '--surface-2', '--surface-2-rgb', '--surface-3', '--surface-3-rgb',
  '--line', '--glass', '--glass-strong', '--text', '--text-rgb', '--text-2', '--muted', '--accent-identity', '--accent-identity-rgb',
  '--accent', '--accent-rgb', '--on-accent', '--focus', '--secondary', '--secondary-rgb', '--on-secondary',
  '--paper', '--paper-rgb', '--on-paper', '--on-paper-rgb', '--warm', '--warm-rgb', '--bg-ambient', '--nav-tint',
  '--nav-surface', '--nav-surface-rgb'];

for (const app of ['terminal', 'tube', 'line']) {
  test(`${app} theme: every role set, -rgb twins match, WCAG contrast`, () => {
    const t = { ...rootVars('src/tokens.css'), ...rootVars(`src/accents/${app}.css`) };
    const own = rootVars(`src/accents/${app}.css`);
    for (const r of ROLES) assert.ok(own[r], `${app} sets ${r}`);
    for (const [k, v] of Object.entries(t)) {
      if (!k.endsWith('-rgb') || !t[k.slice(0, -4)] || !/^#[0-9a-f]{6}$/i.test(t[k.slice(0, -4)])) continue;
      assert.equal(v.replace(/\s/g, ''), rgb(t[k.slice(0, -4)]).join(','), `${app} ${k}`);
    }
    const bg = t['--bg'];
    for (const k of ['--text', '--text-2', '--muted', '--accent', '--danger', '--success']) assert.ok(ratio(t[k], bg) >= 4.5, `${app} ${k} on bg ${ratio(t[k], bg).toFixed(2)}`);
    assert.ok(ratio(t['--muted'], t['--surface-2']) >= 4.5, `${app} muted on surface-2`);
    assert.ok(ratio(t['--accent'], t['--surface-3']) >= 3, `${app} accent on surface-3`);
    assert.ok(ratio(t['--focus'], bg) >= 3, `${app} focus`);
    assert.ok(ratio(t['--secondary'], bg) >= 3, `${app} secondary fill on bg`);
    assert.ok(ratio(t['--on-accent'], t['--accent']) >= 4.5, `${app} on-accent`);
    assert.ok(ratio(t['--on-secondary'], t['--secondary']) >= 4.5, `${app} on-secondary`);
    assert.ok(ratio(t['--on-danger'], t['--danger']) >= 4.5, `${app} on-danger`);
    // 0.3.1 palette roles: text on paper, paper as a fill, the progress colour(s) as UI.
    assert.ok(ratio(t['--on-paper'], t['--paper']) >= 4.5, `${app} on-paper on paper ${ratio(t['--on-paper'], t['--paper']).toFixed(2)}`);
    assert.ok(ratio(t['--paper'], bg) >= 3, `${app} paper fill on bg`);
    const fill = t['--progress-fill'];
    const hexes = /^var\(--(\w[\w-]*)\)$/.test(fill) ? [t['--' + /^var\(--([\w-]+)\)$/.exec(fill)[1]]] : fill.match(/#[0-9a-f]{6}/gi);
    assert.ok(hexes && hexes.length, `${app} progress fill resolves to colours`);
    for (const h of hexes) assert.ok(ratio(h, bg) >= 3, `${app} progress ${h} on bg ${ratio(h, bg).toFixed(2)}`);
    // 0.3.3 roles: the solid nav surface (a step off --bg) carries text, muted text and the
    // secondary count badges; paper is also text (section titles, eyebrows); secondary fills buttons.
    const nav = t['--nav-surface'];
    assert.ok(ratio(nav, bg) >= 1.05, `${app} nav surface distinct from bg ${ratio(nav, bg).toFixed(3)}`);
    assert.ok(lum(nav) > lum(bg), `${app} nav surface lighter than bg`);
    assert.ok(ratio(t['--text'], nav) >= 7, `${app} text on nav ${ratio(t['--text'], nav).toFixed(2)}`);
    assert.ok(ratio(t['--muted'], nav) >= 4.5, `${app} muted on nav ${ratio(t['--muted'], nav).toFixed(2)}`);
    assert.ok(ratio(t['--secondary'], nav) >= 2.5, `${app} secondary badge on nav ${ratio(t['--secondary'], nav).toFixed(2)}`);
    assert.ok(ratio(t['--paper'], bg) >= 4.5, `${app} paper as text on bg ${ratio(t['--paper'], bg).toFixed(2)}`);
    assert.ok(ratio(t['--on-paper'], t['--paper']) >= 7, `${app} on-paper (title pills) ${ratio(t['--on-paper'], t['--paper']).toFixed(2)}`);
    // --warm is a background hue only: it must stay dark enough that --text keeps 4.5:1 over it.
    assert.ok(ratio(t['--text'], t['--warm']) >= 4.5, `${app} text over warm ${ratio(t['--text'], t['--warm']).toFixed(2)}`);
  });
}

test('tube: accent and danger are clearly different hues', () => {
  const t = { ...rootVars('src/tokens.css'), ...rootVars('src/accents/tube.css') };
  const hue = (hex) => {
    const [r, g, b] = rgb(hex).map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const diff = Math.abs(hue(t['--accent']) - hue(t['--danger']));
  assert.ok(Math.min(diff, 360 - diff) >= 30, `hue distance ${Math.min(diff, 360 - diff).toFixed(0)}`);
});

test('lint-css: backdrop-filter only in *.web.css, and glass.web.css is clean', () => {
  assert.equal(isWebOnly('src/glass.web.css'), true);
  assert.equal(isWebOnly('src/base.css'), false);
  assert.equal(lintCss('a { backdrop-filter: blur(2px); }').length, 1);
  assert.equal(lintCss('a { backdrop-filter: blur(2px); }', { webOnly: true }).length, 0);
  assert.equal(lintCss('a { gap: 1px; }', { webOnly: true }).length, 1, 'other rules still apply');
  assert.deepEqual(lintCss(readFileSync(join(ROOT, 'src/glass.web.css'), 'utf8'), { webOnly: true }), []);
  for (const f of ['src/base.css', 'src/nav.css', 'src/tokens.css']) assert.ok(!/backdrop-filter/.test(read(f)), f);
});
