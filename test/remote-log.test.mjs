// Tests for src/shell/remote-log.ts (pure helpers + the configured header / flag key).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  configureRemoteLog, debugFlag, describe, enqueue, flushRemoteLog, makeEntry, MAX_MSG, MAX_TAG, redact, rlog,
} from '../src/shell/remote-log.ts'

test('redact hides query tokens and API keys', () => {
  assert.equal(redact('GET http://tv:8096/Videos/x/Subtitles/2/0/Stream.js?ApiKey=abc123def&x=1'),
    'GET http://tv:8096/Videos/x/Subtitles/2/0/Stream.js?ApiKey=***&x=1')
  assert.equal(redact('/api/yt/stream/abc?token=secret'), '/api/yt/stream/abc?token=***')
  assert.equal(redact('api_key=zzz'), 'api_key=***')
  // PIN gate (0.5.0): the media token and the device key
  assert.equal(redact('GET /api/media/1?w=2&tt=a2FpfDE.7t-Hac failed'), 'GET /api/media/1?w=2&tt=*** failed')
  assert.equal(redact('/api/x?tt=abc#t=3'), '/api/x?tt=***#t=3')
  assert.equal(redact('X-Transit-Device: hunter2'), 'X-Transit-Device: ***')
  assert.equal(redact('butt=1'), 'butt=1')
})
test('redact hides any X-<Name>-Token header and MediaBrowser tokens', () => {
  assert.equal(redact('{"X-Terminal-Token":"sekrit"}'), '{"X-Terminal-Token":"***"}')
  assert.equal(redact('{"X-Line-Token":"sekrit"}'), '{"X-Line-Token":"***"}')
  assert.equal(redact('X-Emby-Token: abc'), 'X-Emby-Token: ***')
  assert.equal(redact('MediaBrowser Client="Terminal", Token="sekrit"'), 'MediaBrowser Client="Terminal", Token="***"')
})
test('redact shortens long hex strings and leaves ordinary text alone', () => {
  assert.equal(redact('key 0123456789abcdef0123456789abcdef end'), 'key 0123… end')
  assert.equal(redact('HTTP 200 after 812 ms, 445 cues'), 'HTTP 200 after 812 ms, 445 cues')
})
test('makeEntry cleans the tag, strips control characters and caps sizes', () => {
  const e = makeEntry('error', 'Sub Titles!', 'a\nb\u0007c' + 'x'.repeat(2000), 5)
  assert.equal(e.tag, 'subtitles')
  assert.ok(e.msg.startsWith('a b c'))
  assert.equal(e.msg.length, MAX_MSG)
  assert.equal(makeEntry('info', '', 'x', 1).tag, 'app')
  assert.equal(makeEntry('info', 'y'.repeat(99), 'x', 1).tag.length, MAX_TAG)
})
test('enqueue drops the oldest past the cap', () => {
  const q = []
  for (let i = 0; i < 5; i++) enqueue(q, makeEntry('info', 't', String(i), i), 3)
  assert.deepEqual(q.map((e) => e.msg), ['2', '3', '4'])
})
test('describe', () => {
  assert.equal(describe('s'), 's')
  assert.equal(describe({ a: 1 }), '{"a":1}')
  assert.match(describe(new Error('boom')), /^Error: boom/)
})

test('configured app: debugLog key uses the storage prefix; POST carries the token header', async () => {
  const store = {}
  const calls = []
  const prev = { window: globalThis.window, fetch: globalThis.fetch }
  globalThis.window = {
    __transitApp: { id: 'terminal', name: 'Terminal', storagePrefix: 'terminal.', tokenHeader: 'X-Terminal-Token' },
    location: { search: '?debugLog=1' },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v } },
    setTimeout: () => 0,
    clearTimeout: () => undefined,
  }
  globalThis.fetch = (url, init) => { calls.push({ url, init }); return Promise.resolve({ ok: true, status: 204 }) }
  try {
    assert.equal(debugFlag(), true)
    assert.equal(store['terminal.debugLog'], '1')
    configureRemoteLog('http://srv:7335/', 'tok', 'dev', false)
    rlog('t', 'hello')
    flushRemoteLog()
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'http://srv:7335/api/log')
    assert.equal(calls[0].init.headers['X-Terminal-Token'], 'tok')
    const body = JSON.parse(calls[0].init.body)
    assert.equal(body.device, 'dev')
    assert.ok(body.entries.some((e) => e.msg === 'hello'))
    await new Promise((r) => setTimeout(r, 10))
    // without a token (and a header configured) it stays off
    configureRemoteLog('http://srv', '', 'dev', true)
    rlog('t', 'dropped')
    flushRemoteLog()
    assert.equal(calls.length, 1)
  } finally {
    globalThis.window = prev.window
    globalThis.fetch = prev.fetch
  }
})
