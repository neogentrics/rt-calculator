'use strict';
// The promise that matters most: nothing you type is sent anywhere. These are cheap checks that fail the day someone
// adds a way out by accident. (The real guard is main.js refusing every web request; this keeps the code honest.)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const own = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
  .filter((e) => e.isFile() && /\.(js|cjs|mjs|html|css)$/.test(e.name))
  .map((e) => ({ file: `${dir}/${e.name}`, text: fs.readFileSync(path.join(ROOT, dir, e.name), 'utf8') }));
const code = [...own('src/main'), ...own('src/renderer')];   // not src/renderer/shared or core: those are the shared copies, unchanged
// The one file of the app's own that may name the network is updates.js, which holds the shared updater's settings: where
// its releases are, and which hosts a request may reach. The shared updater itself (src/main/core/updater/) is not scanned
// here: it is the unchanged copy core.lock describes. Everything else is as banned as ever.
const CHECK = 'src/main/updates.js';
const WAYS_OUT = ['fetch(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon', 'require(\'node:http', 'require(\'node:https', 'require(\'node:net', 'net.request', 'autoUpdater'];
const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('the app’s own code has no way to the network, except through the shared updater', () => {
  for (const { file, text } of code) {
    const stripped = strip(text);
    const allowed = file === CHECK ? ['autoUpdater'] : [];       // updates.js sets the shared updater's electron-updater switches; it makes no request itself
    for (const word of WAYS_OUT.filter((w) => !allowed.includes(w))) assert.ok(!stripped.includes(word), `${file} uses ${word}`);
    assert.ok(!/(?:src|href)=["']https?:/i.test(stripped), `${file} loads something from the web`);
  }
});

test('the updater may reach GitHub’s hosts and no others, sends no cookie or login, and is told to nothing else', () => {
  const text = strip(code.find((c) => c.file === CHECK).text);
  const hosts = [...new Set([...text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]))].sort();
  assert.deepEqual(hosts, ['github.com'], 'github.com for the release page the person opens; the other hosts are in the HOSTS list');
  const listed = [...text.matchAll(/'([a-z-]+(?:\.[a-z-]+)*\.(?:com))'/g)].map((m) => m[1]).sort();
  assert.deepEqual(listed, ['api.github.com', 'github-releases.githubusercontent.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);
  for (const word of ['cookie', 'Authorization', 'token', 'os.', 'app.getVersion', 'writeFile', 'spawn', 'exec(']) assert.ok(!text.includes(word), `updates.js mentions ${word}`);
  // Only the page opens a download page, and only the person asks it to; nothing else in the app calls openExternal.
  const uses = code.filter((c) => strip(c.text).includes('openExternal')).map((c) => c.file);
  assert.deepEqual(uses, ['src/main/main.js']);
  assert.ok(!/channel|allowPrerelease/.test(code.map((c) => strip(c.text)).join('\n')), 'no autoUpdater channel (recon-core docs/update-notice.md)');
});

test('the window page refuses everything but its own files, in its policy and in the app', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src/renderer/index.html'), 'utf8');
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  assert.ok(!/connect-src/.test(html), 'the page may not connect anywhere');
  const main = fs.readFileSync(path.join(ROOT, 'src/main/main.js'), 'utf8');
  assert.match(main, /onBeforeRequest/);
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /nodeIntegration: false/);
  assert.match(main, /sandbox: true/);
});
