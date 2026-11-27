// Tests for src/nav-order.ts (the phone bar's Search-in-the-middle order).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { centerOrder } from '../src/nav-order.ts'

test('puts the centre item in the middle of an odd row', () => {
  assert.deepEqual(centerOrder(['search', 'home', 'movies', 'shows', 'settings'], 'search'), ['home', 'movies', 'search', 'shows', 'settings'])
  assert.deepEqual(centerOrder(['search', 'home', 'settings'], 'search'), ['home', 'search', 'settings'])
})

test('sits right of the centre with an even count', () => {
  assert.deepEqual(centerOrder(['search', 'home', 'manga', 'settings'], 'search'), ['home', 'manga', 'search', 'settings'])
  assert.deepEqual(centerOrder(['search', 'home', 'a', 'b', 'c', 'settings'], 'search'), ['home', 'a', 'b', 'search', 'c', 'settings'])
})

test('leaves the row alone without the centre item, and does not mutate it', () => {
  const ids = ['home', 'settings']
  assert.deepEqual(centerOrder(ids, 'search'), ['home', 'settings'])
  assert.notEqual(centerOrder(ids, 'search'), ids)
  assert.deepEqual(centerOrder(['search'], 'search'), ['search'])
})
