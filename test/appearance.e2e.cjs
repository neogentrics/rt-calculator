'use strict';
// The shared picker and the typefaces (recon-theme 0.7): one picker with colours, looks and typefaces, the typeface used on the
// display, a font the person adds kept as a plain file in the app's own data folder and put back at the next start, a bad file
// refused, and nothing reaching the network. It runs in the unpackaged app and in a packaged copy (RTCALC_APP).
//   npm run test:app          (runs this after test/app.e2e.cjs)
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const built = process.env.RTCALC_APP;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-appearance-'));
const settingsFile = path.join(profile, 'settings.json');
const fontsFolder = path.join(profile, 'fonts');
const saved = () => JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const SHARED = path.join(root, 'src', 'renderer', 'shared', 'theme');
const FAMILIES = JSON.parse(fs.readFileSync(path.join(SHARED, 'fonts.json'), 'utf8')).families.map((f) => f.id);

let app;
let win;
const errors = [];
async function launch() {
  const env = { ...process.env, RTCALC_DISABLE_UPDATES: '1' };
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
  await win.setViewportSize({ width: 900, height: 760 });
}
const quit = async () => { await app.close(); app = null; };
const radio = (group, value) => win.locator(`.rt-picker [role="radiogroup"][aria-label="${group}"] [data-value="${value}"]`);
const values = (group) => win.$$eval(`.rt-picker [role="radiogroup"][aria-label="${group}"] [role="radio"]`, (els) => els.map((e) => e.dataset.value));
const prefs = async () => {
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().getMenuItemById('preferences').click());
  await win.waitForSelector('#prefs[open]');
  await win.click('#prefs-tab-appearance');
};
const closePrefs = () => win.click('#prefs-close');
const fontOf = (selector) => win.$eval(selector, (el) => getComputedStyle(el).fontFamily);

