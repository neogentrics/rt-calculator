'use strict';
// The rename (1.1.0): the app is RT Calculator in its window, its menu and About, and it brings its history and settings
// over from the Recon Calculator folder once. The old folder here is a stand-in made for the test (RTCALC_OLD_DATA, which a
// packaged app ignores); this test never reads the real one.
//   npm run test:app
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const built = process.env.RTCALC_APP;
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-rename-'));
const [profile, oldData] = [path.join(work, 'RT Calculator'), path.join(work, 'Recon Calculator')];
fs.mkdirSync(oldData);
fs.writeFileSync(path.join(oldData, 'settings.json'), JSON.stringify({ theme: 'light', digits: 4, decimal: 'comma', updateCheck: false }));
fs.writeFileSync(path.join(oldData, 'history.json'), JSON.stringify({ version: 1, sums: ['2 + 3', '10 ÷ 4'] }));
const step = async (name, fn) => { await fn(); console.log('ok -', name); };

let app;
let win;
async function launch() {
  const env = { ...process.env, RTCALC_OLD_DATA: oldData };
  delete env.ELECTRON_RUN_AS_NODE;
  app = await electron.launch({
    executablePath: built || require('electron'),
    args: [...(built ? [] : [root]), `--user-data-dir=${profile}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env,
  });
  win = await app.firstWindow();
  await win.waitForSelector('html[data-ready="1"]');
}
const quit = async () => { await app.close(); app = null; };

(async () => {
  await step('the app is RT Calculator: window title, page, About and the menu', async () => {
    fs.rmSync(path.join(oldData, 'settings.json'), { force: true });      // only the history is there this time
    await launch();
    assert.equal(await win.title(), 'RT Calculator');
    assert.equal(await win.textContent('.toolbar h1'), 'RT Calculator');
    assert.equal(await app.evaluate(({ app: a }) => a.getName()), 'RT Calculator');
    const labels = await app.evaluate(({ Menu }) => JSON.stringify(Menu.getApplicationMenu().items.flatMap((i) => [i.label, ...(i.submenu?.items.map((s) => s.label) ?? [])])));
    assert.match(labels, /About RT Calculator \d+\.\d+\.\d+/);
    assert.ok(!/Recon/.test(labels), labels);
    assert.ok(!/Recon Calculator/.test(await win.evaluate(() => document.body.innerText + [...document.querySelectorAll('dialog')].map((d) => d.textContent).join(' '))), 'no old name anywhere on the page');
    await quit();
    // that start is the one that looked (it took the history, there being no settings), so it is never done again
    if (!built) assert.ok(fs.existsSync(path.join(profile, 'copied-from-recon-calculator.txt')));
  });

  if (built) {      // a packaged app ignores the test folder (and a chosen --user-data-dir), so the copy is checked on the unpackaged one
    fs.rmSync(work, { recursive: true, force: true });
    console.log('rename: all passed (the copy from the old folder is checked on the unpackaged app)');
    return;
  }

  await step('the first start after the rename brings the old history and settings over, once', async () => {
    fs.rmSync(profile, { recursive: true, force: true });
    fs.writeFileSync(path.join(oldData, 'settings.json'), JSON.stringify({ theme: 'light', digits: 4, decimal: 'comma', updateCheck: false }));
    await launch();
    assert.equal(await win.inputValue('#digits'), '4');
    assert.equal(await win.inputValue('#decimal'), 'comma');
    for (const [group, value] of [['Colours', 'recon'], ['Light, dark or auto', 'light']]) assert.equal(await win.getAttribute(`.rt-picker [role="radiogroup"][aria-label="${group}"] [data-value="${value}"]`, 'aria-checked'), 'true');
    await win.click('#history-toggle').catch(() => {});
    const shown = await win.evaluate(() => document.querySelector('#history').textContent);
    assert.match(shown, /2 \+ 3/);
    assert.equal(await win.isVisible('#update-ask[open]'), false, 'the answer to the update question came with it');
    await quit();
    assert.deepEqual(fs.readdirSync(oldData).sort(), ['history.json', 'settings.json'], 'the old folder was only read');
  });

  await step('a later start does not copy again over what the person has since changed', async () => {
    const file = path.join(profile, 'settings.json');
    const mine = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, JSON.stringify({ ...mine, digits: 8 }));
    fs.writeFileSync(path.join(oldData, 'settings.json'), JSON.stringify({ digits: 2, updateCheck: false }));
    await launch();
    assert.equal(await win.inputValue('#digits'), '8');
    await quit();
  });

  fs.rmSync(work, { recursive: true, force: true });
  console.log('rename: all passed');
})().catch(async (e) => {
  console.error('rename FAILED:', e.message);
  await app?.close().catch(() => {});
  process.exit(1);
});
