// Tests for the PIN gate's client logic: src/auth/pin.ts (keypad reducer, lockout countdown, the
// state -> render decision, keys, d-pad moves) and src/auth/auth.ts (the /api/auth client).
// Node >= 22.18 runs the .ts imports directly (type stripping).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  PIN_INITIAL, PIN_MAX, PAD_KEYS, canSubmit, checkUserForm, dotCount, formatWait, gateView, initials, lockUntil, lockoutLeft,
  nearestBox, pinKey, pinReducer,
} from '../src/auth/pin.ts'
import {
  AuthError, authCredentials, authErrorText, authHeaders, createAuthClient, fetchMediaToken, keepMediaToken, mediaTokenRefreshAt, notifyUnauthorized,
  onUnauthorized, parseState, withMediaToken,
} from '../src/auth/auth.ts'
import { deviceKey } from '../src/shell/shell.ts'
import { lintCss } from '../tools/lint-css.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const run = (actions, s = PIN_INITIAL) => actions.reduce(pinReducer, s)
const digits = (str) => [...str].map((d) => ({ type: 'digit', digit: d }))

test('pin reducer: digits up to 8, back, clear, submit only for 4-8 digits', () => {
  let s = run(digits('123'))
  assert.equal(s.digits, '123')
  assert.equal(canSubmit(s), false)
  assert.equal(run([{ type: 'submit' }], s), s, 'three digits do not submit')
  s = run(digits('4'), s)
  assert.equal(canSubmit(s), true)
  s = run(digits('567890'), s)
  assert.equal(s.digits.length, PIN_MAX, 'stops at 8')
  s = run([{ type: 'back' }, { type: 'back' }], s)
  assert.equal(s.digits, '123456')
  assert.equal(run([{ type: 'digit', digit: 'x' }], s), s)
  s = run([{ type: 'submit' }], s)
  assert.equal(s.busy, true)
  assert.equal(run([...digits('1'), { type: 'back' }, { type: 'clear' }], s), s, 'busy: keys do nothing')
  assert.equal(run([{ type: 'clear' }], run(digits('12'))).digits, '')
})

test('pin reducer: wrong clears and shakes, locked blocks digits until unlock, failed keeps the digits', () => {
  let s = run([...digits('1234'), { type: 'submit' }, { type: 'wrong' }])
  assert.deepEqual([s.digits, s.busy, s.error, s.shake], ['', false, 'Wrong PIN', 1])
  s = run(digits('5'), s)
  assert.equal(s.error, null, 'typing clears the message')
  s = run([{ type: 'locked', until: 9000 }], s)
  assert.deepEqual([s.digits, s.lockedUntil, s.shake], ['', 9000, 2])
  assert.equal(run(digits('1'), s).digits, '', 'locked: no digits')
  s = run([{ type: 'unlock' }, ...digits('1')], s)
  assert.equal(s.digits, '1')
  s = run([...digits('234'), { type: 'submit' }, { type: 'failed', message: 'Could not reach the server' }], s)
  assert.deepEqual([s.digits, s.busy, s.error], ['1234', false, 'Could not reach the server'])
})

test('dots: at least four, one per digit after that', () => {
  assert.equal(dotCount(''), 4)
  assert.equal(dotCount('123456'), 6)
  assert.equal(dotCount('1234567890'), 8)
})

test('lockout countdown: retryAfter to an end time, whole seconds left, m:ss', () => {
  assert.equal(lockUntil(60, 1000), 61000)
  assert.equal(lockUntil(0, 1000), 61000, 'missing retryAfter: 60 s')
  assert.equal(lockUntil(2.2, 0), 3000)
  assert.equal(lockoutLeft(61000, 1000), 60)
  assert.equal(lockoutLeft(61000, 60500), 1)
  assert.equal(lockoutLeft(61000, 61000), 0)
  assert.equal(lockoutLeft(0, 5), 0)
  assert.equal(formatWait(60), '1:00')
  assert.equal(formatWait(42), '0:42')
  assert.equal(formatWait(5), '0:05')
  assert.equal(formatWait(-3), '0:00')
})

