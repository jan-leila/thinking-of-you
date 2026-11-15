const test = require('node:test');
const assert = require('node:assert/strict');
const settings = require('../src/common/settings');

test('settings: defaults vibrate', () => {
  assert.deepEqual(settings.defaults(), { version: 1, vibrate: true });
});

test('settings: normalize keeps valid values and drops the rest', () => {
  assert.deepEqual(settings.normalize({ vibrate: false, extra: 1, version: 99 }), { version: 1, vibrate: false });
  assert.deepEqual(settings.normalize({ vibrate: 'no' }), settings.defaults());
  for (const bad of [null, undefined, 'x', 3]) assert.deepEqual(settings.normalize(bad), settings.defaults());
});
