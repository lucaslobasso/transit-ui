#!/usr/bin/env node
// Lints CSS for features Chromium 63 (Tizen 5.0) lacks. No dependencies.
//
//   node tools/lint-css.mjs [file-or-dir ...]     (default: src/)
//
// Exits 1 with file:line:col messages on any hit. Covers the list in each app's
// client/shells/tizen/assemble.mjs (aspect-ratio, inset, clamp, :focus-visible, :is/:where/
// :has, backdrop-filter, gap) plus the rest of the CLAUDE.md rules: min()/max(), CSS
// nesting, env() outside @supports, and a few later additions (individual transform
// properties, color-mix, @container/@layer/@property, complex :not()).
// Stricter than assemble.mjs on one point: any `gap` / `row-gap` / `column-gap` is an error,
// because CLAUDE.md says to use `grid-gap` (and margins in flexbox); `grid-gap`,
// `grid-row-gap` and `grid-column-gap` are allowed.
// Web-only stylesheets (file name *.web.css; none in transit-ui since 0.4.0) may use backdrop-filter:
// the apps import them behind `if (!__TIZEN__)`, so they never reach a TV bundle. Every other
// rule still applies to them.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Plain pattern rules, matched against CSS with comments and strings blanked out. */
const RULES = [
  [/aspect-ratio\s*:/g, 'aspect-ratio (use padding-top on a zero-height box)'],
  [/(^|[;{\s])inset(-[a-z-]+)?\s*:/g, 'inset (use top/right/bottom/left)'],
  [/(^|[^\w-])clamp\(/g, 'clamp() (use media queries)'],
  [/(^|[^\w-])min\(/g, 'min() (use media queries / max-width)'],
  [/(^|[^\w-])max\(/g, 'max() (use media queries / min-width)'],
  [/:focus-visible/g, ':focus-visible (use :focus; the app moves focus itself)'],
  [/:(is|where|has)\(/g, ':is()/:where()/:has() (write the selectors out)'],
  [/backdrop-filter/g, 'backdrop-filter (use a solid or gradient scrim)'],
  [/(^|[^\w-])(gap|row-gap|column-gap)\s*:/g, 'gap (flex gap is missing; use margins, or grid-gap in grid)'],
  [/(^|[;{\s])(translate|rotate|scale)\s*:/g, 'individual transform property (use transform:)'],
  [/color-mix\(/g, 'color-mix() (use rgba(var(--x-rgb), a))'],
  [/@(container|layer|property)\b/g, '@container/@layer/@property'],
  [/:not\([^)]*[\s,>+~][^)]*\)/g, ':not() with a complex selector (Chromium 63 takes one simple selector)'],
]

/** Blanks comments and string contents, keeping offsets and newlines. */
function blank(text) {
  let out = ''
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      const stop = end === -1 ? text.length : end + 2
      out += text.slice(i, stop).replace(/[^\n]/g, ' ')
      i = stop
    } else if (c === '"' || c === "'") {
      let j = i + 1
      while (j < text.length && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1
      out += c + text.slice(i + 1, j).replace(/[^\n]/g, ' ') + (text[j] === c ? c : '')
      i = text[j] === c ? j + 1 : j
    } else {
      out += c
      i++
    }
  }
  return out
}

function position(text, offset) {
  let line = 1
  let last = -1
  for (let i = 0; i < offset; i++) if (text[i] === '\n') { line++; last = i }
  return `${line}:${offset - last}`
}

/** True for a web-only stylesheet (never in a TV build): backdrop-filter is allowed there. */
export const isWebOnly = (file) => /\.web\.css$/i.test(file || '')

/** Returns [{ offset, message }] for one stylesheet's text. `opts.webOnly` allows backdrop-filter. */
export function lintCss(text, opts = {}) {
  const src = blank(text)
  const hits = []
  for (const [re, message] of RULES) {
    if (opts.webOnly && /^backdrop-filter/.test(message)) continue
    re.lastIndex = 0
    let m
    while ((m = re.exec(src))) {
      const lead = m[1] && /^[;{\s]$|^[^\w-]$/.test(m[1]) ? m[1].length : 0
      hits.push({ offset: m.index + lead, message })
    }
  }

  // Structure: nesting (a block opened inside a style rule, or `&`) and env() outside @supports.
  // Stack entries: 'group' (@media/@supports/@document), 'supports', 'keyframes', 'rule'.
  const stack = []
  let segStart = 0
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (c === '{') {
      const prelude = src.slice(segStart, i).trim()
      const top = stack[stack.length - 1]
      if (top === 'rule') hits.push({ offset: segStart + (src.slice(segStart, i).length - src.slice(segStart, i).trimStart().length), message: 'CSS nesting (a rule inside a rule)' })
      if (/^@supports\b/i.test(prelude)) stack.push('supports')
      else if (/^@(media|document|-moz-document)\b/i.test(prelude)) stack.push('group')
      else if (/^@(-webkit-)?keyframes\b/i.test(prelude)) stack.push('keyframes')
      else stack.push('rule') // style rule, @font-face, @page, keyframe selector
      segStart = i + 1
    } else if (c === '}') {
      stack.pop()
      segStart = i + 1
    } else if (c === ';') {
      segStart = i + 1
    } else if (c === '&' && stack[stack.length - 1] !== undefined) {
      hits.push({ offset: i, message: 'CSS nesting selector (&)' })
    } else if (c === 'e' && src.startsWith('env(', i) && !/[\w-]/.test(src[i - 1] || '')) {
      const inSupports = stack.indexOf('supports') !== -1 || /^@supports\b/i.test(src.slice(segStart, i).trim())
      if (!inSupports) hits.push({ offset: i, message: 'env() outside @supports' })
    }
  }
  return hits.sort((a, b) => a.offset - b.offset)
}

function collect(path, out) {
  const st = statSync(path)
  if (st.isDirectory()) {
    for (const name of readdirSync(path).sort()) {
      if (name === 'node_modules' || name.startsWith('.')) continue
      collect(join(path, name), out)
    }
  } else if (path.endsWith('.css')) {
    out.push(path)
  }
  return out
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const root = resolve(fileURLToPath(import.meta.url), '..', '..')
  const args = process.argv.slice(2)
  const targets = args.length ? args : [join(root, 'src')]
  const files = []
  for (const t of targets) collect(resolve(t), files)
  let count = 0
  for (const f of files) {
    const text = readFileSync(f, 'utf8')
    for (const h of lintCss(text, { webOnly: isWebOnly(f) })) {
      count++
      console.error(`${relative(process.cwd(), f)}:${position(text, h.offset)}: ${h.message}`)
    }
  }
  if (count) {
    console.error(`\nlint-css: ${count} problem${count === 1 ? '' : 's'} in ${files.length} file${files.length === 1 ? '' : 's'} (Chromium 63 / Tizen 5.0).`)
    process.exit(1)
  }
  console.log(`lint-css: ${files.length} file${files.length === 1 ? '' : 's'} clean (Chromium 63 / Tizen 5.0).`)
}