test('state -> render: app when not required, signed in or a device; gate otherwise; open on failure', () => {
  assert.equal(gateView(null, false), 'loading')
  assert.equal(gateView(null, true), 'open')
  assert.equal(gateView({ required: false, signedIn: false, device: false }, false), 'open')
  assert.equal(gateView({ required: true, signedIn: true, name: 'kai', device: false }, false), 'open')
  assert.equal(gateView({ required: true, signedIn: false, device: true }, false), 'open')
  assert.equal(gateView({ required: true, signedIn: false, device: false }, false), 'gate')
  assert.deepEqual(parseState({ required: true, signedIn: false, device: false }), { required: true, signedIn: false, name: null, device: false })
  assert.deepEqual(parseState({ required: true, signedIn: true, name: 'kai' }), { required: true, signedIn: true, name: 'kai', device: false })
  assert.equal(parseState({ signedIn: true }), null)
  assert.equal(parseState('x'), null)
})

test('keys: digits from every source, delete, enter, back / escape, arrows', () => {
  assert.deepEqual(pinKey({ key: '7' }), { kind: 'digit', digit: '7' })
  assert.deepEqual(pinKey({ keyCode: 52 }), { kind: 'digit', digit: '4' }, 'TV remote digits by keyCode')
  assert.deepEqual(pinKey({ key: 'Unidentified', keyCode: 99 }), { kind: 'digit', digit: '3' }, 'numpad')
  assert.deepEqual(pinKey({ key: 'Backspace' }), { kind: 'back' })
  assert.deepEqual(pinKey({ key: 'Enter' }), { kind: 'submit' })
  assert.deepEqual(pinKey({ keyCode: 10009 }), { kind: 'cancel' }, 'Tizen Back')
  assert.deepEqual(pinKey({ key: 'Escape' }), { kind: 'cancel' })
  assert.deepEqual(pinKey({ key: 'ArrowLeft' }), { kind: 'move', dir: 'left' })
  assert.deepEqual(pinKey({ keyCode: 40 }), { kind: 'move', dir: 'down' })
  assert.equal(pinKey({ key: 'a' }), null)
})

test('d-pad moves on the keypad grid go to the nearest key that way', () => {
  // 3 x 4 keypad, 100 x 80 keys
  const boxes = PAD_KEYS.map((_, i) => ({ left: (i % 3) * 100, top: Math.floor(i / 3) * 80, width: 90, height: 70 }))
  const at = (k) => PAD_KEYS.indexOf(k)
  const move = (k, dir) => { const i = nearestBox(boxes[at(k)], boxes, dir); return i < 0 ? null : PAD_KEYS[i] }
  assert.equal(move('5', 'up'), '2')
  assert.equal(move('5', 'down'), '8')
  assert.equal(move('5', 'left'), '4')
  assert.equal(move('5', 'right'), '6')
  assert.equal(move('8', 'down'), '0')
  assert.equal(move('0', 'left'), 'back')
  assert.equal(move('0', 'right'), 'ok')
  assert.equal(move('1', 'up'), null)
  assert.equal(move('3', 'right'), null)
  // a wide button under the pad ("Switch user") is reached from any bottom key
  const extra = [...boxes, { left: 80, top: 340, width: 140, height: 40 }]
  assert.equal(nearestBox(boxes[at('back')], extra, 'down'), 12)
})

test('user form and initials', () => {
  assert.equal(checkUserForm({ name: 'Kai', pin: '1234', pin2: '1234' }, 'add'), null)
  assert.match(checkUserForm({ name: ' ', pin: '1234', pin2: '1234' }, 'add'), /name/)
  assert.match(checkUserForm({ name: 'a|b', pin: '1234', pin2: '1234' }, 'add'), /\|/)
  assert.match(checkUserForm({ name: '', pin: '123', pin2: '123' }, 'pin'), /4 to 8/)
  assert.match(checkUserForm({ name: '', pin: '1234', pin2: '1235' }, 'pin'), /match/)
  assert.equal(initials('Kai'), 'K')
  assert.equal(initials('ana  maria lopez'), 'AL')
  assert.equal(initials(' '), '?')
})

// ---- auth.ts ------------------------------------------------------------------------------------

function fakeFetch(routes) {
  const calls = []
  const f = async (url, init) => {
    calls.push({ url, init })
    const r = routes[(init.method || 'GET') + ' ' + url.replace(/^https?:\/\/[^/]+/, '')]
    if (!r) return new Response('{"error":"nope"}', { status: 404 })
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status || 200, headers: r.headers || {} })
  }
  return { f, calls }
}

