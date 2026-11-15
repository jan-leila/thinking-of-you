// Phone <-> watch AppMessage protocol. ES5.
//   phone -> watch  {MESSAGE: text, VIBRATE: 0|1}   show text under the heart ('' = heart only)
//   watch -> phone  {DISMISSED: 1}                  SELECT cleared the message
//
//   cleanText(body) -> text            whitespace collapsed, cut to MAX_BYTES of UTF-8 with an ellipsis
//   encodeMessage(body, settings) -> dict
//   decodeWatchMessage(payload) -> {type: 'dismissed'} | null
//   createSender(send, later, opts) -> {send(dict, done)}   one message at a time, NACKs retried

// The watch's inbox and text buffer are sized for this (src/c/main.c MESSAGE_MAX).
var MAX_BYTES = 160;
var ELLIPSIS = '…';

function utf8Length(s) {
  var n = 0;
  for (var i = 0; i < s.length; i++) {
    var code = s.charCodeAt(i);
    if (code < 0x80) n += 1;
    else if (code < 0x800) n += 2;
    else if (code >= 0xD800 && code <= 0xDBFF && i + 1 < s.length) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

function cleanText(body) {
  var text = String(body === undefined || body === null ? '' : body).replace(/\s+/g, ' ').replace(/^ | $/g, '');
  if (utf8Length(text) <= MAX_BYTES) return text;
  var budget = MAX_BYTES - utf8Length(ELLIPSIS);
  var out = '';
  var used = 0;
  for (var i = 0; i < text.length; i++) {
    var ch = text.charAt(i);
    var code = text.charCodeAt(i);
    // keep surrogate pairs whole
    if (code >= 0xD800 && code <= 0xDBFF && i + 1 < text.length) ch += text.charAt(++i);
    var n = utf8Length(ch);
    if (used + n > budget) break;
    out += ch;
    used += n;
  }
  return out.replace(/ $/, '') + ELLIPSIS;
}

function encodeMessage(body, settings) {
  return { MESSAGE: cleanText(body), VIBRATE: settings && settings.vibrate === false ? 0 : 1 };
}

function decodeWatchMessage(payload) {
  if (payload && payload.DISMISSED) return { type: 'dismissed' };
  return null;
}

// send(dict, onOk, onErr) is Pebble.sendAppMessage; later(fn, ms) is setTimeout. A push starts the watch app, so
// the first message can reach it before its inbox is open: a NACK is retried.
function createSender(send, later, opts) {
  var retries = opts && opts.retries !== undefined ? opts.retries : 4;
  var retryMs = opts && opts.retryMs !== undefined ? opts.retryMs : 700;
  var queue = [];
  var busy = false;

  function next() {
    if (busy || queue.length === 0) return;
    busy = true;
    var job = queue.shift();
    attempt(job, 0);
  }

  function finish(job, err) {
    busy = false;
    if (job.done) job.done(err);
    next();
  }

  function attempt(job, n) {
    send(job.dict, function () { finish(job, null); }, function () {
      if (n >= retries) return finish(job, new Error('watch did not accept the message'));
      later(function () { attempt(job, n + 1); }, retryMs);
    });
  }

  return {
    send: function (dict, done) {
      queue.push({ dict: dict, done: done });
      next();
    }
  };
}

module.exports = {
  MAX_BYTES: MAX_BYTES,
  cleanText: cleanText,
  encodeMessage: encodeMessage,
  decodeWatchMessage: decodeWatchMessage,
  createSender: createSender
};
