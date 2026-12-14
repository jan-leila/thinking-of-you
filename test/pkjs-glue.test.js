// Integration: loads the real src/pkjs/index.js against a fake Pebble runtime (Pebble events, sendAppMessage,
// localStorage, the push API) and walks through ready -> push -> settings.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const tick = (ms = 20) => new Promise(r => setTimeout(r, ms));

function installFakes() {
  const handlers = {};
  const messages = [];
  const opened = [];
  const store = new Map();
  globalThis.Pebble = {
    addEventListener: (name, fn) => { (handlers[name] = handlers[name] || []).push(fn); },
    sendAppMessage: (dict, ok) => { messages.push(dict); setTimeout(() => ok && ok({}), 0); },
    openURL: url => opened.push(url),
    getPushEndpoint: ok => setTimeout(() => ok({ url: 'https://push.example/abc', p256dh: 'pub', auth: 'sec' }), 0),
  };
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
    clear: () => store.clear(),
  };
  const fire = (name, e) => (handlers[name] || []).forEach(fn => fn(e || {}));
  return { handlers, messages, opened, store, fire };
}

const paramsOf = url => {
  assert.ok(url.startsWith('data:text/html'), url.slice(0, 40));
  const html = decodeURIComponent(url.slice(url.indexOf(',') + 1));
  const m = html.match(/window\.__params = (\{.*?\});<\/script>/s);
  assert.ok(m, 'params injected');
  return JSON.parse(m[1]);
};

test('pkjs glue: ready -> endpoint, push -> watch, settings page open/close', async () => {
  const fakes = installFakes();
  require('../tools/build-config.js');   // src/pkjs/config-page.js is generated
  require(path.join(__dirname, '..', 'src/pkjs/index.js'));
  for (const name of ['ready', 'push', 'appmessage', 'showConfiguration', 'webviewclosed']) {
    assert.ok(fakes.handlers[name], 'registers ' + name);
  }

  fakes.fire('ready');
  await tick();
  assert.equal(JSON.parse(fakes.store.get('toy.endpoint')).url, 'https://push.example/abc');

  fakes.fire('push', { payload: 'thinking of you', encrypted: false });
  await tick();
  assert.deepEqual(fakes.messages, [{ MESSAGE: 'thinking of you', VIBRATE: 1 }]);

  fakes.fire('showConfiguration');
  assert.equal(fakes.opened.length, 1);
  const params = paramsOf(fakes.opened[0]);
  assert.deepEqual(params, {
    settings: { version: 1, vibrate: true },
    endpoint: { url: 'https://push.example/abc', p256dh: 'pub', auth: 'sec' },
    pushError: null,
    return_to: 'pebblejs://close#',
  });

  const result = { settings: { version: 1, vibrate: false }, preview: 'preview <3' };
  fakes.fire('webviewclosed', { response: encodeURIComponent(JSON.stringify(result)) });
  await tick();
  assert.deepEqual(JSON.parse(fakes.store.get('toy.settings')), { version: 1, vibrate: false });
  assert.deepEqual(fakes.messages[1], { MESSAGE: 'preview <3', VIBRATE: 0 });

  fakes.fire('push', {});   // no body: the default message
  await tick();
  assert.deepEqual(fakes.messages[2], { MESSAGE: 'Thinking of you', VIBRATE: 0 });

  // cancelled or garbled settings pages and watch messages: no crash, nothing sent
  fakes.fire('webviewclosed', { response: '' });
  fakes.fire('webviewclosed', { response: 'CANCELLED' });
  fakes.fire('webviewclosed', { response: '%7Bnot json' });
  fakes.fire('appmessage', { payload: { DISMISSED: 1 } });
  await tick();
  assert.equal(fakes.messages.length, 3);
  assert.equal(paramsOf((fakes.fire('showConfiguration'), fakes.opened[1])).settings.vibrate, false);
});
