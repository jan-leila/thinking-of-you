const test = require('node:test');
const assert = require('node:assert/strict');
const { createSession, SETTINGS_KEY, ENDPOINT_KEY } = require('../src/common/session');

function fixture(opts = {}) {
  const store = new Map(Object.entries(opts.stored || {}));
  const sent = [];
  const logs = [];
  const storage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
  const session = createSession({
    storage,
    sendToWatch: (dict, done) => { sent.push(dict); done(opts.sendError || null); },
    getPushEndpoint: 'getPushEndpoint' in opts ? opts.getPushEndpoint : (ok => ok({ url: 'https://push.example/abc', p256dh: 'pub', auth: 'sec' })),
    log: m => logs.push(m),
  });
  return { session, store, sent, logs };
}

test('session: start registers and remembers the endpoint for the settings page', () => {
  const f = fixture();
  f.session.start();
  assert.deepEqual(f.session.configPageParams(), {
    settings: { version: 1, vibrate: true },
    endpoint: { url: 'https://push.example/abc', p256dh: 'pub', auth: 'sec' },
    pushError: null,
  });
  assert.equal(JSON.parse(f.store.get(ENDPOINT_KEY)).url, 'https://push.example/abc');
});

test('session: a failed registration drops the stored endpoint and reports the reason', () => {
  const f = fixture({
    stored: { [ENDPOINT_KEY]: JSON.stringify({ url: 'https://push.example/old' }) },
    getPushEndpoint: (ok, fail) => fail('permission_denied'),
  });
  assert.equal(f.session.configPageParams().endpoint.url, 'https://push.example/old', 'shown until the phone says otherwise');
  f.session.start();
  assert.deepEqual(f.session.configPageParams().endpoint, null);
  assert.equal(f.session.configPageParams().pushError, 'permission_denied');
});

test('session: a phone app without push support is reported as unsupported', () => {
  const f = fixture({ getPushEndpoint: null });
  f.session.start();
  assert.equal(f.session.configPageParams().pushError, 'unsupported');
  assert.equal(f.session.configPageParams().endpoint, null);
});

test('session: an endpoint without a url counts as a failed registration', () => {
  const f = fixture({ getPushEndpoint: ok => ok({}) });
  f.session.start();
  assert.equal(f.session.configPageParams().pushError, 'registration_failed');
});

test('session: a push is shown on the watch with the stored vibrate setting', () => {
  const f = fixture({ stored: { [SETTINGS_KEY]: JSON.stringify({ vibrate: false }) } });
  f.session.handlePush({ payload: '  miss  you ', encrypted: false });
  assert.deepEqual(f.sent, [{ MESSAGE: 'miss you', VIBRATE: 0 }]);
});

test('session: a push without a body shows the default message', () => {
  const f = fixture();
  f.session.handlePush({ payload: '' });
  f.session.handlePush({ payload: ' triggered ' });
  f.session.handlePush({});
  f.session.handlePush(undefined);
  assert.deepEqual(f.sent, Array(4).fill({ MESSAGE: 'Thinking of you', VIBRATE: 1 }));
});

test('session: an undelivered message is logged', () => {
  const f = fixture({ sendError: new Error('watch did not accept the message') });
  f.session.handlePush({ payload: 'hi' });
  assert.ok(f.logs.some(l => /not delivered/.test(l)), f.logs.join('\n'));
});

test('session: saved settings are normalized, and a preview is shown with them', () => {
  const f = fixture();
  f.session.applySettings({ settings: { vibrate: false, junk: true }, preview: 'hello' });
  assert.deepEqual(JSON.parse(f.store.get(SETTINGS_KEY)), { version: 1, vibrate: false });
  assert.deepEqual(f.sent, [{ MESSAGE: 'hello', VIBRATE: 0 }]);
  f.session.applySettings({ settings: { vibrate: true } });
  assert.equal(f.sent.length, 1, 'no preview, nothing sent');
  f.session.applySettings(null);
  assert.deepEqual(f.session.getSettings(), { version: 1, vibrate: true });
});

test('session: corrupt stored values fall back to defaults', () => {
  const f = fixture({ stored: { [SETTINGS_KEY]: '{not json', [ENDPOINT_KEY]: '[]' }, getPushEndpoint: null });
  assert.deepEqual(f.session.configPageParams(), { settings: { version: 1, vibrate: true }, endpoint: null, pushError: null });
});

test('session: watch messages are decoded', () => {
  const f = fixture();
  assert.deepEqual(f.session.handleWatchMessage({ DISMISSED: 1 }), { type: 'dismissed' });
  assert.equal(f.session.handleWatchMessage({}), null);
});
