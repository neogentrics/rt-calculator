'use strict';
// The updater as a person meets it: the question the first time, what is asked (and when nothing is), the card, Later and
// its dot, Restart to update, the Help line and menu item, the switch in Preferences and Check for Updates. A made-up
// updater stands in for GitHub (RTCALC_UPDATE_FAKE, in a copy that is not packaged): it says what the test tells it and
// records what the app asked it, in globalThis.updateLog.
//   npm run test:app          (runs this after test/app.e2e.cjs)
// A packaged copy (RTCALC_APP) ignores the made-up updater, so for that copy only the question and what it saves are checked.
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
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
const AVAILABLE = { state: 'available', version: '9.9.9' };
const PAGE = 'https://github.com/neogentrics/rt-calculator/releases/tag/v9.9.9';

async function launch() {
  const env = { ...process.env, RTCALC_UPDATE_FAKE: JSON.stringify(AVAILABLE) };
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
// What the app asked the made-up updater. A packaged copy has none, so nothing is counted there.
const log = () => (built ? [] : app.evaluate(() => globalThis.updateLog || []));
const asks = async () => (await log()).filter((entry) => entry.call === 'check').length;
const say = (state) => app.evaluate((_, s) => { globalThis.updateAnswer = s; }, state);     // what the made-up updater answers from now on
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
const helpItems = () => app.evaluate(({ Menu }) => Menu.getApplicationMenu().items.find((i) => /Help/.test(i.label)).submenu.items.map((i) => i.label));

(async () => {
  await step('the first time, it asks, and until it is answered nothing is asked of GitHub', async () => {
    await launch();
    await win.waitForSelector('#update-ask[open]');
    assert.equal(await win.evaluate(() => document.activeElement.id), 'update-ask-title', 'the question is read first, and nothing is chosen for the person');
    const text = await win.textContent('#update-ask-text');
    assert.match(text, /asks GitHub for the list of released versions/);
    assert.match(text, /nothing about you, your sums or your settings/);
    assert.match(text, /download it from GitHub in the background and ask you to restart to update/);
    assert.match(text, /Until you answer, nothing is sent/);
    await win.waitForTimeout(600);
    assert.equal(await asks(), 0);
    assert.equal(await card().count(), 0);
    // the page can't see Node, and the notice's module shim is gone
    assert.deepEqual(await win.evaluate(() => [typeof module, typeof require, typeof RTUpdate.createUpdateNotice, typeof Fraction]), ['undefined', 'undefined', 'function', 'function']);
  });

  await step('Ask me next time, and Escape, are not answers: nothing saved, nothing asked, asked again at the next start', async () => {
    await win.click('#update-later');
    assert.equal(await win.evaluate(() => document.querySelector('#update-ask').open), false);
    assert.equal(Object.hasOwn(saved(), 'updateCheck'), false);
    await quit();
    await launch();
    await win.waitForSelector('#update-ask[open]');
    await win.keyboard.press('Escape');
    assert.equal(await win.evaluate(() => document.querySelector('#update-ask').open), false);
    assert.equal(Object.hasOwn(saved(), 'updateCheck'), false);
    await win.waitForTimeout(300);
    assert.equal(await asks(), 0);
    await quit();
  });

  await step('Don’t check is kept: it is not asked again, nothing is asked of GitHub, and Preferences shows it off', async () => {
    await launch();
    await win.click('#update-no');
    assert.equal(saved().updateCheck, false);
    await quit();
    await launch();
    await win.waitForTimeout(600);
    assert.equal(await win.evaluate(() => document.querySelector('#update-ask').open), false);
    assert.equal(await asks(), 0, 'the updater’s own scheduled check was held back');
    await prefs(async () => assert.equal(await win.isChecked('#update-check'), false));
    await quit();
  });

  if (built) {
    console.log('update: the packaged copy ignores the made-up updater, so the rest runs on the unpackaged app');
    await finish();
    return;
  }

  await step('the switch in Preferences turns it on: one check, and the card says what is out', async () => {
    await launch();
    await prefs(async () => { await win.check('#update-check'); });
    await card().waitFor();
    assert.equal(saved().updateCheck, true);
    assert.equal(await asks(), 1);
    assert.deepEqual((await log()).filter((e) => e.call === 'check'), [{ call: 'check', silent: true }]);
  });

  await step('a copy that can only be told shows the shared card: Tab reaches it, and its button opens the right page', async () => {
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
    assert.deepEqual(await pages(), [PAGE]);
    assert.ok(!(await helpItems()).some((label) => /Restart to Update/.test(label)), 'nothing to restart into');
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
    assert.equal(await win.isVisible('#help-update-restart'), false);
    await opened();
    await win.click('#help-update-open');
    assert.deepEqual(await pages(), [PAGE]);
    await win.click('#help-close');
  });

  await step('with the switch on, each start asks once on its own; Later lasts only until the next start', async () => {
    await quit();
    await launch();
    await card().waitFor();
    assert.equal(await asks(), 1, 'one scheduled check, and the page asked nothing more');
    assert.match(await win.textContent('#help-open'), /^Help/);
  });

  await step('a copy that can replace itself: the card offers Restart to update, Help and the menu do too, and one choice asks the updater once', async () => {
    await say({ state: 'ready', version: '9.9.9' });
    await prefs(async () => {
      await win.click('#update-now');
      await win.waitForFunction(() => /ready to install/.test(document.querySelector('#prefs-said').textContent));
    });
    await card().waitFor();
    assert.deepEqual(await card().locator('button').allTextContents(), ['Restart to update', 'Later']);
    assert.ok((await helpItems()).includes('Restart to Update (9.9.9)'), (await helpItems()).join(' | '));
    await win.click('#help-open');
    await win.waitForSelector('#help[open]');
    assert.match(await win.textContent('#help-update-text'), /Version 9\.9\.9 is ready to install\./);
    assert.equal(await win.isVisible('#help-update-restart'), true);
    assert.equal(await win.isVisible('#help-update-open'), false);
    await win.click('#help-close');
    await card().locator('.rt-update-primary').click();
    await win.waitForTimeout(200);
    assert.equal((await log()).filter((e) => e.call === 'installNow').length, 1);
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('update-restart').click());
    assert.equal((await log()).filter((e) => e.call === 'installNow').length, 2, 'the Help menu item asks it too');
  });

  await step('while it downloads there is no card, and Check now says so', async () => {
    await win.reload();
    await win.waitForSelector('html[data-ready="1"]');
    await say({ state: 'downloading', version: '9.9.10' });
    await prefs(async () => {
      await win.click('#update-now');
      await win.waitForFunction(() => /downloading now/.test(document.querySelector('#prefs-said').textContent));
    });
    assert.equal(await card().count(), 0, 'nothing to press yet');
  });

  await step('Check now says when this is the newest version, and when the check could not be made', async () => {
    await say({ state: 'current', version: '1.1.1' });
    await prefs(async () => {
      await win.click('#update-now');
      await win.waitForFunction(() => /newest version/.test(document.querySelector('#prefs-said').textContent));
    });
    assert.equal(await card().count(), 0, 'nothing newer, so no card');
    await say({ state: 'error' });
    await prefs(async () => {
      await win.click('#update-now');
      await win.waitForFunction(() => /Could not look for new versions/.test(document.querySelector('#prefs-said').textContent));
    });
    assert.equal(await card().count(), 0);
  });

  await step('Check for Updates in the Help menu asks even with the switch off, and says so in the status line', async () => {
    await prefs(async () => { await win.uncheck('#update-check'); });
    assert.equal(saved().updateCheck, false);
    await quit();
    await launch();
    await win.waitForTimeout(600);
    assert.equal(await asks(), 0, 'switched off: starting the app asks nothing');
    assert.ok((await helpItems()).includes('Check for Updates…'), (await helpItems()).join(' | '));
    await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('update-now').click());
    await win.waitForFunction(() => /Version 9\.9\.9 is available/.test(document.querySelector('#said').textContent));
    assert.deepEqual((await log()).filter((e) => e.call === 'check'), [{ call: 'check', silent: false }], 'asked for: one check, and a person’s');
    await card().waitFor();
    assert.equal(saved().updateCheck, false, 'asking once does not switch the setting on');
  });

  await step('an exported settings file does not carry the answer, and importing one cannot turn it on', async () => {
    const file = path.join(profile, 'settings-out.json');
    fs.writeFileSync(file, JSON.stringify({ app: 'RT Calculator', kind: 'settings', version: 1, settings: { theme: 'dark', updateCheck: true } }));
    await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, file);
    const before = await asks();
    await win.evaluate(() => document.querySelector('#settings-import').click());
    await win.waitForTimeout(600);
    assert.equal(saved().updateCheck, false);
    assert.equal(await asks(), before);
  });

  await quit();
  await finish();
})().catch(async (e) => {
  console.error('update FAILED:', e.message);
  await app?.close().catch(() => {});
  process.exit(1);
});

async function finish() {
  assert.deepEqual(errors, [], 'the page reported no errors');
  if (app) await quit();
  fs.rmSync(profile, { recursive: true, force: true });
  console.log('update: all passed');
}
