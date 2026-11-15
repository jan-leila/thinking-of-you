// Settings model shared by the phone (src/pkjs) and the settings page (bundled by tools/build-config.js). ES5.
//   defaults() -> settings
//   normalize(raw) -> settings   unknown keys dropped, wrong types replaced by the default

var VERSION = 1;

function defaults() {
  return { version: VERSION, vibrate: true };
}

function normalize(raw) {
  var out = defaults();
  if (!raw || typeof raw !== 'object') return out;
  if (typeof raw.vibrate === 'boolean') out.vibrate = raw.vibrate;
  return out;
}

module.exports = { VERSION: VERSION, defaults: defaults, normalize: normalize };
