// Tests for src/keys-mode.ts with a fake root/document (no jsdom).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { installKeysMode, isNavKey, isRealMove, pressHolder } from '../src/keys-mode.ts'

class Node_ {
  constructor(tag, attrs = {}, parent = null) { this.tagName = tag; this.attrs = attrs; this.parentElement = parent; this.blurred = 0 }
  closest(sel) { const a = sel.slice(1, -1); for (let n = this; n; n = n.parentElement) if (a in n.attrs) return n; return null }
  contains(o) { for (let n = o; n; n = n.parentElement) if (n === this) return true; return false }
  blur() { this.blurred++ }
}

function fake(initial = []) {
  const set = new Set(initial)
  const listeners = {}
  const body = new Node_('BODY')
  const doc = {
    body,
    activeElement: body,
    addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn) },
    removeEventListener(t, fn) { listeners[t] = (listeners[t] || []).filter((f) => f !== fn) },
  }
  const root = {
    ownerDocument: doc,
    classList: { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c) },
    set className(_) { throw new Error('className must not be written') },
  }
  const fire = (type, e = {}) => {
    const ev = { type, prevented: false, preventDefault() { this.prevented = true }, ...e }
    ;(listeners[type] || []).forEach((fn) => fn(ev))
    return ev
  }
  return { root, doc, body, set, fire, listeners }
}

test('isNavKey: arrows, Enter, Tab by key or keyCode', () => {
  for (const key of ['ArrowUp', 'ArrowLeft', 'Enter', 'Tab', 'Down']) assert.equal(isNavKey({ key }), true)
  for (const keyCode of [9, 13, 37, 40]) assert.equal(isNavKey({ keyCode }), true)
  assert.equal(isNavKey({ key: 'a', keyCode: 65 }), false)
  assert.equal(isNavKey({ key: 'Escape' }), false)
})

test('keys on a nav key, off on mouse/pointer down; other classes survive', () => {
  const { root, set, fire, listeners } = fake(['dark'])
  const off = installKeysMode(root)
  assert.ok(set.has('keys-mode') && set.has('dark') && !set.has('keys'))
  fire('keydown', { key: 'a' })
  assert.equal(set.has('keys'), false)
  fire('keydown', { key: 'ArrowDown' })
  assert.equal(set.has('keys'), true)
  fire('mousedown')
  assert.equal(set.has('keys'), false)
  fire('keydown', { keyCode: 13 })
  fire('pointerdown')
  assert.equal(set.has('keys'), false)
  off()
  assert.equal(set.has('keys-mode'), false)
  assert.equal(set.has('dark'), true)
  assert.equal(listeners.keydown.length + listeners.mousedown.length + listeners.pointerdown.length, 0)
})

test('a press on [data-f] does not focus it, reports it, and blurs the old focus', () => {
  const { root, doc, body, fire } = fake()
  const card = new Node_('DIV', { 'data-f': '' }, body)
  const label = new Node_('SPAN', {}, card)
  const other = new Node_('BUTTON', { 'data-f': '' }, body)
  const input = new Node_('INPUT', { 'data-f': '' }, body)
  const pressed = []
  installKeysMode(root, { onPress: (h) => pressed.push(h) })
  doc.activeElement = other
  fire('pointerdown', { target: label })
  assert.equal(other.blurred, 1)
  const md = fire('mousedown', { target: label })
  assert.equal(md.prevented, true)
  assert.deepEqual(pressed, [card])
  // Text fields still take focus; a press inside the focused element keeps it.
  assert.equal(fire('mousedown', { target: input }).prevented, false)
  doc.activeElement = card
  fire('pointerdown', { target: label })
  assert.equal(card.blurred, 0)
  assert.equal(pressHolder(new Node_('P', {}, body)), null)
})

test('options switch the blur and the preventDefault off', () => {
  const { root, doc, body, fire } = fake()
  const card = new Node_('DIV', { 'data-f': '' }, body)
  const other = new Node_('DIV', { 'data-f': '' }, body)
  installKeysMode(root, { blurOnPointer: false, noFocusOnPress: false })
  doc.activeElement = other
  assert.equal(fire('mousedown', { target: card }).prevented, false)
  assert.equal(other.blurred, 0)
})

test('html.tv: presses change nothing', () => {
  const { root, doc, body, set, fire } = fake(['tv', 'keys'])
  const card = new Node_('DIV', { 'data-f': '' }, body)
  installKeysMode(root)
  doc.activeElement = card
  const md = fire('mousedown', { target: body })
  assert.equal(set.has('keys'), true)
  assert.equal(md.prevented, false)
  assert.equal(card.blurred, 0)
})

test('isRealMove: only travel of MOVE_PX or more counts', () => {
  assert.equal(isRealMove(null, { x: 5, y: 5 }), false)
  assert.equal(isRealMove({ x: 5, y: 5 }, { x: 6, y: 6 }), false)
  assert.equal(isRealMove({ x: 5, y: 5 }, { x: 9, y: 5 }), true)
})

test('moving the mouse after a key ends keys mode; jitter and the TV do not', () => {
  const { root, set, fire, listeners } = fake()
  const off = installKeysMode(root)
  fire('mousemove', { clientX: 100, clientY: 100 })
  fire('keydown', { key: 'ArrowRight' })
  assert.equal(set.has('keys'), true)
  fire('mousemove', { clientX: 300, clientY: 300 }) // first move after the key: the anchor
  fire('mousemove', { clientX: 301, clientY: 301 }) // jitter
  assert.equal(set.has('keys'), true)
  fire('mousemove', { clientX: 320, clientY: 300 })
  assert.equal(set.has('keys'), false)
  set.add('tv')
  fire('keydown', { key: 'ArrowRight' })
  fire('mousemove', { clientX: 0, clientY: 0 })
  fire('mousemove', { clientX: 500, clientY: 500 })
  assert.equal(set.has('keys'), true)
  off()
  assert.equal((listeners.mousemove || []).length, 0)
})
