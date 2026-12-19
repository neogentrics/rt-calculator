'use strict';
// The update check as a person meets it: the question the first time, what is sent (and when nothing is), the card, Later
// and its dot, the Help line, the switch in Preferences and Check for Updates. A server on this computer stands in for GitHub.
//   npm run test:app          (runs this after test/app.e2e.cjs)
// A packaged copy (RTCALC_APP) ignores the test address, so for that copy only the question and what it saves are checked.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const built = process.env.RTCALC_APP;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-update-'));
const settingsFile = path.join(profile, 'settings.json');
const saved = () => (fs.existsSync(settingsFile) ? JSON.parse(fs.readFileSync(settingsFile, 'utf8')) : {});
const step = async (name, fn) => { await fn(); console.log('ok -', name); };

let app;
let win;
const errors = [];
const requests = [];
let releases = [{ tag_name: 'v9.9.9', draft: false, prerelease: false }];
let broken = false;
const server = http.createServer((request, response) => {
  requests.push({ url: request.url, headers: request.headers });
  response.statusCode = broken ? 500 : 200;
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify(releases));
});

async function launch() {
  const env = { ...process.env, RTCALC_UPDATE_URL: `http://127.0.0.1:${server.address().port}/releases` };
  delete env.ELECTRON_RUN_AS_NODE;
  app = await electron.launch({
    executablePath: built || require('electron'),
    args: [...(built ? [] : [root]), `--user-data-dir=${profile}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env,
  });
  win = await app.firstWindow();
  win.on('pageerror', (err) => errors.push(err.message));
  win.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await win.waitForSelector('html[data-ready="1"]');
  await win.setViewportSize({ width: 760, height: 720 });
}
const quit = async () => { await app.close(); app = null; };
const card = () => win.locator('.rt-update-notice:not([hidden])');
const opened = async () => {      // stands in for the browser: remembers what the app was asked to open
  await app.evaluate(({ shell }) => { globalThis.openedPages = []; shell.openExternal = async (url) => { globalThis.openedPages.push(url); }; });
};
const pages = () => app.evaluate(() => globalThis.openedPages);
const prefs = async (fn) => {
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('preferences').click());
  await win.waitForSelector('#prefs[open]');
  await win.click('#prefs-tab-updates');
  await fn();
  await win.click('#prefs-close');
};

(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));

  await step('the first time, it asks, and until it is answered nothing is sent', async () => {
    await launch();
    await win.waitForSelector('#update-ask[open]');
    assert.equal(await win.evaluate(() => document.activeElement.id), 'update-ask-title', 'the question is read first, and nothing is chosen for the person');
    assert.match(await win.textContent('#update-ask-text'), /asks GitHub for the list of released versions/);
    assert.match(await win.textContent('#update-ask-text'), /nothing about you, your sums or your settings/);
    await win.waitForTimeout(600);
    assert.equal(requests.length, 0);
    assert.equal(await card().count(), 0);
    // the page can't see Node, and the notice's module shim is gone
    assert.deepEqual(await win.evaluate(() => [typeof module, typeof require, typeof RTUpdate.createUpdateNotice, typeof Fraction]), ['undefined', 'undefined', 'function', 'function']);
  });

  await step('Ask me next time, and Escape, are not answers: nothing saved, nothing sent, asked again at the next start', async () => {
    await win.click('#update-later');
    assert.equal(await win.evaluate(() => document.querySelector('#update-ask').open), false);
    assert.equal(Object.hasOwn(saved(), 'updateCheck'), false);
    await quit();
    await launch();
    await win.waitForSelector('#update-ask[open]');
    await win.keyboard.press('Escape');
    assert.equal(await win.evaluate(() => document.querySelector('#update-ask').open), false);
    assert.equal(Object.hasOwn(saved(), 'updateCheck'), false);
    assert.equal(requests.length, 0);
    await quit();
  });

  await step('Don’t check is kept: it is not asked again, nothing is sent, and Preferences shows it off', async () => {
    await launch();
    await win.click('#update-no');
    assert.equal(saved().updateCheck, false);
    await quit();
    await launch();
    await win.waitForTimeout(600);
    assert.equal(await win.evaluate(() => document.querySelector('#update-ask').open), false);
    assert.equal(requests.length, 0);
    await prefs(async () => assert.equal(await win.isChecked('#update-check'), false));
    await quit();
  });

  if (built) {
    console.log('update: the packaged copy ignores the test address, so the rest runs on the unpackaged app');
    await finish();
    return;
  }

  await step('the switch in Preferences turns it on: one request, with nothing in it but the two headers', async () => {
    await launch();
    await prefs(async () => { await win.check('#update-check'); });
    await card().waitFor();
    assert.equal(saved().updateCheck, true);
    assert.equal(requests.length, 1);
    assert.match(requests[0].url, /^\/releases/);
    assert.deepEqual(Object.keys(requests[0].headers).sort(), ['accept', 'connection', 'host', 'user-agent']);
    assert.equal(requests[0].headers['user-agent'], 'RT-Calculator');
  });

  await step('the card is the shared one: it says what is out, can be reached by Tab, and its button opens the right page', async () => {
    assert.equal((await card().textContent()).includes('Version 9.9.9 is available.'), true);
    assert.equal(await card().getAttribute('role'), 'group');
    assert.equal(await card().getAttribute('aria-label'), 'Update');
    assert.deepEqual(await card().locator('button').allTextContents(), ['Open the download page', 'Later'], 'both buttons have names');
    assert.equal(await win.evaluate(() => document.activeElement.closest('.rt-update-notice') === null), true, 'it did not take the keyboard');
    await win.focus('#sum');
    let reached = false;
    for (let i = 0; i < 60 && !reached; i += 1) {
      await win.keyboard.press('Tab');
      reached = await win.evaluate(() => !!document.activeElement.closest('.rt-update-notice'));
    }
    assert.equal(reached, true, 'Tab reaches the card');
    await opened();
    await card().locator('.rt-update-primary').click();
    assert.deepEqual(await pages(), ['https://github.com/neogentrics/rt-calculator/releases/tag/v9.9.9']);
  });

  await step('Later puts the card away and leaves a dot on Help; Help says it, and its button opens the page', async () => {
    await card().locator('.rt-update-later').click();
    assert.equal(await card().count(), 0);
    assert.equal(await win.getAttribute('#help-open', 'data-update-dot'), '');
    assert.match(await win.textContent('#help-open'), /Update ready/);
    await win.click('#help-open');
    await win.waitForSelector('#help[open]');
    assert.equal(await win.isVisible('#help-update'), true);
    assert.match(await win.textContent('#help-update-text'), /Version 9\.9\.9 is available\./);
    await opened();
    await win.click('#help-update-open');
    assert.deepEqual(await pages(), ['https://github.com/neogentrics/rt-calculator/releases/tag/v9.9.9']);
    await win.click('#help-close');
  });

  await step('with the switch on, each start asks once; Later lasts only until the next start', async () => {
    const before = requests.length;
    await quit();
    await launch();
    await card().waitFor();
    assert.equal(requests.length, before + 1);
    assert.match(await win.textContent('#help-open'), /^Help/);
  });

  await step('Check now says when this is the newest version, and when the check could not be made', async () => {
    releases = [{ tag_name: 'v0.1.0-alpha.3', draft: false, prerelease: true }];
    await prefs(async () => {
      await win.click('#update-now');
      await win.waitForFunction(() => /newest version/.test(document.querySelector('#prefs-said').textContent));
    });
    assert.equal(await card().count(), 0, 'nothing newer, so no card');
    broken = true;
    await prefs(async () => {
      await win.click('#update-now');
      await win.waitForFunction(() => /Could not look for new versions/.test(document.querySelector('#prefs-said').textContent));
    });
    assert.equal(await card().count(), 0);
    broken = false;
  });

  await step('Check for Updates in the Help menu asks even with the switch off, and says so in the status line', async () => {
    releases = [{ tag_name: 'v9.9.9', draft: false, prerelease: false }];
    await prefs(async () => { await win.uncheck('#update-check'); });
    assert.equal(saved().updateCheck, false);
    const before = requests.length;
    await quit();
    await launch();
    await win.waitForTimeout(600);
    assert.equal(requests.length, before, 'switched off: starting the app sends nothing');
    const items = await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.find((i) => /Help/.test(i.label)).submenu.items.map((i) => i.label));
    assert.ok(items.includes('Check for Updates…'), items.join(' | '));
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('update-now').click());
    await win.waitForFunction(() => /Version 9\.9\.9 is available/.test(document.querySelector('#said').textContent));
    assert.equal(requests.length, before + 1, 'asked for: one request');
    await card().waitFor();
    assert.equal(saved().updateCheck, false, 'asking once does not switch the setting on');
  });

  await step('an exported settings file does not carry the answer, and importing one cannot turn it on', async () => {
    const file = path.join(profile, 'settings-out.json');
    fs.writeFileSync(file, JSON.stringify({ app: 'RT Calculator', kind: 'settings', version: 1, settings: { theme: 'dark', updateCheck: true } }));
    await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, file);
    const before = requests.length;
    await win.evaluate(() => document.querySelector('#settings-import').click());
    await win.waitForTimeout(600);
    assert.equal(saved().updateCheck, false);
    assert.equal(requests.length, before);
  });

  await quit();
  await finish();
})().catch(async (e) => {
  console.error('update FAILED:', e.message);
  await app?.close().catch(() => {});
  server.close();
  process.exit(1);
});

async function finish() {
  assert.deepEqual(errors, [], 'the page reported no errors');
  if (app) await quit();
  server.close();
  fs.rmSync(profile, { recursive: true, force: true });
  console.log('update: all passed');
}