(async () => {
  await step('one picker offers light, dark or auto, the colour families, the looks and the typefaces', async () => {
    await launch();
    await prefs();
    assert.equal(await win.locator('.rt-picker').count(), 1);
    assert.deepEqual(await values('Light, dark or auto'), ['light', 'dark', 'auto']);
    assert.equal(await win.getAttribute('html', 'data-mode'), 'auto', 'a new person follows their computer');
    assert.equal((await values('Colours')).length, 14);
    assert.deepEqual(await values('Look'), ['solid', 'metallic', 'glass', 'crystal', 'neon', 'matte', 'retro', 'holographic', 'carbon']);
    const faces = await values('Typeface');
    for (const id of ['theme', 'sans', 'serif', 'mono', ...FAMILIES]) assert.ok(faces.includes(id), `the typefaces include ${id}: ${faces.join(', ')}`);
    assert.match(await win.textContent('.rt-picker'), /Add a font/);
    assert.match(await win.textContent('.rt-picker'), /responsible for the font.s licence/);
  });

  await step('a typeface is used on the display and the keys, and is kept', async () => {
    const before = await fontOf('#sum');
    await radio('Typeface', 'lexend').click();
    assert.equal(await win.getAttribute('html', 'data-font'), 'lexend');
    assert.equal(saved().font, 'lexend');
    assert.match(await fontOf('#sum'), /Lexend/);
    assert.match(await fontOf('#answer'), /Lexend/);
    assert.notEqual(await fontOf('#sum'), before);
    assert.equal(await win.evaluate(async () => { await document.fonts.load('16px "Lexend"'); return document.fonts.check('16px "Lexend"'); }), true, 'the font file loaded from this app’s own files');
    await radio('Typeface', 'theme').click();
    assert.equal(await win.getAttribute('html', 'data-font'), null, 'the theme’s own typeface leaves nothing set');
    assert.match(await fontOf('#sum'), /mono/i, 'and the display is back to its own');
    await radio('Typeface', 'serif').click();
    assert.equal(saved().font, 'serif');
    await radio('Typeface', 'opendyslexic').click();
    await closePrefs();
    await quit();
    await launch();
    assert.equal(await win.getAttribute('html', 'data-font'), 'opendyslexic', 'it comes back at the next start');
  });

  await step('Crystal’s blue version is offered with Crystal, and only then', async () => {
    await prefs();
    assert.equal(await win.locator('.rt-picker input[type="checkbox"]').isVisible(), false, 'not with Solid');
    await radio('Look', 'crystal').click();
    assert.equal(await win.locator('.rt-picker input[type="checkbox"]').isVisible(), true);
    await win.locator('.rt-picker input[type="checkbox"]').check();
    assert.equal(await win.getAttribute('html', 'data-crystal'), 'sapphire');
    assert.equal(saved().crystal, true);
    await radio('Look', 'solid').click();
    assert.equal(await win.getAttribute('html', 'data-crystal'), null);
    assert.equal(saved().crystal, false);
  });

  await step('a font the person adds is checked, kept as a plain file, used, put back at the next start, and removable', async () => {
    const source = path.join(SHARED, 'fonts', 'lexend', fs.readdirSync(path.join(SHARED, 'fonts', 'lexend')).find((n) => n.endsWith('-latin-wght-normal.woff2')));
    const mine = path.join(profile, 'My Test Face.woff2');
    fs.copyFileSync(source, mine);
    await win.locator('.rt-picker input[type="file"]').setInputFiles(mine);
    await win.waitForFunction(() => /My Test Face/.test(document.querySelector('.rt-picker').textContent));
    assert.deepEqual(fs.readdirSync(fontsFolder), ['My Test Face.woff2'], 'one plain file, in the app’s own data folder');
    const id = (await values('Typeface')).find((v) => v.startsWith('user:'));
    assert.ok(id, 'it is offered as a typeface');
    await radio('Typeface', id).click();
    assert.equal(await win.getAttribute('html', 'data-font'), 'user');
    assert.match(await fontOf('#sum'), /My Test Face/);
    assert.equal(saved().font, id);
    await closePrefs();
    await quit();
    await launch();
    assert.equal(await win.getAttribute('html', 'data-font'), 'user', 'put back before the first screen');
    assert.match(await fontOf('#sum'), /My Test Face/);
    await prefs();
    await win.locator('.rt-picker button', { hasText: 'Remove' }).first().click();
    await win.waitForFunction(() => !/My Test Face/.test(document.querySelector('.rt-picker').textContent));
    assert.deepEqual(fs.readdirSync(fontsFolder), []);
    assert.equal(await win.getAttribute('html', 'data-font'), null, 'the app’s own typeface again');
  });

  await step('a file that is not a font is refused with words, and nothing is kept', async () => {
    const fake = path.join(profile, 'Not A Font.ttf');
    fs.writeFileSync(fake, 'this is text, not a font');
    await win.locator('.rt-picker input[type="file"]').setInputFiles(fake);
    await win.waitForFunction(() => document.querySelector('.rt-picker [role="alert"], .rt-picker .rt-error, .rt-picker [role="status"]')?.textContent.length > 0);
    assert.deepEqual(fs.readdirSync(fontsFolder), []);
  });

  await step('a typeface in a settings file is kept, and one that is not a typeface falls back', async () => {
    const file = path.join(profile, 'settings-out.json');
    fs.writeFileSync(file, JSON.stringify({ app: 'RT Calculator', kind: 'settings', version: 1, settings: { font: 'inter', crystal: true, look: 'crystal', theme: 'dark' } }));
    await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, file);
    await win.click('#prefs-tab-file');
    await win.click('#settings-import');
    await win.waitForFunction(() => /Settings imported/.test(document.querySelector('#prefs-said').textContent));
    assert.deepEqual([saved().font, saved().crystal, saved().look], ['inter', true, 'crystal']);
    fs.writeFileSync(file, JSON.stringify({ app: 'RT Calculator', kind: 'settings', version: 1, settings: { font: '<script>x</script>' } }));
    await win.click('#settings-import');
    await win.waitForFunction(() => /Settings imported/.test(document.querySelector('#prefs-said').textContent));
    assert.equal(saved().font, 'inter', 'a name that is not a typeface name is left as it was');
    await win.click('#settings-export');
  });

  await step('light, dark or auto is kept, and Auto follows the computer while the app is open', async () => {
    const tone = () => win.getAttribute('html', 'data-tone');
    const wait = (t) => win.waitForFunction((want) => document.documentElement.dataset.tone === want, t);
    await win.click('#prefs-tab-appearance');
    await radio('Colours', 'forest').click();
    for (const mode of ['light', 'dark']) {
      await radio('Light, dark or auto', mode).click();
      assert.deepEqual([await tone(), saved().themeMode], [mode, mode]);
    }
    await radio('Light, dark or auto', 'auto').click();
    await win.emulateMedia({ colorScheme: 'light' });
    await wait('light');
    assert.equal(await win.getAttribute('html', 'data-theme'), 'forest-light');
    await win.emulateMedia({ colorScheme: 'dark' });
    await wait('dark');
    assert.equal(await win.getAttribute('html', 'data-theme'), 'forest');
    assert.equal(saved().themeMode, 'auto');
    assert.equal(await win.getAttribute('html', 'data-calc'), 'basic', 'the calculator type is its own');
  });

  await step('a colour that was taken out becomes its family, keeping dark, and is said once', async () => {
    await quit();
    fs.writeFileSync(settingsFile, JSON.stringify({ ...saved(), theme: 'dusk', themeMode: undefined, themeNamesMoved: 4, updateCheck: false }));      // the update question, answered: it would be over the note
    await launch();
    assert.deepEqual([await win.getAttribute('html', 'data-theme'), await win.getAttribute('html', 'data-mode')], ['plum', 'dark']);
    assert.match(await win.textContent('#theme-note'), /replaced by Plum/);
    await win.click('#theme-note-close');
    assert.equal(await win.isVisible('#theme-note'), false);
    assert.deepEqual([saved().theme, saved().themeMode], ['plum', 'dark']);
    await quit();
    await launch();
    assert.equal(await win.isVisible('#theme-note'), false, 'not said again');
    await prefs();
  });

  await step('no font, picker or look reached the network', async () => {
    const calls = await app.evaluate(() => globalThis.networkTouched || 0);
    assert.equal(calls, 0);
    assert.deepEqual(errors, [], 'the page reported no errors');
  });

  await quit();
  fs.rmSync(profile, { recursive: true, force: true });
  console.log('appearance: all passed');
})().catch(async (e) => {
  console.error('appearance FAILED:', e.message);
  await app?.close().catch(() => {});
  process.exit(1);
});
