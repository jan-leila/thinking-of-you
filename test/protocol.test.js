const test = require('node:test');
const assert = require('node:assert/strict');
const protocol = require('../src/common/protocol');

const bytes = s => Buffer.byteLength(s, 'utf8');

test('protocol: cleanText collapses whitespace and tolerates missing bodies', () => {
  assert.equal(protocol.cleanText('  hello\n\n  there\t! '), 'hello there !');
  assert.equal(protocol.cleanText(''), '');
  assert.equal(protocol.cleanText(undefined), '');
  assert.equal(protocol.cleanText(null), '');
  assert.equal(protocol.cleanText(42), '42');
});

test('protocol: cleanText cuts to MAX_BYTES of UTF-8 with an ellipsis', () => {
  const exact = 'a'.repeat(protocol.MAX_BYTES);
  assert.equal(protocol.cleanText(exact), exact);
  const cut = protocol.cleanText(exact + 'b');
  assert.equal(bytes(cut), protocol.MAX_BYTES);
  assert.ok(cut.endsWith('…'));

  const umlauts = protocol.cleanText('ü'.repeat(200));
  assert.ok(bytes(umlauts) <= protocol.MAX_BYTES);
  assert.match(umlauts, /^ü+…$/);
});

test('protocol: cleanText never splits a surrogate pair', () => {
  const hearts = protocol.cleanText('\u{1F496}'.repeat(100));
  assert.ok(bytes(hearts) <= protocol.MAX_BYTES);
  assert.match(hearts, /^(\u{1F496})+…$/u);
  // odd offsets too
  const shifted = protocol.cleanText('a' + '\u{1F496}'.repeat(100));
  assert.match(shifted, /^a(\u{1F496})+…$/u);
});

test('protocol: encodeMessage carries the vibrate setting', () => {
  assert.deepEqual(protocol.encodeMessage(' hi ', { vibrate: true }), { MESSAGE: 'hi', VIBRATE: 1 });
  assert.deepEqual(protocol.encodeMessage('hi', { vibrate: false }), { MESSAGE: 'hi', VIBRATE: 0 });
  assert.deepEqual(protocol.encodeMessage('', undefined), { MESSAGE: '', VIBRATE: 1 });
});

test('protocol: decodeWatchMessage', () => {
  assert.deepEqual(protocol.decodeWatchMessage({ DISMISSED: 1 }), { type: 'dismissed' });
  assert.equal(protocol.decodeWatchMessage({}), null);
  assert.equal(protocol.decodeWatchMessage(null), null);
});

function fakeWatch(nacks) {
  const calls = [];
  const timers = [];
  const send = (dict, ok, err) => { calls.push(dict); (calls.length <= nacks ? err : ok)({}); };
  const later = (fn, ms) => timers.push({ fn, ms });
  const runTimers = () => { while (timers.length) timers.shift().fn(); };
  return { calls, timers, send, later, runTimers };
}

test('protocol: sender retries a NACK, then reports success', () => {
  const w = fakeWatch(2);
  const results = [];
  protocol.createSender(w.send, w.later, { retries: 4, retryMs: 700 }).send({ MESSAGE: 'a' }, e => results.push(e));
  assert.equal(w.calls.length, 1);
  assert.equal(w.timers[0].ms, 700);
  w.runTimers();
  assert.equal(w.calls.length, 3);
  assert.deepEqual(results, [null]);
});

test('protocol: sender gives up after its retries and moves on', () => {
  const w = fakeWatch(3);
  const results = [];
  const sender = protocol.createSender(w.send, w.later, { retries: 2 });
  sender.send({ MESSAGE: 'a' }, e => results.push(e));
  sender.send({ MESSAGE: 'b' }, e => results.push(e));
  w.runTimers();
  assert.equal(results.length, 2);
  assert.ok(results[0] instanceof Error);
  assert.equal(results[1], null);
  assert.deepEqual(w.calls.map(c => c.MESSAGE), ['a', 'a', 'a', 'b']);
});

test('protocol: sender sends one message at a time, in order', () => {
  const pending = [];
  const sender = protocol.createSender((dict, ok) => pending.push({ dict, ok }), () => {});
  sender.send({ MESSAGE: 'a' });
  sender.send({ MESSAGE: 'b' });
  assert.equal(pending.length, 1);
  pending[0].ok({});
  assert.deepEqual(pending.map(p => p.dict.MESSAGE), ['a', 'b']);
});
