import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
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
  '--nav-surface', '--nav-surface-rgb', '--nav-text', '--nav-text-rgb', '--nav-label', '--nav-muted', '--nav-current',
  '--nav-focus', '--nav-badge', '--on-nav-badge', '--nav-online'];

/** Palette colour each app's nav is painted in (exact), and the job of each palette colour. */
const NAV_COLOUR = { terminal: '#477998', tube: '#691e0d', line: '#2c6e49', route: '#5e2a55' };

for (const app of ['terminal', 'tube', 'line', 'route']) {
  test(`${app} theme: every role set, -rgb twins match, WCAG contrast`, () => {
    const t = { ...rootVars('src/tokens.css'), ...rootVars(`src/accents/${app}.css`) };
    const own = rootVars(`src/accents/${app}.css`);
    for (const r of ROLES) assert.ok(own[r], `${app} sets ${r}`);
    for (const [k, v] of Object.entries(t)) {
      if (!k.endsWith('-rgb') || !t[k.slice(0, -4)] || !/^#[0-9a-f]{6}$/i.test(t[k.slice(0, -4)])) continue;
      assert.equal(v.replace(/\s/g, ''), rgb(t[k.slice(0, -4)]).join(','), `${app} ${k}`);
    }
    const bg = t['--bg'];
    const acText = /^var\(--accent\)$/.test(t['--accent-text']) ? t['--accent'] : t['--accent-text'];
    t['--accent-text'] = acText;
    // The accent as a fill (buttons, toggles): visible on the page, its own text readable. As text
    // and icons, --accent-text (= --accent unless the theme's accent is a dark fill) keeps 4.5:1.
    assert.ok(ratio(t['--accent'], bg) >= 2, `${app} accent fill on bg ${ratio(t['--accent'], bg).toFixed(2)}`);
    for (const k of ['--text', '--text-2', '--muted', '--accent-text', '--danger', '--success']) assert.ok(ratio(t[k], bg) >= 4.5, `${app} ${k} on bg ${ratio(t[k], bg).toFixed(2)}`);
    assert.ok(ratio(t['--muted'], t['--surface-2']) >= 4.5, `${app} muted on surface-2`);
    assert.ok(ratio(t['--accent-text'], t['--surface-3']) >= 3, `${app} accent text on surface-3`);
    assert.ok(ratio(t['--focus'], bg) >= 3, `${app} focus`);
    assert.ok(ratio(t['--secondary'], bg) >= 3, `${app} secondary fill on bg`);
    assert.ok(ratio(t['--on-accent'], t['--accent']) >= 4.5, `${app} on-accent`);
    const res = (k) => { const m = /^var\(--([\w-]+)\)$/.exec(t[k]); return m ? res('--' + m[1]) : t[k]; };
    assert.ok(ratio(res('--on-accent-focus'), res('--accent-focus')) >= 4.5, `${app} primary button hover/focus text ${ratio(res('--on-accent-focus'), res('--accent-focus')).toFixed(2)}`);
    assert.ok(ratio(t['--on-secondary'], t['--secondary']) >= 4.5, `${app} on-secondary`);
    assert.ok(ratio(t['--on-danger'], t['--danger']) >= 4.5, `${app} on-danger`);
    // 0.3.1 palette roles: text on paper, paper as a fill, the progress colour(s) as UI.
    assert.ok(ratio(t['--on-paper'], t['--paper']) >= 4.5, `${app} on-paper on paper ${ratio(t['--on-paper'], t['--paper']).toFixed(2)}`);
    assert.ok(ratio(t['--paper'], bg) >= 3, `${app} paper fill on bg`);
    const fill = t['--progress-fill'];
    const hexes = /^var\(--(\w[\w-]*)\)$/.test(fill) ? [t['--' + /^var\(--([\w-]+)\)$/.exec(fill)[1]]] : fill.match(/#[0-9a-f]{6}/gi);
    assert.ok(hexes && hexes.length, `${app} progress fill resolves to colours`);
    for (const h of hexes) assert.ok(ratio(h, bg) >= 3, `${app} progress ${h} on bg ${ratio(h, bg).toFixed(2)}`);
    // 0.4.0 "nav on colour": the nav is a solid block of one exact palette colour, everything on
    // it in that palette's light colour.
    const nav = t['--nav-surface'];
    const v = (k) => { const m = /^var\(--([\w-]+)\)$/.exec(t[k]); return m ? t['--' + m[1]] : t[k]; };
    assert.equal(nav.toLowerCase(), NAV_COLOUR[app], `${app} nav is the palette colour`);
    assert.ok(Object.values(own).some((x) => x.toLowerCase() === NAV_COLOUR[app]) && own['--nav-surface-rgb'].replace(/\s/g, '') === rgb(nav).join(','), `${app} nav rgb twin`);
    // Distinct from the page: 1.5:1 by luminance, or 1.35:1 when the nav is a saturated colour on a
    // muted page (Tube: Molten Lava on Dark Coffee, 0.4.2; 1.40:1 since 0.4.4's 12% desaturation),
    // where the hue carries the difference.
    const sat = (hex) => { const c = rgb(hex); const mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };
    const navMin = sat(nav) - sat(bg) >= 0.4 ? 1.35 : 1.5;
    assert.ok(ratio(nav, bg) >= navMin, `${app} nav block distinct from bg ${ratio(nav, bg).toFixed(2)} (>= ${navMin})`);
    const navChecks = [['--nav-text', 4.5], ['--nav-label', 4.5], ['--nav-current', 4.5], ['--nav-muted', 3], ['--nav-focus', 3], ['--nav-badge', 3], ['--nav-online', 3]];
    for (const [k, min] of navChecks) assert.ok(ratio(v(k), nav) >= min, `${app} ${k} on nav ${ratio(v(k), nav).toFixed(2)} (>= ${min})`);
    assert.ok(ratio(v('--on-nav-badge'), v('--nav-badge')) >= 4.5, `${app} on-nav-badge ${ratio(v('--on-nav-badge'), v('--nav-badge')).toFixed(2)}`);
    assert.equal(own['--nav-text-rgb'].replace(/\s/g, ''), rgb(v('--nav-text')).join(','), `${app} --nav-text-rgb`);
    // The current item stands out from the inactive icons (not only by the edge bar).
    assert.ok(lum(v('--nav-current')) > lum(v('--nav-muted')), `${app} current brighter than muted`);
    assert.ok(ratio(t['--paper'], bg) >= 4.5, `${app} paper as text on bg ${ratio(t['--paper'], bg).toFixed(2)}`);
    assert.ok(ratio(t['--on-paper'], t['--paper']) >= 7, `${app} on-paper (title pills) ${ratio(t['--on-paper'], t['--paper']).toFixed(2)}`);
    // --warm is a background hue only: it must stay dark enough that --text keeps 4.5:1 over it.
    assert.ok(ratio(t['--text'], t['--warm']) >= 4.5, `${app} text over warm ${ratio(t['--text'], t['--warm']).toFixed(2)}`);
  });
}

test('palette roles: every palette colour has a visible job', () => {
  for (const app of ['terminal', 'tube', 'line', 'route']) {
    const own = rootVars(`src/accents/${app}.css`);
    const t = { ...rootVars('src/tokens.css'), ...own };
    const used = new Set(Object.entries(own).filter(([k]) => !k.startsWith('--palette-')).map(([, x]) => x.toLowerCase()));
    const n = Object.keys(own).filter((k) => k.startsWith('--palette-')).length;
    assert.equal(n, app === 'route' ? 6 : 4, `${app} palette size`);
    for (let i = 1; i <= n; i++) assert.ok(used.has(own['--palette-' + i].toLowerCase()), `${app} palette-${i} ${own['--palette-' + i]} used as a role`);
    assert.notEqual(t['--nav-current'], 'var(--accent)', `${app} nav-current is the light colour, not the accent`);
  }
  // Tube: Platinum is the progress colour.
  assert.equal(rootVars('src/accents/tube.css')['--progress-fill'], 'var(--secondary)');
});

// Tube (a red accent) and Route (a mauve one, 0.5.0) keep their accent far from the danger red.
for (const app of ['tube', 'route']) test(`${app}: accent and danger are clearly different hues`, () => {
  const t = { ...rootVars('src/tokens.css'), ...rootVars(`src/accents/${app}.css`) };
  const hue = (hex) => {
    const [r, g, b] = rgb(hex).map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const diff = Math.abs(hue(t['--accent']) - hue(t['--danger']));
  assert.ok(Math.min(diff, 360 - diff) >= 30, `hue distance ${Math.min(diff, 360 - diff).toFixed(0)}`);
});

// 0.4.0 "quiet": no blur anywhere in src (glass.web.css is gone), and every stylesheet lint-clean.
const cssFiles = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? cssFiles(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []);

test('src css: no backdrop-filter, no blur(), lint-css clean', () => {
  const files = cssFiles('src');
  assert.ok(files.length >= 8, `found ${files.length} stylesheets`);
  assert.ok(!files.some((f) => /glass\.web\.css$/.test(f)), 'glass.web.css is deleted');
  for (const f of files) {
    const css = read(f);
    assert.ok(!/backdrop-filter/.test(css), `${f}: backdrop-filter`);
    assert.ok(!/blur\(/.test(css), `${f}: blur(`);
    assert.deepEqual(lintCss(readFileSync(join(ROOT, f), 'utf8'), { webOnly: isWebOnly(f) }), [], f);
  }
  // The rule itself still holds for app CSS: backdrop-filter fails outside *.web.css.
  assert.equal(lintCss('a { backdrop-filter: blur(2px); }').length, 1);
});

test('quiet surfaces: legacy glass tokens are solid aliases, no ambient wash', () => {
  const t = rootVars('src/tokens.css');
  assert.equal(t['--glass-fill'], 'var(--surface-2)');
  assert.equal(t['--glass-fill-strong'], 'var(--surface-3)');
  assert.equal(t['--glass-fill-bar'], 'var(--surface-1)');
  assert.equal(t['--glass-sheen'], 'none');
  assert.equal(t['--glass-shadow'], 'var(--shadow-2)');
  for (const k of ['--glass-highlight', '--glass-glow']) assert.equal(t[k], 'transparent', k);
  for (const app of ['terminal', 'tube', 'line', 'route']) {
    const own = rootVars(`src/accents/${app}.css`);
    for (const k of ['--bg-ambient', '--nav-tint']) assert.equal(own[k], 'none', `${app} ${k}`);
    assert.ok(!Object.keys(own).some((k) => k.startsWith('--glass-') && k !== '--glass-strong'), `${app} overrides no glass alias`);
  }
  for (const f of ['src/base.css', 'src/nav.css']) assert.ok(!/--glass-(sheen|glow|highlight)/.test(read(f)), `${f} uses no sheen/glow/highlight`);
});
