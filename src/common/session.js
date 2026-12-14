// The phone side of the app, independent of the Pebble runtime (src/pkjs/index.js wires it up). ES5.
//
//   createSession(deps) -> session
//     deps.storage            localStorage-like
//     deps.sendToWatch        function (dict, done)        protocol.createSender(...).send
//     deps.getPushEndpoint    function (onOk, onFail) or null where the phone app has no push support
//     deps.log                function (text)
//   session.start()                    registers for push (the endpoint can change, so on every 'ready')
//   session.handlePush(event)          {payload: text} from the 'push' event -> message on the watch
//   session.handleWatchMessage(payload)
//   session.configPageParams()         -> {settings, endpoint, pushError} for the settings page
//   session.applySettings(result)      {settings, preview?} the settings page saved; preview is shown on the watch

var settingsModule = require('./settings');
var protocol = require('./protocol');

var SETTINGS_KEY = 'toy.settings';
var ENDPOINT_KEY = 'toy.endpoint';
// Shown for a push without text: a POST with no body, or opening the link's /trigger address in a browser (ntfy
// then publishes its own placeholder, 'triggered').
var DEFAULT_MESSAGE = 'Thinking of you';

function createSession(deps) {
  var storage = deps.storage;
  var log = deps.log || function () {};
  var pushError = null;

  function readJson(key) {
    try {
      return JSON.parse(storage.getItem(key));
    } catch (e) {
      return null;
    }
  }

  function getSettings() {
    return settingsModule.normalize(readJson(SETTINGS_KEY));
  }

  function getEndpoint() {
    var e = readJson(ENDPOINT_KEY);
    return e && typeof e.url === 'string' ? e : null;
  }

  function show(body) {
    deps.sendToWatch(protocol.encodeMessage(body, getSettings()), function (err) {
      if (err) log('message not delivered: ' + err.message);
    });
  }

  function start() {
    if (!deps.getPushEndpoint) {
      pushError = 'unsupported';
      storage.removeItem(ENDPOINT_KEY);
      log('this phone app has no push support');
      return;
    }
    deps.getPushEndpoint(function (endpoint) {
      if (!endpoint || typeof endpoint.url !== 'string') {
        pushError = 'registration_failed';
        return;
      }
      pushError = null;
      storage.setItem(ENDPOINT_KEY, JSON.stringify({
        url: endpoint.url, p256dh: endpoint.p256dh || null, auth: endpoint.auth || null
      }));
      log('push endpoint registered');
    }, function (reason) {
      pushError = String(reason || 'registration_failed');
      // A stale URL would be shown as working in the settings page.
      storage.removeItem(ENDPOINT_KEY);
      log('push registration failed: ' + pushError);
    });
  }

  function handlePush(event) {
    var text = event && typeof event.payload === 'string' ? protocol.cleanText(event.payload) : '';
    show(text === '' || text === 'triggered' ? DEFAULT_MESSAGE : text);
  }

  function handleWatchMessage(payload) {
    var msg = protocol.decodeWatchMessage(payload);
    if (msg && msg.type === 'dismissed') log('message dismissed on the watch');
    return msg;
  }

  function configPageParams() {
    return { settings: getSettings(), endpoint: getEndpoint(), pushError: pushError };
  }

  function applySettings(result) {
    if (!result || typeof result !== 'object') return;
    storage.setItem(SETTINGS_KEY, JSON.stringify(settingsModule.normalize(result.settings)));
    if (typeof result.preview === 'string') show(result.preview);
  }

  return {
    start: start,
    handlePush: handlePush,
    handleWatchMessage: handleWatchMessage,
    configPageParams: configPageParams,
    applySettings: applySettings,
    getSettings: getSettings
  };
}

module.exports = { createSession: createSession, SETTINGS_KEY: SETTINGS_KEY, ENDPOINT_KEY: ENDPOINT_KEY, DEFAULT_MESSAGE: DEFAULT_MESSAGE };
