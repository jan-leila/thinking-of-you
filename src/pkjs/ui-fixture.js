// Alternative PebbleKit JS entry for testing the watch UI alone:
//   PKJS_ENTRY=src/pkjs/ui-fixture.js pebble build
// Used by tools/screenshots.sh. ES5.
//
// Deterministic: nothing on the watch depends on the clock, so the scenes are only the messages sent here.
// On 'ready' it logs 'UI-FIXTURE ready' and shows nothing (the bare heart). Every SELECT on the watch
// ({DISMISSED: 1}) logs 'UI-FIXTURE step N' and sends the next entry of STEPS, without vibration.
// tools/screenshots.sh walks these steps in order: keep the two in sync.

var protocol = require('../common/protocol');

var STEPS = [
  'Thinking of you',
  'Good luck today! Call me when you are out of the interview, I want to hear everything',
  'A much longer message than the watch has room for: ' +
    'the quick brown fox jumps over the lazy dog, again and again and again, until the text is cut off by the phone',
  'Liebe Grüße aus Köln ❤',
  ''
];

var step = 0;

var sender = protocol.createSender(function (dict, onOk, onErr) {
  Pebble.sendAppMessage(dict, onOk, onErr);
}, function (fn, ms) {
  setTimeout(fn, ms);
});

Pebble.addEventListener('ready', function () {
  console.log('UI-FIXTURE ready');
});

Pebble.addEventListener('appmessage', function (e) {
  var msg = protocol.decodeWatchMessage(e.payload);
  if (!msg || msg.type !== 'dismissed') return;
  var body = STEPS[step % STEPS.length];
  step++;
  sender.send(protocol.encodeMessage(body, { vibrate: false }), function () {
    console.log('UI-FIXTURE step ' + step);
  });
});
