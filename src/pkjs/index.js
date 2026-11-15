// PebbleKit JS entry: wires the session to Pebble, localStorage and the phone app's push API
// (Pebble.getPushEndpoint and the 'push' event, provided by Gravel through UnifiedPush). Thin glue. ES5.

var protocol = require('../common/protocol');
var sessionModule = require('../common/session');

// The settings page is bundled with the app (see tools/build-config.js) and handed to the phone
// app as a data: URI, so no external server is needed.
var CONFIG_PAGE = require('./config-page');

var RETURN_TO = 'pebblejs://close#';

function log(msg) {
  console.log('[thinking-of-you] ' + msg);
}

var sender = protocol.createSender(function (dict, onOk, onErr) {
  Pebble.sendAppMessage(dict, onOk, onErr);
}, function (fn, ms) {
  setTimeout(fn, ms);
});

var session = sessionModule.createSession({
  storage: localStorage,
  sendToWatch: sender.send,
  getPushEndpoint: typeof Pebble.getPushEndpoint === 'function'
    ? function (onOk, onFail) { Pebble.getPushEndpoint(onOk, onFail); }
    : null,
  log: log
});

Pebble.addEventListener('ready', function () {
  log('ready');
  session.start();
});

Pebble.addEventListener('push', function (e) {
  log('push received');
  session.handlePush(e);
});

Pebble.addEventListener('appmessage', function (e) {
  log('watch message: ' + JSON.stringify(e.payload));
  session.handleWatchMessage(e.payload);
});

Pebble.addEventListener('showConfiguration', function () {
  var p = session.configPageParams();
  var params = { settings: p.settings, endpoint: p.endpoint, pushError: p.pushError, return_to: RETURN_TO };
  var injected = '<script>window.__params = ' +
      JSON.stringify(params).replace(/</g, '\\u003c') + ';</script>';
  // Function replacement so '$' sequences in the JSON are not treated as patterns.
  var html = CONFIG_PAGE.replace('<!--PARAMS-->', function () { return injected; });
  Pebble.openURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
});

Pebble.addEventListener('webviewclosed', function (e) {
  if (!e || !e.response || e.response === 'CANCELLED') {
    log('settings closed without saving');
    return;
  }
  var result;
  try {
    result = JSON.parse(decodeURIComponent(e.response));
  } catch (err) {
    log('bad settings response: ' + e.response);
    return;
  }
  session.applySettings(result);
  log('settings saved');
});
