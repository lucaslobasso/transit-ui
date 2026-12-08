// Regenerates docs/images/*.png from the repo's own demo pages (and, optionally, the live apps).
//   npm i --no-save playwright-core            (once)
//   node tools/screenshots.mjs                 demo pictures only
//   TRANSIT_DEVICE_KEY=... node tools/screenshots.mjs --live   also the nav crops of the running apps
// Env: EDGE (path to msedge/chrome), TRANSIT_HOST (default http://localhost).
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs', 'images');
fs.mkdirSync(out, { recursive: true });
const url = (p) => pathToFileURL(path.join(root, p)).href;
const exe = process.env.EDGE || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
const live = process.argv.includes('--live');

const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const pg = await ctx.newPage();

// Sections of the specimen (tokens and components), as picture-sized crops.
await pg.goto(url('demo/specimen.html'));
await pg.waitForTimeout(1200);
const sections = { 'Colour': 'tokens-colour', 'Type scale (Fira Code)': 'tokens-type', 'Buttons': 'components-buttons',
  'Fields, toggles, sliders, progress': 'components-fields', 'Sheet, dialog, toast': 'components-dialog' };
const maxWidth = { 'components-fields': 720, 'components-dialog': 600 }; // no empty right-hand side
for (const el of await pg.$$('.sp-section')) {
  const title = (await (await el.$('h2')).textContent()).trim();
  const name = sections[title];
  if (!name) continue;
  const box = await el.boundingBox();
  await pg.screenshot({ path: path.join(out, name + '.png'), fullPage: true,
    clip: { x: box.x, y: box.y, width: Math.min(box.width, maxWidth[name] || box.width), height: box.height } });
}

// One palette strip per accent, stacked into a single sheet.
const strips = [];
for (const a of ['terminal', 'tube', 'line', 'route', 'dial']) {
  await pg.goto(url('docs/accent-strip.html') + '?accent=' + a);
  await pg.waitForTimeout(500);
  strips.push({ a, buf: await pg.screenshot({ clip: { x: 0, y: 0, width: 1200, height: 112 } }) });
}
const sheet = await ctx.newPage();
await sheet.setViewportSize({ width: 1200, height: 112 * strips.length });
await sheet.setContent('<body style="margin:0;background:#111">' + strips.map((s) => `<img style="display:block" src="data:image/png;base64,${s.buf.toString('base64')}">`).join('') + '</body>');
await sheet.screenshot({ path: path.join(out, 'accents.png') });

// Nav of each app (the demo renders the real nav.css + Nav markup); --live swaps in the running app.
const navs = [];
for (const a of ['terminal', 'tube', 'line', 'route']) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })).newPage();
  await p.goto(url('demo/nav.html') + '?accent=' + a + '&toast=0');
  await p.waitForTimeout(1200);
  navs.push({ a, demo: await p.screenshot({ clip: { x: 0, y: 0, width: 76, height: 720 } }) });
}
const liveNavs = {};
if (live) {
  const key = process.env.TRANSIT_DEVICE_KEY;
  if (!key) throw new Error('set TRANSIT_DEVICE_KEY for --live');
  const host = process.env.TRANSIT_HOST || 'http://localhost';
  for (const [a, port] of [['tube', 7336], ['line', 7337], ['route', 7338]]) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, extraHTTPHeaders: { 'X-Transit-Device': key } });
    const p = await c.newPage();
    await p.goto(`${host}:${port}`, { waitUntil: 'networkidle' }).catch(() => {});
    await p.waitForTimeout(3000);
    liveNavs[a] = await p.screenshot({ clip: { x: 0, y: 0, width: 76, height: 720 } });
  }
}
const cols = navs.map((n) => {
  const buf = liveNavs[n.a] || n.demo;
  return `<figure style="margin:0 2rem;text-align:center;font:600 14px monospace;color:#ddd"><img style="display:block;height:720px;border-radius:6px" src="data:image/png;base64,${buf.toString('base64')}"><figcaption style="margin-top:10px">${n.a[0].toUpperCase() + n.a.slice(1)}</figcaption></figure>`;
}).join('');
const np = await ctx.newPage();
await np.setViewportSize({ width: 800, height: 790 });
await np.setContent(`<body style="margin:0;padding:24px 0;background:#141414;display:flex;justify-content:center;width:800px">${cols}</body>`);
await np.screenshot({ path: path.join(out, 'nav-rails.png') });

await browser.close();
console.log('wrote', fs.readdirSync(out).join(', '));
