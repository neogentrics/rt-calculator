'use strict';
// The app's side of the shared updater: which requests may leave, what is held back until the person says yes, and the
// page the "available" card opens. The shared updater itself is tested in recon-core; here it gets a made-up Electron and a
// made-up electron-updater, and nothing reaches the network.
const test = require('node:test');
const assert = require('node:assert');
const { allowRequest, createUpdater, pageFor, RESOLVER_RULES, HOSTS } = require('../src/main/updates');

test('a page gets its own files and nothing else, whatever it names', () => {
  const page = { webContentsId: 1, webContents: { id: 1 } };
  for (const url of ['file:///x/index.html', 'devtools://devtools/bundled/x.js', 'chrome-extension://abc/x.js']) assert.equal(allowRequest({ url, ...page }), true, url);
  for (const url of ['https://api.github.com/repos/neogentrics/rt-calculator/releases', 'https://github.com/', 'https://example.com/', 'http://127.0.0.1/', 'wss://api.github.com/']) {
    assert.equal(allowRequest({ url, ...page }), false, `a page may not reach ${url}`);
    assert.equal(allowRequest({ url, webContentsId: 3 }), false, `a page (by id) may not reach ${url}`);
  }
});

test('the app itself (no page behind the request) reaches GitHub’s hosts over https, and no other', () => {
  for (const host of HOSTS) assert.equal(allowRequest({ url: `https://${host}/x` }), true, host);
  assert.equal(allowRequest({ url: 'https://github.com/neogentrics/rt-calculator/releases/download/v1.1.1/latest.yml' }), true);
  for (const url of ['http://api.github.com/x', 'https://api.github.com:8443/x', 'https://example.com/x', 'https://evilgithub.com/', 'https://api.github.com.evil.example/', 'https://raw.githubusercontent.com/x', 'ftp://github.com/x', 'not a url', '']) {
    assert.equal(allowRequest({ url }), false, url);
  }
});

test('the name lookup lock lets the same hosts resolve and no others', () => {
  assert.match(RESOLVER_RULES, /^MAP \* ~NOTFOUND, /);
  const excluded = RESOLVER_RULES.split(', ').slice(1).map((rule) => rule.replace(/^EXCLUDE /, ''));
  assert.deepEqual(excluded, HOSTS);
  assert.ok(!excluded.some((host) => host.includes('*')), 'no wildcard host');
});

test('the release page is built here from the version, and only for a version that looks like one', () => {
  assert.equal(pageFor('1.1.1'), 'https://github.com/neogentrics/rt-calculator/releases/tag/v1.1.1');
  assert.equal(pageFor('v1.2.0-alpha.1'), 'https://github.com/neogentrics/rt-calculator/releases/tag/v1.2.0-alpha.1');
  for (const bad of ['', 'latest', '1.1', '1.1.1/../../x', '1.1.1?x=1', 'https://example.com', 'v1.1.1 ']) assert.equal(pageFor(bad), null, bad);
});

/** An updater made the way the app makes it, with a made-up Electron and electron-updater that count what they are asked. */
function made({ allowed, build = '19045' }) {
  const log = [];
  const autoUpdater = {
    on() {}, autoDownload: false, autoInstallOnAppQuit: true,
    async checkForUpdates() { log.push('checkForUpdates'); return { updateInfo: { version: '9.9.9' } }; },
  };
  const electron = { app: { isPackaged: true, getVersion: () => '1.1.0', on() {}, quit() {}, releaseSingleInstanceLock() {} }, net: { fetch: async () => { log.push('fetch'); throw new Error('no network in a test'); } } };
  const statuses = [];
  const updater = createUpdater({ onStatus: (s) => statuses.push(s), allowed, app: electron.app, env: {} });
  // The same object the app builds, given the made-up pieces (the options are the real ones).
  // What Windows says is made up too, so these pass on any machine (the Windows runner is a server, which is turned away).
  Object.assign(updater, { electron, system: { platform: 'win32', env: { RECON_TEST_WINDOWS_BUILD: build, RECON_TEST_WINDOWS_TYPE: 'Client' } } });
  updater.options = { ...updater.options, loadAutoUpdater: () => autoUpdater, firstCheckMs: 1e9, checkEveryMs: 1e9 };
  return { updater, log, autoUpdater, statuses };
}

test('until the person has said yes, a scheduled check asks nothing, and nothing downloaded installs on quit', async () => {
  const { updater, log, autoUpdater } = made({ allowed: () => false });
  updater.start();
  assert.equal(autoUpdater.autoDownload, true, 'a copy that can replace itself downloads once it has been allowed to look');
  assert.deepEqual(await updater.check({ silent: true }), { state: 'off' });
  assert.deepEqual(log, [], 'nothing was asked');
  assert.equal(autoUpdater.autoInstallOnAppQuit, false);
});

test('with yes, a scheduled check goes ahead; a person asking goes ahead even when the answer was no', async () => {
  const yes = made({ allowed: () => true });
  yes.updater.start();
  assert.equal((await yes.updater.check({ silent: true })).state, 'downloading');
  assert.deepEqual(yes.log, ['checkForUpdates']);
  assert.equal(yes.autoUpdater.autoInstallOnAppQuit, true);

  const no = made({ allowed: () => false });
  no.updater.start();
  assert.equal((await no.updater.check({ silent: false })).state, 'downloading', 'Check for Updates asks');
  assert.deepEqual(no.log, ['checkForUpdates']);
});

test('on a Windows the app does not support, no update is asked for, and the person is told why', async () => {
  const { updater, log } = made({ allowed: () => true, build: '19044' });
  updater.start();
  const got = await updater.check({ silent: false });
  assert.equal(got.state, 'unsupported');
  assert.match(got.message, /^RT Calculator needs Windows 10 version 22H2 .*build 19044\.$/);
  assert.deepEqual(log, [], 'nothing was asked');
});

test('the shared updater is told this app’s releases, its own name for the request, and its own switch to turn updates off', () => {
  const { updater } = made({ allowed: () => true });
  assert.equal(updater.owner, 'neogentrics');
  assert.equal(updater.repo, 'rt-calculator');
  assert.equal(updater.options.userAgent, 'RTCalculator');
  assert.equal(updater.options.disableEnv, 'RTCALC_DISABLE_UPDATES');
  assert.equal(updater.releasesUrl, 'https://github.com/neogentrics/rt-calculator/releases/latest');
  updater.system = { platform: 'win32', env: { RTCALC_DISABLE_UPDATES: '1' } };
  assert.equal(updater.disabled(), true);
});