test('auth client: state, users, login; cookie credentials without a device key', async () => {
  const { f, calls } = fakeFetch({
    'GET /api/auth/state': { body: { required: true, signedIn: false, device: false } },
    'GET /api/auth/users': { body: [{ name: 'kai' }, { bad: 1 }] },
    'POST /api/auth/login': { status: 204 },
  })
  const c = createAuthClient('http://srv:7338/', null, f)
  assert.deepEqual(await c.state(), { required: true, signedIn: false, name: null, device: false })
  assert.deepEqual(await c.users(), [{ name: 'kai', jellyfinUser: null }])
  await c.login('kai', '1234')
  assert.equal(calls[0].url, 'http://srv:7338/api/auth/state')
  assert.equal(calls[0].init.credentials, 'include')
  assert.equal(calls[2].init.body, '{"name":"kai","pin":"1234"}')
  assert.equal(calls[2].init.headers['Content-Type'], 'application/json')
  assert.equal(calls[2].init.headers['X-Transit-Device'], undefined)
})

test('auth client: 401 wrong PIN, 423 locked with retryAfter, admin 401 signals the gate, device header', async () => {
  const { f, calls } = fakeFetch({
    'POST /api/auth/login': { status: 401, body: { error: 'Wrong PIN' } },
    'GET /api/auth/admin/users': { status: 401, body: { error: 'Sign in to Route' } },
    'PUT /api/auth/admin/users/ana%20m': { body: { name: 'ana m', jellyfinUser: 'am' } },
    'DELETE /api/auth/admin/users/kai': { status: 403, body: { error: 'Devices cannot manage users' } },
  })
  let signals = 0
  const off = onUnauthorized(() => signals++)
  const c = createAuthClient('', 'k3y', f)
  await assert.rejects(c.login('kai', '0000'), (e) => e instanceof AuthError && e.status === 401 && e.message === 'Wrong PIN')
  assert.equal(signals, 0, 'a wrong PIN is not a sign-out')
  await assert.rejects(c.adminUsers(), (e) => e.status === 401)
  assert.equal(signals, 1)
  assert.deepEqual(await c.updateUser('ana m', { pin: '1234' }), { name: 'ana m', jellyfinUser: 'am' })
  await assert.rejects(c.deleteUser('kai'), (e) => e.status === 403)
  assert.equal(calls[0].url, '/api/auth/login')
  assert.equal(calls[0].init.headers['X-Transit-Device'], 'k3y')
  assert.equal(calls[0].init.credentials, 'omit', 'a device sends no cookie (CORS * from file://)')
  off()
  notifyUnauthorized()
  assert.equal(signals, 1, 'unsubscribed')

  const locked = fakeFetch({ 'POST /api/auth/login': { status: 423, body: { error: 'Too many wrong PINs', retryAfter: 42 } } })
  await assert.rejects(createAuthClient('', null, locked.f).login('kai', '1'), (e) => e.status === 423 && e.retryAfter === 42)
  const bare = fakeFetch({ 'POST /api/auth/login': { status: 423, headers: { 'Retry-After': '17' } } })
  await assert.rejects(createAuthClient('', null, bare.f).login('kai', '1'), (e) => e.status === 423 && e.retryAfter === 17)
  const down = createAuthClient('', null, async () => { throw new TypeError('Failed to fetch') })
  await assert.rejects(down.state(), (e) => e.status === 0 && /reach/.test(e.message))
})

test('sign-in limit: a 429 shows the server\'s message and keeps the digits for another OK', async () => {
  const busy = fakeFetch({ 'POST /api/auth/login': { status: 429, body: { error: 'Too many sign-ins right now. Try again in a moment.', retryAfter: 1 } } })
  const e = await createAuthClient('', null, busy.f).login('kai', '1234').then(() => null, (x) => x)
  assert.deepEqual([e.status, e.retryAfter], [429, 1])
  const s = run([...digits('1234'), { type: 'submit' }, { type: 'failed', message: authErrorText(e) }])
  assert.deepEqual([s.error, s.digits, s.lockedUntil], ['Too many sign-ins right now. Try again in a moment.', '1234', 0])
  assert.equal(canSubmit(s), true)
})

