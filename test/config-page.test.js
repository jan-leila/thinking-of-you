// Settings page: builds src/pkjs/config-page.js, loads it in headless Chromium with injected params,
// drives the DOM and checks what Save hands back to the phone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { openPage, findChrome } = require('./helpers/chrome');

const root = path.join(__dirname, '..');
const skip = !findChrome() && 'chromium not found (run inside nix-shell)';

const ENDPOINT = { url: "https://push.example/up?id=a'b", p256dh: 'pub', auth: 'sec' };

function build() {
  const r = spawnSync(process.execPath, [path.join(root, 'tools/build-config.js')], { encoding: 'utf8', cwd: root });
  assert.equal(r.status, 0, 'build-config failed: ' + r.stderr);
  delete require.cache[require.resolve('../src/pkjs/config-page')];
  return require('../src/pkjs/config-page');
}

async function load(params) {
  const html = build();
  assert.ok(html.includes('<!--PARAMS-->'), 'page keeps the <!--PARAMS--> marker');
  assert.ok(!/(src|href)=["']https?:/i.test(html), 'page must not load external resources');
  const injected = '<script>window.__params = ' + JSON.stringify(params).replace(/</g, '\\u003c') + ';</script>';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toy-page-'));
  const file = path.join(dir, 'page.html');
  fs.writeFileSync(file, html.replace('<!--PARAMS-->', injected));
  const page = await openPage('file://' + file);
  const close = page.close;
  page.close = async () => { await close(); fs.rmSync(dir, { recursive: true, force: true }); };
  return page;
}

async function saved(page) {
  await page.eval('save()');
  for (let i = 0; i < 50 && page.navigations.length === 0; i++) await new Promise(r => setTimeout(r, 50));
  assert.equal(page.navigations.length, 1, 'save navigates to return_to');
  const url = page.navigations[0];
  assert.ok(url.startsWith('http://return.test/close?'), url);
  return JSON.parse(decodeURIComponent(url.slice('http://return.test/close?'.length)));
}

const params = extra => Object.assign({ settings: { version: 1, vibrate: true }, endpoint: ENDPOINT, pushError: null,
  return_to: 'http://return.test/close?' }, extra);
const text = id => `document.getElementById(${JSON.stringify(id)}).textContent`;
const hidden = id => `document.getElementById(${JSON.stringify(id)}).hidden`;

test('config page: shows the link and saves the settings unchanged', { skip }, async () => {
  const page = await load(params());
  try {
    assert.equal(await page.eval(`document.getElementById('endpoint-url').value`), ENDPOINT.url);
    assert.equal(await page.eval(hidden('link-row')), false);
    assert.equal(await page.eval(text('push-status')), '');
    assert.equal(await page.eval(text('curl-example')), "curl -d 'Thinking of you' 'https://push.example/up?id=a%27b'");
    assert.equal(await page.eval(`document.getElementById('vibrate').checked`), true);
    assert.deepEqual(await saved(page), { settings: { version: 1, vibrate: true } });
    assert.deepEqual(page.errors, []);
  } finally { await page.close(); }
});

test('config page: saves a changed vibrate setting and a trimmed preview', { skip }, async () => {
  const page = await load(params({ settings: { version: 1, vibrate: false } }));
  try {
    assert.equal(await page.eval(`document.getElementById('vibrate').checked`), false);
    await page.eval(`document.getElementById('vibrate').click()`);
    await page.eval(`document.getElementById('preview').value = '  hello there  '`);
    assert.deepEqual(await saved(page), { settings: { version: 1, vibrate: true }, preview: 'hello there' });
    assert.deepEqual(page.errors, []);
  } finally { await page.close(); }
});

test('config page: the Save button saves', { skip }, async () => {
  const page = await load(params());
  try {
    await page.eval(`document.getElementById('save').click()`);
    for (let i = 0; i < 50 && page.navigations.length === 0; i++) await new Promise(r => setTimeout(r, 50));
    assert.equal(page.navigations.length, 1);
  } finally { await page.close(); }
});

test('config page: explains each reason there is no link', { skip }, async () => {
  const cases = [
    ['unsupported', /needs Gravel/],
    ['permission_denied', /allow "Push messages"/],
    ['no_distributor', /UnifiedPush app such as ntfy/],
    ['timeout', /did not answer/],
    ['registration_failed', /refused/],
    [null, /No link yet/],
    ['something_new', /No link yet/],
  ];
  for (const [pushError, expected] of cases) {
    const page = await load(params({ endpoint: null, pushError }));
    try {
      assert.equal(await page.eval(hidden('link-row')), true, String(pushError));
      assert.equal(await page.eval(hidden('how-to-send')), true, String(pushError));
      assert.match(await page.eval(text('push-status')), expected);
      assert.deepEqual(page.errors, []);
    } finally { await page.close(); }
  }
});

test('config page: opens with defaults when nothing is injected', { skip }, async () => {
  const page = await load({ return_to: 'http://return.test/close?' });
  try {
    assert.equal(await page.eval(`document.getElementById('vibrate').checked`), true);
    assert.match(await page.eval(text('push-status')), /No link yet/);
    assert.deepEqual(await saved(page), { settings: { version: 1, vibrate: true } });
  } finally { await page.close(); }
});

test('config page: the copy button reports what happened', { skip }, async () => {
  const page = await load(params());
  try {
    await page.eval(`document.getElementById('copy-endpoint').click()`);
    for (let i = 0; i < 40 && !(await page.eval(text('push-status'))); i++) await new Promise(r => setTimeout(r, 50));
    assert.match(await page.eval(text('push-status')), /Copied\.|Select the link and copy it\./);
    assert.deepEqual(page.errors, []);
  } finally { await page.close(); }
});
