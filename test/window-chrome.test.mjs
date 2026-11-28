// Tests for src/window-chrome.ts (the Windows app caption's drag region and host messages).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chromeMessage,
  emptyChrome,
  intersect,
  parseHostMessage,
  sameChrome,
  subtractAll,
  subtractRect,
  toDevice,
} from '../src/window-chrome.ts'

const R = (x, y, w, h) => ({ x, y, w, h })
const area = (rs) => rs.reduce((s, r) => s + r.w * r.h, 0)

test('intersect: overlap, touching edges and no overlap', () => {
  assert.deepEqual(intersect(R(0, 0, 10, 10), R(5, 5, 10, 10)), R(5, 5, 5, 5))
  assert.equal(intersect(R(0, 0, 10, 10), R(10, 0, 5, 5)), null)
  assert.equal(intersect(R(0, 0, 10, 10), R(20, 20, 5, 5)), null)
})

test('subtractRect cuts a hole into at most four pieces that cover the rest exactly', () => {
  const a = R(0, 0, 100, 40)
  const pieces = subtractRect(a, R(30, 10, 20, 10))
  assert.equal(pieces.length, 4)
  assert.equal(area(pieces), 100 * 40 - 20 * 10)
  for (const p of pieces) assert.equal(intersect(p, R(30, 10, 20, 10)), null)
  // A button through the whole strip height leaves a left and a right part only.
  assert.deepEqual(subtractRect(a, R(30, -5, 20, 60)), [R(0, 0, 30, 40), R(50, 0, 50, 40)])
  // No overlap: unchanged; full cover: nothing.
  assert.deepEqual(subtractRect(a, R(200, 0, 5, 5)), [a])
  assert.deepEqual(subtractRect(a, R(-1, -1, 200, 200)), [])
})

test('subtractAll removes every hole and drops slivers', () => {
  const strip = R(72, 0, 1848, 44)
  const holes = [R(100, 10, 40, 24), R(1700, 8, 212, 34), R(400, 30, 80, 60)]
  const out = subtractAll([strip], holes)
  for (const p of out) for (const h of holes) assert.equal(intersect(p, h), null, JSON.stringify(p))
  // Everything but the holes, less the 2px band under the pill (dropped as a sliver).
  assert.equal(area(out), area([strip]) - 40 * 24 - 212 * 34 - 80 * 14 - 212 * 2)
  // Two buttons 2px apart: the gap between them is not a drag piece.
  const tight = subtractAll([R(0, 0, 100, 40)], [R(0, 0, 49, 40), R(51, 0, 49, 40)])
  assert.deepEqual(tight, [])
})

test('toDevice scales to physical pixels and keeps touching rects touching', () => {
  assert.deepEqual(toDevice(R(10, 0, 46, 32), 1), [10, 0, 46, 32])
  assert.deepEqual(toDevice(R(10, 0, 46, 32), 1.5), [15, 0, 69, 48])
  // 1.25: 33.3 -> 42 / 41.6, edges rounded on their own.
  const a = toDevice(R(0, 0, 33.3, 10), 1.25)
  const b = toDevice(R(33.3, 0, 33.3, 10), 1.25)
  assert.equal(a[0] + a[2], b[0])
  assert.deepEqual(toDevice(R(1, 1, 1, 1), 0), [1, 1, 1, 1])
})

test('chromeMessage: device rects, buttons left out when not laid out', () => {
  const m = chromeMessage([R(72, 0, 100, 44)], { min: R(1700, 10, 46, 28), max: null, close: R(1800, 10, 46, 28) }, 2)
  assert.deepEqual(m, { type: 'chrome', drag: [[144, 0, 200, 88]], min: [3400, 20, 92, 56], close: [3600, 20, 92, 56] })
  assert.deepEqual(emptyChrome(), { type: 'chrome', drag: [] })
  assert.ok(sameChrome(m, JSON.parse(JSON.stringify(m))))
  assert.ok(!sameChrome(null, m))
  assert.ok(!sameChrome(m, emptyChrome()))
})

test('parseHostMessage reads the host protocol and ignores the rest', () => {
  assert.deepEqual(parseHostMessage('window-state:max'), { kind: 'state', value: 'max' })
  assert.deepEqual(parseHostMessage('window-state:fullscreen'), { kind: 'state', value: 'fullscreen' })
  assert.deepEqual(parseHostMessage('window-active:0'), { kind: 'active', value: false })
  assert.deepEqual(parseHostMessage('window-hover:close'), { kind: 'hover', value: 'close' })
  assert.deepEqual(parseHostMessage('window-hover:'), { kind: 'hover', value: '' })
  assert.deepEqual(parseHostMessage('window-press:min'), { kind: 'press', value: 'min' })
  assert.equal(parseHostMessage('window-state:huge'), null)
  assert.equal(parseHostMessage('window-hover:help'), null)
  assert.equal(parseHostMessage('fullscreen-changed:1'), null)
  assert.equal(parseHostMessage({ type: 'chrome' }), null)
  assert.equal(parseHostMessage('media:play'), null)
})
