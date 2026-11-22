import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const decls = (block) => block.split(';').map((d) => d.trim()).filter(Boolean).sort();
// The light set appears twice per file (system light, and data-theme=light); both must match.
function lightBlocks(file) {
  const css = readFileSync(join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const sys = /:root:not\(\[data-theme=dark\]\)\s*\{([^}]*)\}/.exec(css);
  const pin = /:root\[data-theme=light\]\s*\{([^}]*)\}/.exec(css);
  assert.ok(sys && pin, file);
  assert.match(css, /@media \(prefers-color-scheme: light\)/, file);
  return [decls(sys[1]), decls(pin[1])];
}

test('light theme: system and pinned blocks are identical and cover the neutrals', () => {
  const [a, b] = lightBlocks('src/themes/light.css');
  assert.deepEqual(a, b);
  const names = a.map((d) => d.split(':')[0]);
  for (const v of ['color-scheme', '--bg', '--bg-rgb', '--surface-1', '--surface-2', '--surface-3', '--line', '--glass', '--glass-strong', '--text', '--text-rgb', '--text-2', '--muted', '--danger', '--on-danger']) {
    assert.ok(names.includes(v), v);
  }
  assert.ok(!names.some((n) => n.startsWith('--accent') || n === '--focus' || n === '--on-accent'), 'accents live in accents/*.css');
});

test('dial accent: dark defaults plus identical light blocks', () => {
  const [a, b] = lightBlocks('src/accents/dial.css');
  assert.deepEqual(a, b);
  const css = readFileSync(join(ROOT, 'src/accents/dial.css'), 'utf8');
  assert.match(css, /--accent: #a68bff;/);
  assert.ok(a.includes('--accent: #6d4fe0'));
  assert.ok(a.includes('--accent-rgb: 109, 79, 224'));
});