test('media token: fetched with the device header, refreshed at 75% of its life, appended as ?tt=', async () => {
  const { f, calls } = fakeFetch({ 'GET /api/auth/token': { body: { token: 'abc.def', expires: 43200 } } })
  const t = await fetchMediaToken('http://srv/', 'k', f)
  assert.deepEqual(t, { token: 'abc.def', expires: 43200000 })
  assert.equal(calls[0].url, 'http://srv/api/auth/token')
  assert.equal(calls[0].init.headers['X-Transit-Device'], 'k')
  assert.equal(calls[0].init.credentials, 'omit')
  let signals = 0
  const off = onUnauthorized(() => signals++)
  const denied = fakeFetch({ 'GET /api/auth/token': { status: 401, body: { error: 'Sign in' } } })
  await assert.rejects(fetchMediaToken('', null, denied.f), (e) => e.status === 401)
  assert.equal(signals, 0, 'no token is not a sign-out')
  off()
  assert.equal(mediaTokenRefreshAt(0, 12 * 3600e3), 9 * 3600e3)
  assert.equal(mediaTokenRefreshAt(1000, 11000), 31000, 'at least 30 s on')
  assert.equal(mediaTokenRefreshAt(0, 100000), 75000)
  assert.equal(mediaTokenRefreshAt(5000, 1000), 5000 + 3600e3, 'clock ahead of the server: hourly, no tight loop')
  assert.equal(withMediaToken('/api/img/1', null), '/api/img/1')
  assert.equal(withMediaToken('/api/img/1', 'a.b'), '/api/img/1?tt=a.b')
  assert.equal(withMediaToken('/api/x?w=2#t=5', 'a+b'), '/api/x?w=2&tt=a%2Bb#t=5')
  // keepMediaToken hands over the token and stops cleanly
  const got = []
  const stop = keepMediaToken('', 'k', (x) => got.push(x), f)
  await new Promise((r) => setTimeout(r, 20))
  stop()
  assert.deepEqual(got, [{ token: 'abc.def', expires: 43200000 }])
})

test('helpers: headers, credentials, deviceKey() from the shell', () => {
  assert.deepEqual(authHeaders(null), {})
  assert.deepEqual(authHeaders('k'), { 'X-Transit-Device': 'k' })
  assert.equal(authCredentials(null), 'include')
  assert.equal(authCredentials('k'), 'omit')
  assert.equal(deviceKey({ __TRANSIT_DEVICE__: 'k' }), 'k')
  assert.equal(deviceKey({ __TRANSIT_DEVICE__: '' }), null)
  assert.equal(deviceKey({}), null)
  assert.equal(deviceKey(null), null)
})

test('auth.css is Chromium 63 clean and the gate never uses flex gap or aspect-ratio', () => {
  const css = readFileSync(join(ROOT, 'src/auth/auth.css'), 'utf8')
  assert.deepEqual(lintCss(css), [])
  assert.ok(!/aspect-ratio|(^|[^-])gap\s*:/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')))
  for (const f of ['src/auth/PinGate.tsx', 'src/auth/gate.tsx', 'src/auth/panels.tsx', 'src/auth/auth.ts']) {
    assert.ok(!/ResizeObserver/.test(readFileSync(join(ROOT, f), 'utf8')), f)
  }
})

test('the keypad is a 3-column grid that shrinks instead of wrapping (0.5.2)', () => {
  const css = readFileSync(join(ROOT, 'src/auth/auth.css'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')
  const pad = css.slice(css.indexOf('.pin-pad {'), css.indexOf('}', css.indexOf('.pin-pad {')))
  assert.match(pad, /display: grid;/)
  assert.match(pad, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/)
  assert.match(pad, /max-width: 100%;/)
  assert.ok(!/flex-wrap/.test(pad))
  const key = css.slice(css.indexOf('.btn.pin-key {'), css.indexOf('}', css.indexOf('.btn.pin-key {')))
  assert.ok(!/width:\s*[\d.]+rem/.test(key), 'no fixed key width')
  assert.match(key, /margin: 0;/)
  assert.ok(!/\.btn\.pin-key\s*\{[^}]*(width|margin)\s*:\s*[\d.]+rem/.test(css), 'no media query brings fixed key widths or margins back')
  // 12 keys: 3 x 4 (1-9, delete 0 OK).
  assert.equal(PAD_KEYS.length, 12)
})
