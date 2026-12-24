'use strict';
// The app used as a person uses it: the keys and the keyboard, memory, history across a restart, copy, and no way out.
//   npm run test:app          (on Linux without a screen: xvfb-run -a npm run test:app)
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-app-'));
// These tests are about the calculator: the update question has been answered (No). test/update.e2e.cjs asks it.
fs.writeFileSync(path.join(profile, 'settings.json'), '{"updateCheck": false}\n');
let app;
let win;
const errors = [];

async function launch() {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  // RTCALC_APP is the path of a built app (dist/…), to check the packaged copy the same way.
  const built = process.env.RTCALC_APP;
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

// A new size, and a frame after it: the page hears that it became narrow or wide before the test goes on.
const resize = async (width, height) => {
  await win.setViewportSize({ width, height });
  await win.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};
const sum = () => win.inputValue('#sum');
const answer = () => win.textContent('#answer');
const clipboard = () => app.evaluate(({ clipboard: c }) => c.readText());
const key = (name) => win.click(`.key[aria-label="${name}"], .key:text-is("${name}")`);
const press = async (...names) => { for (const name of names) await key(name); };
const type = async (text) => { await win.focus('#sum'); await win.keyboard.type(text); };
const enter = () => win.keyboard.press('Enter');
const clear = () => win.keyboard.press('Escape');
const history = () => win.$$eval('.history-item', (items) => items.map((item) => [...item.children].map((c) => c.textContent).join(' | ')));
const menu = (id) => app.evaluate(({ Menu }, name) => Menu.getApplicationMenu().getMenuItemById(name).click(), id);
const tab = (name) => win.click(`#prefs-tab-${name}`);
// Preferences, on the section that holds what `fn` uses (appearance, numbers or file).
const prefs = async (fn, section = 'appearance') => {
  await menu('preferences');
  await win.waitForSelector('#prefs[open]');
  await tab(section);
  await fn();
  await win.click('#prefs-close');
};
const step = async (name, fn) => { await fn(); console.log('ok -', name); };
// The shared picker: groups of radio buttons in Preferences, named Light, dark or auto; Colours; Look; and Typeface.
const radio = (group, value) => win.locator(`.rt-picker [role="radiogroup"][aria-label="${group}"] [data-value="${value}"]`);
const picked = async (group, value) => (await radio(group, value).getAttribute('aria-checked')) === 'true';

(async () => {
  await launch();

  // The profile has settings and no record of a version seen: someone who has just updated.
  await step('after an update the notes open once, short first and in full on a click', async () => {
    await win.waitForSelector('#whatsNew[open]');
    assert.match(await win.textContent('#whatsNewTitle'), new RegExp(require('../package.json').version.split('-')[0]));
    assert.ok(await win.locator('#whatsNewNotes .wn-points li').count() >= 2);
    assert.equal(await win.isVisible('#whatsNewNotes .wn-full'), false);
    await win.click('#whatsNewMore');
    assert.equal(await win.isVisible('#whatsNewNotes .wn-full'), true);
    await win.click('#whatsNewClose');
    assert.equal(await win.$eval('#whatsNew', (d) => d.open), false);
  });

  await step('the keys do a sum', async () => {
    await press('0', 'Point', '1', 'Plus', '0', 'Point', '2', 'Equals');
    assert.equal(await sum(), '0.1 + 0.2');
    assert.equal(await answer(), '0.3');
  });

  await step('a whole sum can be typed, and Enter or = works it out', async () => {
    await type('12.5% of 80 + 3');          // typing after an answer starts a new sum
    assert.equal(await sum(), '12.5% of 80 + 3');
    assert.equal(await answer(), '', 'no old answer beside a new sum');
    await enter();
    assert.equal(await answer(), '13');
    await type('2*(3+4)=');
    assert.equal(await sum(), '2*(3+4)');
    assert.equal(await answer(), '14');
  });

  await step('a pasted sum replaces the last one', async () => {
    await app.evaluate(({ clipboard: c }) => c.writeText('1,200 - 15% ='));
    await win.focus('#sum');
    await win.keyboard.press('ControlOrMeta+V');
    assert.equal(await sum(), '1,200 - 15% =');
    await enter();
    assert.equal(await answer(), '1020');
  });

  await step('a rounded answer says so, and carrying on from it stays exact', async () => {
    await clear();
    await type('1/3');
    await enter();
    assert.equal(await answer(), '≈ 0.3333333333');
    assert.match(await win.textContent('#detail'), /Exactly 1\/3 = 0\.\(3\)/);
    await press('Times', '3', 'Equals');
    assert.equal(await sum(), '(1÷3) × 3');
    assert.equal(await answer(), '1');
    await type('+1');
    assert.equal(await sum(), '1+1', 'typing a sign carries on from the answer');
  });

  await step('the number of digits can be chosen', async () => {
    await clear();
    await type('2/3');
    await enter();
    await prefs(() => win.selectOption('#digits', '4'), 'numbers');
    assert.equal(await answer(), '≈ 0.6667');
    await prefs(() => win.selectOption('#digits', '10'), 'numbers');
  });

  await step('a sum that can’t be done says so in words and is not kept', async () => {
    const before = await history();
    await clear();
    await type('5/0');
    await enter();
    assert.equal(await answer(), 'You can’t divide by zero.');
    assert.deepEqual(await history(), before);
    await press('Backspace', '2', 'Equals');
    assert.equal(await answer(), '2.5');
  });

  await step('plus-minus, brackets, percent and backspace', async () => {
    await press('Clear', '5', 'Plus', '3', 'Plus or minus');
    assert.equal(await sum(), '5 + (−3)');
    await press('Plus or minus');
    assert.equal(await sum(), '5 + 3');
    await press('Backspace', 'Backspace');
    assert.equal(await sum(), '5');
    await press('Times', 'Open bracket', '2', 'Plus', '2', 'Close bracket', 'Equals');
    assert.equal(await answer(), '20');
    await press('Plus or minus', 'Equals');
    assert.equal(await answer(), '-20');
    await press('Clear', '2', '0', '0', 'Minus', '1', '0', 'Percent', 'Equals');
    assert.equal(await answer(), '180');
  });

  await step('copy gives what is shown', async () => {
    await clear();
    await type('2/3');
    await win.click('#copy-answer');
    assert.equal(await win.textContent('#said'), 'There is no answer to copy yet.');
    await win.focus('#sum');
    await enter();
    await win.click('#copy-answer');
    assert.equal(await clipboard(), '0.6666666667');
    await win.click('#copy-sum');
    assert.equal(await clipboard(), '2/3 ≈ 0.6666666667');
    await win.focus('#sum');
    await win.keyboard.press('ControlOrMeta+C');
    assert.equal(await clipboard(), '0.6666666667');
    await win.keyboard.press('ControlOrMeta+Shift+C');
    assert.equal(await clipboard(), '2/3 ≈ 0.6666666667');
  });

  await step('memory adds, takes away, comes back and clears, and is shown', async () => {
    await press('Clear', '5', 'Memory add');
    assert.equal(await win.textContent('#memory'), 'M = 5');
    await press('Clear', '2', 'Memory subtract');
    assert.equal(await win.textContent('#memory'), 'M = 3');
    await press('Clear', '1', '0', 'Times', 'Memory recall', 'Equals');
    assert.equal(await answer(), '30');
    await win.keyboard.press('Control+L');
    assert.equal(await win.textContent('#memory'), '');
    await clear();
    await type('1/3');
    await win.keyboard.press('Control+P');
    await win.keyboard.press('Control+P');
    await win.keyboard.press('Control+P');
    assert.equal(await win.textContent('#memory'), 'M = 1', 'memory is exact');
    await press('Memory clear');
  });

  await step('every key can be reached and pressed from the keyboard', async () => {
    await clear();
    await win.focus('#sum');
    const names = [];
    const count = await win.$$eval('.key', (keys) => keys.filter((k) => k.offsetParent !== null).length);      // the keys on show
    for (let i = 0; i < count; i++) {
      await win.keyboard.press('Tab');
      names.push(await win.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent));
    }
    assert.equal(new Set(names).size, count, `Tab reaches all ${count} keys: ${names.join(', ')}`);
    await win.focus('.key[data-insert="7"]');
    await win.keyboard.press('Enter');
    await win.keyboard.press('Space');
    assert.equal(await sum(), '77');
    await win.keyboard.type('+3');            // typing with a key in focus goes into the sum
    assert.equal(await sum(), '77+3');
    await enter();
    assert.equal(await answer(), '80');
  });

  await step('history brings a sum back, and is still there after closing', async () => {
    await win.click('#history-clear');
    assert.deepEqual(await history(), []);
    assert.equal(await win.textContent('#history-note'), 'No sums yet.');
    await clear();
    await type('0.1+0.2');
    await enter();
    await enter();
    await clear();
    await type('1/7');
    await enter();
    assert.deepEqual(await history(), ['1/7 | ≈ 0.1428571429', '0.1+0.2 | = 0.3']);
    await win.click('.history-item >> nth=1');
    assert.equal(await sum(), '0.1+0.2');
    assert.equal(await answer(), '0.3');
    const theme = await win.evaluate(async () => (await window.calc.appearance()).themes.families.at(-1).id);
    await prefs(async () => {
      await radio('Colours', theme).click();
      await radio('Look', 'glass').click();
    });
    await app.close();
    await launch();
    assert.deepEqual(await history(), ['1/7 | ≈ 0.1428571429', '0.1+0.2 | = 0.3']);
    assert.equal(await picked('Colours', theme), true);
    assert.equal(await picked('Look', 'glass'), true);
    assert.equal(await win.evaluate(() => document.documentElement.dataset.surface), 'glass');
    assert.deepEqual(fs.readdirSync(profile).filter((name) => /^(settings|history)\.json/.test(name)).sort(), ['history.json', 'settings.json']);
  });

  await step('history can be turned off, and cleared with one button', async () => {
    await win.uncheck('#history-keep');
    await type('4+4');
    await enter();
    assert.equal((await history()).length, 2, 'nothing new is kept');
    assert.match(await win.textContent('#history-note'), /History is off/);
    await win.click('#history-clear');
    await app.close();
    await launch();
    assert.deepEqual(await history(), []);
    assert.equal(await win.isChecked('#history-keep'), false);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(profile, 'history.json'), 'utf8')).sums, []);
    await win.check('#history-keep');
  });

  await step('the menu bar is there, and sets the theme and the look', async () => {
    const shown = await app.evaluate(({ BrowserWindow, Menu }) => ({
      visible: BrowserWindow.getAllWindows()[0].isMenuBarVisible(),
      names: Menu.getApplicationMenu().items.map((i) => i.label.replace('&', '')),
    }));
    assert.ok(shown.visible || process.platform === 'darwin', 'the menu bar shows');
    assert.deepEqual(shown.names.slice(-4), ['File', 'Edit', 'View', 'Help']);
    await menu('theme-mode:auto');
    await menu('look:metallic');
    await win.waitForFunction(() => document.querySelector('.rt-picker [data-value="auto"]').getAttribute('aria-checked') === 'true' && document.documentElement.dataset.surface === 'metallic');
    await menu('help');
    await win.waitForSelector('#help[open]');
    await menu('preferences');
    await win.waitForSelector('#prefs[open]');
    await tab('appearance');
    assert.equal(await win.$$eval('dialog[open]', (d) => d.length), 1, 'one dialog at a time');
    const room = await win.$eval('#appearance-picker', (picker) => picker.closest('.prefs-panes').clientWidth - picker.scrollWidth);
    assert.ok(room >= 0, `the picker does not fit its pane by ${-room} px`);
    await win.click('#prefs-close');
    const bar = await win.$eval('.toolbar', (el) => el.getBoundingClientRect().height);
    assert.ok(bar < 60, `the bar is ${bar} high`);
  });

  await step('a decimal comma changes how numbers are typed, shown and copied, not what saved sums mean', async () => {
    await win.click('#history-clear');
    await clear();
    await type('1.5+1');
    await enter();
    await clear();
    await type('2500/2');
    await enter();
    await prefs(async () => {
      await win.selectOption('#decimal', 'comma');
      await win.selectOption('#thousands', 'mark');
    }, 'numbers');
    assert.equal(await answer(), '1.250', 'the answer on screen is rewritten');
    assert.deepEqual(await history(), ['2500/2 | = 1.250', '1,5+1 | = 2,5']);
    await press('Clear', '0', 'Comma', '1', 'Plus', '0', 'Comma', '2', 'Equals');
    assert.equal(await answer(), '0,3');
    await clear();
    await type('1.500*2');
    await enter();
    assert.equal(await answer(), '3.000');
    await win.click('#copy-sum');
    assert.equal(await clipboard(), '1.500*2 = 3.000');
    await clear();
    await type('1.5');
    await enter();
    assert.match(await answer(), /Points can only group thousands/);
    await clear();
    await type('1');
    await win.keyboard.press('Shift+NumpadDecimal');     // Shift gives Playwright's pad its Num Lock-on key
    await type('5');
    assert.equal(await sum(), '1,5', 'the number pad gives the chosen mark');
    const saved = JSON.parse(fs.readFileSync(path.join(profile, 'history.json'), 'utf8')).sums;
    assert.deepEqual(saved.slice(0, 2), ['1,500*2', '0.1 + 0.2'], 'history is saved with a point whatever is chosen');
    await app.close();
    await launch();
    assert.equal((await history())[0], '1.500*2 | = 3.000');
    await prefs(async () => {
      await win.selectOption('#decimal', 'point');
      await win.selectOption('#thousands', 'none');
    }, 'numbers');
    assert.equal((await history())[0], '1500*2 | = 3000');
  });

  await step('settings can be exported to a file and imported from one', async () => {
    const file = path.join(profile, 'moved.json');
    const answerDialogs = (to) => app.evaluate(({ dialog }, name) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: name });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [name] });
    }, to);
    const said = (id, text) => win.waitForFunction(([el, t]) => document.getElementById(el).textContent === t, [id, text]);
    await prefs(async () => {
      await tab('numbers');
      await win.selectOption('#digits', '4');
      await tab('appearance');
      await radio('Look', 'metallic').click();
    });
    await answerDialogs(file);
    await menu('settings-export');
    await said('said', 'Settings exported.');
    const exported = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual([exported.settings.digits, exported.settings.look, 'sums' in exported.settings], [4, 'metallic', false]);
    fs.writeFileSync(file, JSON.stringify({ ...exported, settings: { ...exported.settings, digits: 6, decimal: 'comma', look: 'velvet' } }));
    await prefs(async () => {
      await win.click('#settings-import');
      await said('prefs-said', 'Settings imported.');
      assert.deepEqual([await win.inputValue('#digits'), await win.inputValue('#decimal'), await picked('Look', 'metallic')], ['6', 'comma', true], 'a value nobody knows is left as it was');
    }, 'file');
    fs.writeFileSync(file, 'not settings');
    await menu('settings-import');
    await said('said', 'That file isn’t RT Calculator settings.');
    await prefs(async () => {
      assert.equal(await win.inputValue('#digits'), '6');
      await win.selectOption('#decimal', 'point');
      await win.selectOption('#digits', '10');
    }, 'numbers');
  });

  await step('a screen reader is told the key, the sum and the answer in words', async () => {
    const hears = async (text) => {
      await win.waitForFunction((t) => document.getElementById('spoken').textContent === t, text, { timeout: 3000 })
        .catch(async () => { assert.equal(await win.textContent('#spoken'), text); });
    };
    await press('Clear');
    await hears('Cleared');
    await press('5');
    await hears('5');
    await press('Divide');
    await hears('divided by');
    await press('Open bracket', '4', 'Close bracket', 'Equals');
    await hears('5 divided by open bracket 4 close bracket equals 1.25');
    await press('Plus or minus');
    await hears('Sum: minus 1.25');
    await press('Backspace');
    await hears('Deleted 5');
    await clear();
    await type('1/3');
    await enter();
    await hears('1 divided by 3 is about 0.3333333333');
    await press('Memory add');
    await hears('Memory is about 0.3333333333');
    await press('Memory clear');
    await hears('Memory cleared');
    await press('Clear', '1', 'Divide', '0', 'Equals');
    await hears('You can’t divide by zero.');
    assert.equal(await win.getAttribute('.history-item >> nth=0', 'aria-label'), '1 divided by 3 is about 0.3333333333');
    assert.equal(await win.getAttribute('#answer', 'aria-live'), 'off', 'the answer is said once');
  });

  await step('a decimal comma is said as written, and large text goes with the exported settings', async () => {
    const heard = (text) => win.waitForFunction((t) => document.getElementById('spoken').textContent === t, text, { timeout: 3000 })
      .catch(async () => { assert.equal(await win.textContent('#spoken'), text); });
    await prefs(async () => {
      await win.selectOption('#decimal', 'comma');
      await win.selectOption('#thousands', 'mark');
    }, 'numbers');
    await press('Clear', 'Comma');
    await heard('comma');
    await clear();
    await type('1.500,5*2');
    await enter();
    await heard('1500 comma 5 times 2 equals 3001');
    assert.equal(await win.getAttribute('.history-item >> nth=0', 'aria-label'), '1500 comma 5 times 2 equals 3001');
    await press('Clear', '1', 'Divide', '8', 'Equals');
    await heard('1 divided by 8 equals 0 comma 125');
    await win.click('.history-item >> nth=1');
    await heard('1500 comma 5 times 2 equals 3001');

    const file = path.join(profile, 'large.json');
    await app.evaluate(({ dialog }, name) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: name });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [name] });
    }, file);
    await menu('large-text');
    await win.waitForSelector('html[data-text="large"]');
    await menu('settings-export');
    await win.waitForFunction(() => document.getElementById('said').textContent === 'Settings exported.');
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).settings.largeText, true);
    await menu('large-text');
    await win.waitForSelector('html[data-text="normal"]');
    await menu('settings-import');
    await win.waitForSelector('html[data-text="large"]');
    assert.equal(await win.isChecked('#large-text'), true);
    await menu('large-text');
    await prefs(async () => {
      await win.selectOption('#decimal', 'point');
      await win.selectOption('#thousands', 'none');
    }, 'numbers');
  });

  await step('large text makes everything bigger, is remembered, and still fits the smallest window', async () => {
    const sizes = () => win.evaluate(() => ['body', '.key[data-insert="7"]', '#sum', '.history-item'].map((s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize)));
    await resize(760, 720);
    const before = await sizes();
    await menu('large-text');
    await win.waitForSelector('html[data-text="large"]');
    (await sizes()).forEach((size, i) => assert.ok(size >= before[i] * 1.15, `${i}: ${before[i]} to ${size}`));
    await app.close();
    await launch();
    assert.equal(await win.getAttribute('html', 'data-text'), 'large');
    assert.equal(await win.isChecked('#large-text'), true);
    await resize(340, 520);
    await win.evaluate(() => { document.getElementById('history').hidden = true; });
    await win.fill('#sum', '1/7');
    await win.press('#sum', 'Enter');
    assert.equal(await win.$eval('.keys.basic', (keys) => keys.scrollHeight - keys.clientHeight), 0, 'no key is scrolled out of sight');
    assert.equal(await win.$eval('#answer', (a) => a.scrollHeight - a.clientHeight), 0, 'the whole of a rounded answer shows');
    assert.equal(await win.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0);
    for (const [dialog, section] of [['prefs', 'appearance'], ['prefs', 'numbers'], ['prefs', 'file'], ['help']]) {
      await win.evaluate((id) => document.getElementById(id).showModal(), dialog);
      if (section) await tab(section);
      assert.equal(await win.$eval(`#${dialog}`, (d) => d.scrollWidth - d.clientWidth), 0, `${dialog} ${section || ''} fits across`);
      await win.evaluate((id) => document.getElementById(id).close(), dialog);
    }
    await resize(760, 720);
    await prefs(() => win.uncheck('#large-text'));
    assert.equal(await win.getAttribute('html', 'data-text'), 'normal');
  });

  await step('Preferences has sections, keeps one height, and closes on a click outside', async () => {
    await resize(760, 720);
    await menu('preferences');
    await win.waitForSelector('#prefs[open]');
    const state = () => win.evaluate(() => ({
      selected: [...document.querySelectorAll('#prefs [role="tab"]')].filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.id),
      shown: [...document.querySelectorAll('.prefs-pane')].filter((p) => !p.hidden).map((p) => p.id),
      focus: document.activeElement.id,
    }));
    const height = () => win.$eval('#prefs', (d) => d.getBoundingClientRect().height);
    assert.deepEqual(await state(), { selected: ['prefs-tab-appearance'], shown: ['prefs-pane-appearance'], focus: 'prefs-tab-appearance' });
    // Appearance holds the shared picker (colours, looks, typefaces), which is long: it fills the window and scrolls.
    const heights = { appearance: await height() };
    assert.ok(await win.$eval('#prefs', (d) => d.getBoundingClientRect().bottom <= window.innerHeight && d.getBoundingClientRect().top >= 0), 'the picker’s section stays on the screen');
    await win.keyboard.press('ArrowDown');
    assert.deepEqual((await state()).shown, ['prefs-pane-numbers']);
    assert.equal(await win.$eval('#prefs-panes', (p) => p.scrollHeight - p.clientHeight), 0, 'in a tall window a short section does not scroll');
    heights.numbers = await height();
    await win.keyboard.press('End');
    assert.deepEqual(await state(), { selected: ['prefs-tab-file'], shown: ['prefs-pane-file'], focus: 'prefs-tab-file' });
    heights.file = await height();
    assert.equal(new Set(Object.values(heights).map(Math.round)).size, 1, `one height for every section: ${JSON.stringify(heights)}`);
    await win.keyboard.press('ArrowDown');
    assert.deepEqual((await state()).shown, ['prefs-pane-appearance'], 'the list goes round');

    // A short window: the window stays on screen, and the section scrolls.
    await resize(760, 260);
    assert.ok(await win.$eval('#prefs', (d) => d.getBoundingClientRect().bottom <= window.innerHeight && d.getBoundingClientRect().top >= 0), 'it stays on the screen');
    assert.ok(await win.$eval('#prefs-panes', (p) => p.scrollHeight > p.clientHeight), 'and the section scrolls');
    await resize(760, 720);

    // Closing: a click on the dialog does not, a drag that ends outside it does not, a click outside it does, and so does Escape.
    const box = await win.$eval('#prefs', (d) => { const r = d.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const inside = [box.x + box.w / 2, box.y + 20];
    await win.mouse.click(...inside);
    assert.equal(await win.isVisible('#prefs'), true, 'a click inside leaves it');
    await win.mouse.move(...inside);
    await win.mouse.down();
    await win.mouse.move(5, 5);
    await win.mouse.up();
    assert.equal(await win.isVisible('#prefs'), true, 'a drag that ends outside leaves it');
    await win.keyboard.press('Enter');
    assert.equal(await win.isVisible('#prefs'), true, 'a key press leaves it');
    await win.mouse.click(5, 5);
    assert.equal(await win.isVisible('#prefs'), false, 'a click outside closes it');
    await menu('preferences');
    await win.waitForSelector('#prefs[open]');
    assert.equal((await state()).selected[0], 'prefs-tab-appearance', 'it opens on the section it was on');
    const sum = await win.inputValue('#sum');
    await win.keyboard.press('Escape');
    assert.equal(await win.isVisible('#prefs'), false, 'Escape closes it');
    assert.equal(await win.inputValue('#sum'), sum, 'and is not also a Clear');
  });

  await step('Crystal is a look, buttons stand apart from what is behind them, and buttons.css loads after everything else', async () => {
    assert.deepEqual(await win.$$eval('link[rel="stylesheet"]', (links) => links.map((l) => l.getAttribute('href').split('/').pop()).slice(-8)), ['matte.css', 'retro.css', 'holographic.css', 'carbon.css', 'backdrop.css', 'shape.css', 'picker.css', 'buttons.css']);
    assert.deepEqual(await win.$$eval('link[rel="stylesheet"]', (links) => links.map((l) => l.getAttribute('href').split('/').pop()).slice(0, 2)), ['theme.css', 'fonts.css'], 'fonts.css after theme.css');
    assert.ok(await win.$eval('head', (head) => head.querySelector('link[href$="style.css"]').compareDocumentPosition(head.querySelector('link[href$="buttons.css"]')) & Node.DOCUMENT_POSITION_FOLLOWING), 'after our own styles');
    assert.deepEqual(await win.$$eval('.rt-picker [role="radiogroup"][aria-label="Look"] [role="radio"]', (options) => options.map((o) => o.dataset.value)), ['solid', 'metallic', 'glass', 'crystal', 'neon', 'matte', 'retro', 'holographic', 'carbon']);
    const apart = () => win.evaluate(() => {
      const paint = (selector) => getComputedStyle(document.querySelector(selector)).backgroundColor;
      return [paint('.key[data-insert="7"]'), paint('.keypad')];
    });
    for (const look of ['solid', 'crystal']) {
      await menu(`look:${look}`);
      await win.waitForFunction((l) => document.documentElement.dataset.surface === l && document.querySelector('.rt-picker [role="radiogroup"][aria-label="Look"] [data-value="' + l + '"]').getAttribute('aria-checked') === 'true', look);
      const [key, behind] = await apart();
      assert.notEqual(key, behind, `a key has a colour of its own in ${look}`);
    }
    await menu('look:solid');
  });

  await step('the Help Center shows one named topic at a time, searches them, and opens at its home page every time', async () => {
    const shown = () => win.$$eval('.help-pane', (panes) => panes.filter((p) => !p.hidden).map((p) => p.id.slice(10)));
    const size = () => win.$eval('#help', (d) => { const r = d.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)].join('x'); });
    await resize(1600, 900);
    await win.click('#help-open');
    assert.deepEqual(await shown(), ['home']);
    const first = await size();
    assert.ok(Number(first.split('x')[0]) > 800, `it uses a wide window: ${first}`);
    for (const id of ['start', 'keys', 'percent', 'scientific', 'units', 'numbers', 'money', 'graphs', 'steps', 'history', 'looks', 'updates', 'privacy']) {
      await win.click(`#help-tab-${id}`);
      assert.deepEqual(await shown(), [id]);
      assert.equal(await size(), first, `the same size on ${id}`);
    }
    await win.focus('#help-tab-privacy');
    await win.keyboard.press('ArrowDown');
    assert.deepEqual(await shown(), ['home'], 'the arrow keys go round the topics');
    await win.click('#help-pane-home [data-go="history"]');
    assert.deepEqual(await shown(), ['history']);
    await win.fill('#help-search', 'factorial');
    assert.deepEqual(await shown(), ['scientific']);
    assert.equal(await win.isVisible('#help-tab-percent'), false);
    await win.fill('#help-search', 'zzzz');
    assert.deepEqual(await shown(), []);
    assert.equal(await win.isVisible('#help-none'), true);
    await win.click('#help-close');
    await resize(340, 560);
    await win.click('#help-open');
    assert.deepEqual(await shown(), ['home']);
    assert.equal(await win.isVisible('#help-nav'), false);
    await win.selectOption('#help-topic', 'keys');
    assert.deepEqual(await shown(), ['keys']);
    for (const selector of ['#help-close', '#help-search', '#help-topic']) assert.ok(await win.isVisible(selector), selector);
    assert.equal(await win.$eval('#help', (d) => d.scrollWidth - d.clientWidth), 0, 'nothing is cut off at the side');
    await win.click('#help-close');
    await resize(760, 720);
  });

  await step('the Theme button is in the header and opens the appearance choices', async () => {
    assert.match(await win.textContent('#theme-open'), /Theme/);
    await win.click('#theme-open');
    assert.equal(await win.isVisible('#prefs-pane-appearance'), true);
    await win.click('#prefs-close');
  });

  await step('dragging over the keys selects nothing, and the numbers grow with the window', async () => {
    assert.equal(await win.$eval('.key', (k) => getComputedStyle(k).userSelect), 'none');
    const size = () => win.$eval('.key.tb-primary', (k) => parseFloat(getComputedStyle(k).fontSize));
    await resize(760, 720);
    const usual = await size();
    await resize(1900, 1040);
    assert.ok(await size() > usual * 1.5, `${usual} to ${await size()}`);
    await resize(760, 720);
  });

  await step('History steps aside when the window is made narrow, and comes back with the room', async () => {
    await win.selectOption('#mode', 'basic');
    if (await win.isHidden('#history')) await win.click('#history-toggle');
    await resize(360, 600);
    await win.waitForSelector('#history', { state: 'hidden' });
    assert.ok(await win.isVisible('.key.tb-primary'), 'the keys are still there');
    await resize(1600, 900);
    await win.waitForSelector('#history', { state: 'visible' });
    const [calc, pads] = await Promise.all(['.calc', '.pads'].map((s) => win.$eval(s, (el) => el.getBoundingClientRect().width)));
    assert.ok(calc - pads <= 40, `the keys use the width of a big window: ${pads} of ${calc}`);
    await resize(760, 720);
  });

  await step('a key with nothing to do says so on the screen', async () => {
    const shows = async (text) => assert.equal(await win.textContent('#said'), text);
    await clear();
    await press('Equals');
    await shows('Type a sum first.');
    await press('Memory add');
    await shows('There is no number to add to memory.');
    await press('Memory clear', 'Memory recall');
    await shows('Memory is empty');
    await press('Backspace');
    await shows('Nothing to delete');
    await type('12 − ');
    await press('Plus or minus');
    await shows('There is no number here to change the sign of.');
    await clear();
  });

  await step('a narrow window keeps the history out of the way until asked', async () => {
    await resize(360, 600);
    await app.close();
    await launch();
    await resize(360, 600);
    await win.evaluate(() => { document.getElementById('history').hidden = true; });
    for (const selector of ['.key.tb-primary', '#help-open', '#sum']) assert.ok(await win.isVisible(selector), selector);
    // The smallest window the app allows still shows every key without scrolling.
    await resize(340, 520);
    await win.fill('#sum', '1/7');
    await win.press('#sum', 'Enter');
    assert.deepEqual(await win.$eval('.keys.basic', (keys) => keys.scrollHeight - keys.clientHeight), 0, 'no key is scrolled out of sight');
    await win.evaluate(() => document.getElementById('prefs').showModal());
    for (const section of ['appearance', 'numbers', 'file']) {
      await tab(section);
      assert.equal(await win.$eval('#prefs', (d) => d.scrollWidth - d.clientWidth), 0, `Preferences, ${section}, fits the narrowest window across`);
      assert.ok(await win.$eval('#prefs', (d) => d.getBoundingClientRect().bottom <= window.innerHeight), `Preferences, ${section}, fits the narrowest window down`);
    }
    await win.evaluate(() => document.getElementById('prefs').close());
    await resize(360, 600);
    await win.click('#history-toggle');
    assert.ok(await win.isVisible('#history-list') || await win.isVisible('#history-note'));
    assert.ok(!(await win.isVisible('.keys.basic')));
    await win.click('#history-toggle');
    assert.ok(await win.isVisible('.keys.basic'));
  });

  await step('the window comes back where it was, and onto a screen when that place is gone', async () => {
    const bounds = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds());
    const near = (got, want, what) => {
      for (const side of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(got[side] - want[side]) <= 2, `${what}: ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
    };
    const area = await app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea);
    await app.evaluate(({ BrowserWindow }, to) => BrowserWindow.getAllWindows()[0].setBounds(to), { x: area.x + 60, y: area.y + 40, width: 600, height: 600 });
    await win.waitForTimeout(300);
    const moved = await bounds();
    // Twice, so that a window that creeps a little at every start is caught.
    for (let start = 1; start <= 2; start += 1) {
      await app.close();
      await launch();
      near(await bounds(), moved, `start ${start}`);
    }
    await app.close();
    const file = path.join(profile, 'window.json');
    const away = { bounds: { x: 40000, y: 300, width: 600, height: 600 }, display: { id: -5, bounds: { x: 39000, y: 0, width: 1920, height: 1080 } }, maximized: false };
    fs.writeFileSync(file, JSON.stringify(away));
    await launch();
    const back = await bounds();
    assert.ok(back.x >= area.x && back.x + back.width <= area.x + area.width && back.y >= area.y, `on the screen: ${JSON.stringify(back)}`);
  });

  await step('closing loses neither the sum being typed nor the memory', async () => {
    await clear();
    await press('Memory clear');
    await type('42');
    await press('Memory add');
    await clear();
    await type('123+456');
    await app.close();
    await launch();
    assert.equal(await sum(), '123+456');
    assert.equal(await answer(), '', 'no answer that was never asked for');
    assert.equal(await win.textContent('#memory'), 'M = 42');
    await enter();
    await app.close();
    await launch();
    assert.equal(await answer(), '579', 'an answer on screen is there again');
    await press('Memory clear');
    await clear();
  });

  await step('Scientific shows its keys, is remembered, and marks what it had to round', async () => {
    await resize(900, 720);
    assert.equal(await win.isVisible('#sci-keys'), false);
    await win.selectOption('#mode', 'scientific');
    assert.equal(await win.isVisible('#sci-keys'), true);
    await resize(1100, 750);
    await press('Square root', '9');
    await enter();
    assert.equal(await answer(), '3', 'a bracket left open after a function is closed for you');
    await clear();
    await press('Sine', '3', '0', 'Close bracket');
    await enter();
    assert.equal(await answer(), '0.5');
    await win.click('#key-angle');
    assert.equal(await answer(), '≈ -0.9880316241', 'radians');
    assert.equal(await win.textContent('#angle'), 'RAD');
    await win.click('#key-angle');
    await clear();
    await type('sqrt(2)=');
    assert.equal(await answer(), '≈ 1.4142135624');
    await press('Squared');
    assert.match(await sum(), /^≈1\.414213562373095/, 'carrying on from a rounded answer says it is rounded');
    await enter();
    assert.equal(await answer(), '≈ 2');
    await app.close();
    await launch();
    assert.equal(await win.isVisible('#sci-keys'), false === await win.isVisible('#functions-toggle'), 'still scientific');
    await resize(380, 640);
    await win.waitForSelector('#history', { state: 'hidden' });      // a narrow window puts History away
    assert.equal(await win.isVisible('#sci-keys'), false, 'a narrow window folds the extra keys away');
    await win.click('#functions-toggle');
    assert.equal(await win.isVisible('#sci-keys'), true);
    assert.equal(await win.isVisible('.keys.basic'), false);
    await win.click('.key[aria-label="Pi"]');
    assert.equal(await win.isVisible('.keys.basic'), true, 'back to the digits after a function');
    await win.selectOption('#mode', 'basic');
    assert.equal(await win.isVisible('#functions-toggle'), false);
    await resize(760, 720);
    await clear();
  });

  await step('a long answer is all there in the history', async () => {
    await type('99999999999999999999*99999999999999999999=');
    if (await win.isHidden('#history')) await win.click('#history-toggle');
    const cut = await win.$eval('.history-item .h-answer', (el) => el.scrollHeight - el.clientHeight);
    assert.ok(cut <= 1, `the answer is clipped by ${cut}px`);
  });

  await step('Preferences keeps one height, Help closes on a click outside, and Ctrl+A takes the sum', async () => {
    await menu('preferences');
    const heights = [];
    for (const name of ['appearance', 'numbers', 'constants', 'updates', 'file']) {
      await tab(name);
      heights.push(await win.$eval('#prefs', (el) => Math.round(el.getBoundingClientRect().height)));
    }
    assert.equal(new Set(heights).size, 1, heights.join(', '));
    await win.click('#prefs-close');
    await win.click('#help-open');
    assert.equal(await win.isVisible('#help-close'), true);
    await win.mouse.click(5, 5);
    assert.equal(await win.$eval('#help', (el) => el.open), false);
    await clear();
    await type('12+3');
    await win.focus('#copy-answer');
    await win.keyboard.press('Control+A');
    assert.equal(await win.evaluate(() => [document.activeElement.id, document.activeElement.selectionEnd - document.activeElement.selectionStart].join()), 'sum,4');
    await clear();
  });

  await step('Copy is in the header, on one line at every width, and History can be made wider and stays so', async () => {
    assert.equal(await win.isVisible('.toolbar #copy-answer'), true);
    assert.equal(await win.$eval('.toolbar h1', (h) => h.getBoundingClientRect().width <= 1), true, 'the name is not written twice');
    const oneLine = () => win.$eval('.toolbar', (bar) => {
      const boxes = [...bar.querySelectorAll(':scope > select, :scope > button')].map((b) => b.getBoundingClientRect()).filter((r) => r.width);
      return new Set(boxes.map((r) => Math.round(r.top + r.height / 2))).size === 1 && boxes.every((r) => r.right <= window.innerWidth);
    });
    for (const [width, large] of [[960, true], [760, false], [720, false], [600, false], [600, true], [340, false], [340, true]]) {
      await resize(width, 640);
      await win.evaluate((on) => { if (on) document.documentElement.dataset.text = 'large'; else delete document.documentElement.dataset.text; }, large);
      assert.equal(await oneLine(), true, `the header wraps or is cut off at ${width}${large ? ' with large text' : ''}`);
    }
    await win.evaluate(() => { delete document.documentElement.dataset.text; });
    await resize(380, 640);
    await win.waitForSelector('#history', { state: 'hidden' });      // narrow: History steps aside
    await clear();
    await type('6*7=');
    assert.equal(await win.isVisible('#copy-answer'), false);
    await win.click('#copy-menu');
    await win.click('#pop-sum');
    await win.waitForFunction(() => document.querySelector('#said').textContent.includes('Copied'));
    assert.equal(await clipboard(), '6*7 = 42');
    assert.equal(await win.isVisible('#copy-pop'), false);
    await win.click('#copy-menu');
    await win.keyboard.press('Escape');
    assert.equal(await win.isVisible('#copy-pop'), false);
    assert.equal(await sum(), '6*7', 'Escape closed the pop-up and left the sum');

    await resize(1000, 720);
    if (await win.isHidden('#history')) await win.click('#history-toggle');
    const width = () => win.$eval('#history', (el) => Math.round(el.getBoundingClientRect().width));
    const was = await width();
    await win.focus('#history-grip');
    await win.keyboard.press('ArrowLeft');
    assert.equal(await width(), was + 20);
    const grip = await win.$eval('#history-grip', (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + 200]; });
    await win.mouse.move(...grip);
    await win.mouse.down();
    await win.mouse.move(grip[0] - 60, grip[1]);
    await win.mouse.up();
    assert.equal(await width(), was + 80);
    await win.keyboard.press('End');
    assert.ok(await width() <= 640, 'the keys keep their room');
    await win.keyboard.press('Home');
    assert.ok(await width() >= 150 && await width() < was, 'History keeps a width that can be read');
    await win.keyboard.press('ArrowLeft');
    const kept = await width();
    await app.close();
    await launch();
    await resize(1000, 720);
    if (await win.isHidden('#history')) await win.click('#history-toggle');      // a window that starts narrow hides it
    assert.equal(await width(), kept, 'the width is remembered');
    await resize(760, 720);
    await clear();
  });

  await step('the Units screen converts, swaps, follows what is typed, and is remembered', async () => {
    await resize(900, 720);
    assert.equal(await win.isVisible('#units-bar'), false);
    await win.selectOption('#mode', 'units');
    assert.equal(await win.isVisible('#units-bar'), true);
    await clear();
    await type('5=');
    assert.equal(await answer(), '≈ 3.1068559612 mi');
    await win.click('#unit-swap');
    assert.equal(await answer(), '8.04672 km');
    await win.selectOption('#unit-kind', 'temperature');
    assert.equal(await answer(), '41 °F');
    await win.selectOption('#unit-from', 'K');
    assert.equal(await answer(), '-450.67 °F');
    await clear();
    await type('100 ft in m=');
    assert.equal(await answer(), '30.48 m');
    assert.equal(await win.inputValue('#unit-kind'), 'length');
    assert.deepEqual([await win.inputValue('#unit-from'), await win.inputValue('#unit-to')], ['ft', 'm']);
    await win.click('#copy-answer');
    await win.waitForFunction(() => document.querySelector('#said').textContent.includes('Copied'));
    assert.equal(await clipboard(), '30.48 m');
    await win.selectOption('#unit-to', 'yd');
    assert.equal(await sum(), '100', 'the typed units give way to the chosen ones');
    assert.equal(await answer(), '≈ 33.3333333333 yd');
    await app.close();
    await launch();
    assert.equal(await win.$eval('#whatsNew', (d) => d.open), false, 'the notes are not shown again');
    assert.equal(await win.inputValue('#mode'), 'units');
    assert.equal(await win.inputValue('#unit-to'), 'yd');
    assert.equal(await answer(), '≈ 33.3333333333 yd');
    for (const width of [340, 600]) {
      await resize(width, 640);
      if (width < 600) await win.waitForSelector('#history', { state: 'hidden' });
      const out = await win.$eval('#units-bar', (el) => [...el.querySelectorAll('select, button')].filter((c) => c.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).length);
      assert.equal(out, 0, `the unit lists are cut off at ${width}`);
    }
    await resize(760, 720);
    await win.selectOption('#mode', 'basic');
    await clear();
    await type('2 km in m=');
    assert.equal(await answer(), '2000 m', 'typed conversions work on every screen');
    await clear();
  });

  await step('a named number is added, used, kept in history as itself, and removed', async () => {
    await menu('preferences');
    await tab('constants');
    await win.fill('#constant-name', 'vat');
    await win.fill('#constant-value', '20%');
    await win.click('#constant-add');
    assert.equal(await win.textContent('#constants-list li span'), 'vat = 20%');
    await win.fill('#constant-name', 'm');
    await win.fill('#constant-value', '3');
    await win.press('#constant-value', 'Enter');
    assert.match(await win.textContent('#prefs-said'), /unit/);
    assert.equal(await win.locator('#constants-list li').count(), 1);
    await win.click('#prefs-close');
    await win.click('#prefs-throw');                  // what could not be added is still typed, so closing asks
    await clear();
    await type('200 + vat=');
    assert.equal(await answer(), '240');
    if (await win.isHidden('#history')) await win.click('#history-toggle');
    assert.equal((await history())[0], '200 + 20% | = 240');
    await app.close();
    await launch();
    await clear();
    await type('100 + vat=');
    assert.equal(await answer(), '120', 'still there after closing');
    await menu('preferences');
    await tab('constants');
    await win.click('#constants-list button');
    assert.equal(await win.locator('#constants-list li').count(), 0);
    await win.click('#prefs-close');
    await clear();
    await type('100 + vat=');
    assert.match(await answer(), /vat/);
    await clear();
  });

  await step('a named number typed and not added is not thrown away without asking', async () => {
    const open = () => win.$eval('#prefs', (d) => d.open);
    await menu('preferences');
    await tab('constants');
    await win.fill('#constant-name', 'vat');
    await win.press('#constant-name', 'Escape');
    assert.equal(await open(), true, 'Escape asks first');
    assert.equal(await win.isVisible('#prefs-discard'), true);
    await win.keyboard.press('Escape');
    assert.equal(await win.isVisible('#prefs-discard'), false, 'Escape again keeps editing');
    assert.equal(await open(), true);
    await win.click('#prefs-close');
    assert.equal(await win.isVisible('#prefs-discard'), true, 'so does Close');
    await win.click('#prefs-keep');
    assert.equal(await win.inputValue('#constant-name'), 'vat');
    await win.mouse.click(5, 5);
    assert.equal(await open(), true, 'and a click outside');
    await win.click('#prefs-throw');
    assert.equal(await open(), false);
    await menu('preferences');
    assert.equal(await win.inputValue('#constant-name'), '', 'thrown away');
    await win.click('#prefs-close');
    assert.equal(await open(), false, 'with nothing typed it just closes');
  });

  await step('the notes can be opened again from Help', async () => {
    await win.click('#help-open');
    await win.click('#help-whats-new');
    await win.waitForSelector('#whatsNew[open]');
    assert.equal(await win.$eval('#help', (d) => d.open), false);
    await win.keyboard.press('Escape');
    await menu('whats-new');
    await win.waitForSelector('#whatsNew[open]');
    await win.click('#whatsNewClose');
  });

  await step('the money screen: a loan as it is typed, its months, copy and CSV', async () => {
    await win.selectOption('#mode', 'money');
    assert.equal(await win.isVisible('#money'), true);
    for (const gone of ['#sum', '#history', '#history-toggle']) assert.equal(await win.isVisible(gone), false, `${gone} is put away`);
    assert.match(await win.textContent('#money-wait'), /Fill in: Amount borrowed/);
    await win.fill('#money-amount', '200000');
    await win.fill('#money-rate', '6');
    await win.fill('#money-length', '30');
    assert.match(await win.textContent('#money-lines'), /Monthly payment1199\.10/);
    assert.equal(await win.locator('#money-table tbody tr').count(), 360);
    await win.click('#copy-answer');
    assert.equal(await clipboard(), '1199.10');
    assert.equal((await win.textContent('#copy-sum')).trim(), 'Copy all');
    await win.click('#copy-sum');
    assert.match(await clipboard(), /^Loan or mortgage\nAmount borrowed: 200000[^]*Total interest: 231677\.04/);
    await win.click('#money-table-copy');
    assert.match(await clipboard(), /^Month\tPayment\tInterest\tPrincipal\tBalance\r?\n1\t1199\.10\t1000\.00/);
    assert.match(await win.textContent('#money-said'), /Copied the schedule/);
    const csv = path.join(profile, 'loan.csv');
    await app.evaluate(({ dialog }, to) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: to }); }, csv);
    await win.click('#money-table-save');
    await win.waitForFunction(() => /saved/.test(document.getElementById('money-said').textContent));
    assert.equal(fs.readFileSync(csv, 'utf8').split('\r\n').length, 362);
    // Keys that belong to the sum leave the boxes alone.
    await win.focus('#money-amount');
    await win.keyboard.press('Escape');
    assert.equal(await win.inputValue('#money-amount'), '200000');
    await win.fill('#money-amount', 'x');
    assert.match(await win.textContent('#money-wait'), /Amount borrowed: /);
    assert.equal(await win.getAttribute('#money-amount', 'aria-invalid'), 'true');
    await win.fill('#money-amount', '200000');
    // At the size the window first opens at, every column of the table shows without scrolling sideways.
    await resize(820, 660);
    const cut = await win.$eval('.money-scroll', (el) => el.scrollWidth - el.clientWidth);
    assert.ok(cut <= 1, `the table is cut off by ${cut}px`);
    await resize(760, 720);
  });

  await step('the money screen keeps what was typed and the rounding rule after closing, and follows the number marks', async () => {
    await win.selectOption('#money-tool', 'discount');
    await win.fill('#money-price', '0.25');
    await win.fill('#money-percent', '50');
    assert.match(await win.textContent('#money-lines'), /You save0\.13/);
    await win.selectOption('#money-rounding', 'half-even');
    assert.match(await win.textContent('#money-lines'), /You save0\.12/);
    await app.close();
    await launch();
    assert.equal(await win.inputValue('#mode'), 'money');
    assert.equal(await win.inputValue('#money-tool'), 'discount');
    assert.equal(await win.inputValue('#money-price'), '0.25');
    assert.equal(await win.inputValue('#money-rounding'), 'half-even');
    await prefs(() => win.selectOption('#decimal', 'comma'), 'numbers');
    assert.equal(await win.inputValue('#money-price'), '0,25');
    assert.match(await win.textContent('#money-lines'), /You save0,12/);
    await prefs(() => win.selectOption('#decimal', 'point'), 'numbers');
    await win.selectOption('#money-tool', 'loan');
    assert.equal(await win.inputValue('#money-amount'), '200000');
    await resize(340, 560);
    const wide = await win.$eval('#money', (el) => el.scrollWidth - el.clientWidth);
    assert.ok(wide <= 1, `the money screen is ${wide}px wider than a narrow window`);
    await resize(760, 720);
    await win.selectOption('#mode', 'basic');
    assert.equal(await win.isVisible('#money'), false);
    assert.equal(await win.isVisible('#sum'), true);
  });

  await step('the graph screen: a curve as it is typed, what is read off it, zoom, trace and the picture', async () => {
    await resize(1100, 760);
    await win.selectOption('#mode', 'graph');
    assert.equal(await win.isVisible('#graph'), true);
    assert.equal(await win.isVisible('#sum'), false);
    assert.equal(await win.textContent('#copy-answer'), 'Copy picture');
    await win.fill('#graph-formula-0', 'x^2 - 4');
    await win.waitForFunction(() => /crosses zero/.test(document.getElementById('graph-points').textContent));
    let listed = await win.textContent('#graph-points');
    for (const want of ['Curve 1 crosses zero: (−2, 0)', 'Curve 1 crosses zero: (2, 0)', 'Curve 1 low point: (0, −4)']) assert.ok(listed.includes(want), `${want} in ${listed}`);
    assert.match(await win.textContent('#graph-words'), /falls, then rises/);
    assert.match(await win.getAttribute('#graph-plot', 'aria-label'), /falls, then rises/);
    // The curve is really drawn: the picture has many pixels that are neither paper nor grid.
    const drawn = () => win.$eval('#graph-plot', (c) => {
      const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const seen = new Map();
      for (let i = 0; i < data.length; i += 4) { const key = `${data[i]},${data[i + 1]},${data[i + 2]}`; seen.set(key, (seen.get(key) || 0) + 1); }
      return [...seen].filter(([key]) => { const [r, , b] = key.split(',').map(Number); return b - r > 60; }).reduce((n, [, count]) => n + count, 0);
    });
    assert.ok(await drawn() > 300, 'the first curve is drawn');

    await win.click('#graph-add');
    await win.fill('#graph-formula-1', 'x + 2');
    await win.waitForFunction(() => /cross: /.test(document.getElementById('graph-points').textContent));
    listed = await win.textContent('#graph-points');
    assert.ok(listed.includes('Curves 1 and 2 cross: (−2, 0)') && listed.includes('Curves 1 and 2 cross: (3, 5)'), listed);
    await win.fill('#graph-formula-1', 'x +');
    assert.match(await win.textContent('#graph-error-1'), /finished|missing/);
    assert.equal(await win.getAttribute('#graph-formula-1', 'aria-invalid'), 'true');
    await win.fill('#graph-formula-1', 'x + 2');

    await win.focus('#graph-plot');
    await win.keyboard.press('t');
    assert.match(await win.textContent('#graph-readout'), /Curve 1: \(0, −4\)/);
    await win.keyboard.press('ArrowRight');
    assert.match(await win.textContent('#graph-readout'), /Curve 1: \(0\.1, −3\.99\)/);
    await win.keyboard.press('ArrowDown');
    assert.match(await win.textContent('#graph-readout'), /Curve 2: \(0\.1, 2\.1\)/);
    await win.keyboard.press('t');
    await win.keyboard.press('-');
    await win.keyboard.press('ArrowRight');
    await win.waitForFunction(() => /for x from −10 to 15/.test(document.getElementById('graph-words').textContent));
    await win.click('#graph-reset');
    await win.waitForFunction(() => /for x from −10 to 10/.test(document.getElementById('graph-words').textContent));

    await win.click('#copy-answer');
    await win.waitForFunction(() => /Copied the picture/.test(document.getElementById('graph-said').textContent));
    const size = await app.evaluate(async ({ clipboard: c, nativeImage }) => {
      const [item] = await c.read();
      const png = await item.getType('image/png');
      return nativeImage.createFromBuffer(Buffer.from(await png.arrayBuffer())).getSize();
    });
    assert.equal(size.width, 1600);
    await win.click('#copy-sum');
    await win.waitForFunction(() => /formulas and points/.test(document.getElementById('graph-said').textContent));
    assert.match(await clipboard(), /^Curve 1: y = x\^2 - 4\nCurve 2: y = x \+ 2\n/);
    const file = path.join(profile, 'graph.png');
    await app.evaluate(({ dialog }, to) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: to }); }, file);
    await win.click('#graph-save');
    await win.waitForFunction(() => /picture is saved/.test(document.getElementById('graph-said').textContent));
    assert.equal(fs.readFileSync(file).subarray(1, 4).toString(), 'PNG');
  });

  await step('the graph screen keeps its formulas after closing, follows the number marks and fits a narrow window', async () => {
    await app.close();
    await launch();
    assert.equal(await win.inputValue('#mode'), 'graph');
    assert.equal(await win.inputValue('#graph-formula-0'), 'x^2 - 4');
    assert.equal(await win.inputValue('#graph-formula-1'), 'x + 2');
    await win.fill('#graph-formula-1', '0.5x');
    await prefs(() => win.selectOption('#decimal', 'comma'), 'numbers');
    assert.equal(await win.inputValue('#graph-formula-1'), '0,5x');
    assert.equal(await win.textContent('#graph-error-1'), '');
    await prefs(() => win.selectOption('#decimal', 'point'), 'numbers');
    await win.click('[aria-label="Remove curve 2"]');
    assert.equal(await win.locator('#graph-curves li').count(), 1);
    await resize(340, 560);
    const wide = await win.$eval('#graph', (el) => el.scrollWidth - el.clientWidth);
    assert.ok(wide <= 1, `the graph screen is ${wide}px wider than a narrow window`);
    assert.ok((await win.locator('#graph-plot').boundingBox()).height > 150);
    await resize(760, 720);
    await win.selectOption('#mode', 'basic');
    assert.equal(await win.isVisible('#graph'), false);
    assert.equal(await win.textContent('#copy-sum'), 'Copy sum');
  });

  await step('the steps screen: an equation worked line by line, a method chosen, copied, and kept after closing', async () => {
    await win.selectOption('#mode', 'steps');
    assert.equal(await win.isVisible('#steps'), true);
    assert.equal(await win.isVisible('#sum'), false);
    await win.fill('#steps-input', '3x + 4 = 19');
    await win.waitForSelector('#steps-work', { state: 'visible' });
    assert.deepEqual(await win.locator('#steps-list h3').allTextContents(), ['Subtract 4 from both sides', 'Divide both sides by 3']);
    assert.equal(await win.locator('#steps-answer .answer [aria-hidden]').textContent(), 'x = 5');
    assert.match(await win.locator('#steps-answer .answer .sr-only').textContent(), /^ex equals 5$/);
    await win.fill('#steps-input', 'x^2 - 5x + 6 = 0');
    await win.waitForFunction(() => /quadratic/.test(document.getElementById('steps-title').textContent));
    await win.selectOption('#steps-method', 'square');
    assert.ok((await win.locator('#steps-list h3').allTextContents()).includes('Take the square root of both sides'));
    await win.click('#copy-sum');
    await win.waitForFunction(() => /every step/.test(document.getElementById('steps-said').textContent));
    assert.match(await clipboard(), /^A quadratic equation\n[\s\S]*Answer: x = 2, {2}x = 3/);
    await win.click('#copy-answer');
    await win.waitForFunction(() => /Copied the answer/.test(document.getElementById('steps-said').textContent));
    assert.equal(await clipboard(), 'x = 2, x = 3');
    await win.fill('#steps-input', 'sin(30)');
    await win.keyboard.press('Enter');
    await win.waitForFunction(() => /can’t show steps/.test(document.getElementById('steps-wait').textContent));
    assert.equal(await win.isVisible('#steps-work'), false);
    await win.click('#steps-examples button:has-text("x + y = 5")');
    assert.equal(await win.textContent('#steps-title'), 'Two equations, two unknowns');
    assert.equal(await win.locator('#steps-answer .answer').count(), 2);
    await app.close();
    await launch();
    assert.equal(await win.inputValue('#mode'), 'steps');
    assert.equal(await win.inputValue('#steps-input'), 'x + y = 5\nx − y = 1');
    await resize(340, 560);
    const wide = await win.$eval('#steps', (el) => el.scrollWidth - el.clientWidth);
    assert.ok(wide <= 1, `the steps screen is ${wide}px wider than a narrow window`);
    await resize(760, 720);
    await win.selectOption('#steps-task', 'derivative');
    await win.fill('#steps-input', 'x^2 sin(x)');
    await win.waitForFunction(() => document.getElementById('steps-title').textContent === 'A derivative');
    assert.deepEqual(await win.locator('#steps-list h3').allTextContents(), ['Power rule', 'A standard derivative', 'Product rule']);
    await win.selectOption('#steps-task', 'limit');
    await win.fill('#steps-input', 'sin(3x) ÷ (2x)');
    await win.fill('#steps-to', '0');
    await win.waitForFunction(() => document.getElementById('steps-title').textContent === 'A limit');
    await win.click('#copy-answer');
    await win.waitForFunction(() => /Copied the answer/.test(document.getElementById('steps-said').textContent));
    assert.equal(await clipboard(), '3/2');
    await win.selectOption('#steps-task', 'integral');
    await win.fill('#steps-input', 'e^(x^2)');
    await win.waitForFunction(() => /can’t show steps/.test(document.getElementById('steps-wait').textContent));
    await win.selectOption('#mode', 'basic');
    assert.equal(await win.isVisible('#steps'), false);
    assert.equal(await win.textContent('#copy-sum'), 'Copy sum');
  });

  await step('currency: off until turned on, fetched from the one address, kept for offline, deleted when turned off', async () => {
    // A packaged copy takes no stand-in for the bank, so turning the rates on here would ask the real one. It is checked
    // only as far as "off"; the fetching is covered by the unpackaged run and test/rates.test.cjs.
    if (process.env.RTCALC_APP) {
      await win.selectOption('#mode', 'money');
      await win.selectOption('#money-tool', 'currency');
      assert.match(await win.textContent('#money-rates-text'), /are off/);
      assert.equal(await win.isVisible('#money-rates-update'), false);
      await win.selectOption('#money-tool', 'loan');
      await win.selectOption('#mode', 'basic');
      return;
    }
    let hits = 0;
    const codes = ['USD', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'SEK', 'NOK', 'PLN', 'CZK'];
    const xml = `<Cube time='2026-12-23'>${codes.map((c) => `<Cube currency='${c}' rate='${c === 'USD' ? '1.2500' : '2.0000'}'/>`).join('')}</Cube>`;
    const bank = http.createServer((request, response) => { hits += 1; response.end(xml); });
    await new Promise((done) => bank.listen(0, '127.0.0.1', done));
    await app.close();
    process.env.RTCALC_RATES_URL = `http://127.0.0.1:${bank.address().port}/eurofxref-daily.xml`;
    await launch();
    await win.selectOption('#mode', 'money');
    await win.selectOption('#money-tool', 'currency');
    assert.match(await win.textContent('#money-rates-text'), /are off/);
    assert.equal(await win.isVisible('#money-rates-update'), false);
    await win.waitForTimeout(500);
    assert.equal(hits, 0, 'nothing is asked while it is off');
    await win.click('#money-rates-on');
    await win.waitForFunction(() => /list of 2026-12-23 is saved/.test(document.getElementById('money-rates-text').textContent));
    await win.fill('#money-amount', '100');
    await win.waitForFunction(() => /80\.00 EUR/.test(document.getElementById('money-lines').textContent));
    assert.equal(hits, 1);
    bank.close();
    bank.closeAllConnections();
    await app.close();
    await launch();      // the bank is gone: the saved list still works
    await win.waitForFunction(() => /80\.00 EUR/.test(document.getElementById('money-lines').textContent));
    await win.click('#money-rates-off');
    await win.waitForFunction(() => /are off/.test(document.getElementById('money-rates-text').textContent));
    assert.equal(fs.existsSync(path.join(profile, 'rates.json')), false);
    delete process.env.RTCALC_RATES_URL;
    await win.selectOption('#money-tool', 'loan');
    await win.selectOption('#mode', 'basic');
  });

  await step('tax estimate: the figures, the notice, and figures saved by name, loaded and deleted', async () => {
    await win.selectOption('#mode', 'money');
    await win.selectOption('#money-tool', 'incometax');
    assert.match(await win.textContent('#money-about'), /not tax advice/);
    await win.fill('#money-wages', '75000');
    await win.fill('#money-withheld', '8000');
    await win.waitForFunction(() => /7,?670\.00/.test(document.getElementById('money-lines').textContent) && /330\.00/.test(document.getElementById('money-lines').textContent));
    await win.fill('#money-saved-name', 'Job only');
    await win.click('#money-saved-keep');
    await win.waitForFunction(() => [...document.getElementById('money-saved-list').options].some((o) => o.value === 'Job only'));
    assert.match(fs.readFileSync(path.join(profile, 'scenarios.json'), 'utf8'), /Job only/);
    await win.fill('#money-wages', '10');
    await win.selectOption('#money-saved-list', 'Job only');
    assert.equal(await win.inputValue('#money-wages'), '75000');
    await win.click('#money-saved-clear');
    assert.equal(fs.existsSync(path.join(profile, 'scenarios.json')), true, 'one press only asks');
    await win.click('#money-saved-clear');
    await win.waitForFunction(() => document.getElementById('money-saved-list-part').hidden);
    assert.equal(fs.existsSync(path.join(profile, 'scenarios.json')), false);
    await win.selectOption('#money-tool', 'paycheck');
    await win.fill('#money-gross', '3000');
    await win.waitForFunction(() => /Take-home pay/.test(document.getElementById('money-lines').textContent));
    await win.selectOption('#money-tool', 'loan');
    await win.selectOption('#mode', 'basic');
  });

  await step('programmer and statistics: worked as typed, copied, and kept after closing', async () => {
    await win.selectOption('#mode', 'programmer');
    await win.fill('#programmer-input', '0xF0 or 0b1010');
    await win.waitForFunction(() => /250/.test(document.getElementById('programmer-lines').textContent) && /0x 0000 00FA/.test(document.getElementById('programmer-lines').textContent));
    await win.selectOption('#programmer-width', '8');
    await win.waitForFunction(() => /negative/.test(document.getElementById('programmer-notes').textContent));
    await win.click('#copy-answer');
    await win.waitForFunction(() => /Copied/.test(document.getElementById('programmer-said').textContent));
    assert.equal(await app.evaluate(({ clipboard }) => clipboard.readText()), '-6');
    await win.selectOption('#mode', 'statistics');
    await win.fill('#statistics-input', '2, 4, 4, 4, 5, 5, 7, 9');
    await win.waitForFunction(() => /Mean5/.test(document.getElementById('statistics-lines').textContent) && /Median4\.5/.test(document.getElementById('statistics-lines').textContent));
    await win.selectOption('#statistics-kind', 'pairs');
    await win.fill('#statistics-input', '1 3\n2 5\n3 7');
    await win.fill('#statistics-at', '10');
    await win.waitForFunction(() => /y = 1 \+ 2 x/.test(document.getElementById('statistics-lines').textContent) && /21/.test(document.getElementById('statistics-lines').textContent));
    await app.close();
    await launch();
    assert.equal(await win.inputValue('#statistics-input'), '1 3\n2 5\n3 7');
    assert.equal(await win.inputValue('#statistics-at'), '10');
    await win.selectOption('#mode', 'programmer');
    assert.equal(await win.inputValue('#programmer-input'), '0xF0 or 0b1010');
    assert.equal(await win.inputValue('#programmer-width'), '8');
    await win.selectOption('#mode', 'basic');
  });

  await step('dates: worked as chosen, kept after closing, and Ctrl+number changes the type', async () => {
    await win.selectOption('#mode', 'dates');
    await win.fill('#dates-from', '2026-12-23');
    await win.fill('#dates-to', '2027-12-31');
    await win.waitForFunction(() => /Days373/.test(document.getElementById('dates-lines').textContent) && /1 year, 8 days/.test(document.getElementById('dates-lines').textContent));
    await win.click('#copy-answer');
    await win.waitForFunction(() => /Copied/.test(document.getElementById('dates-said').textContent));
    assert.equal(await app.evaluate(({ clipboard }) => clipboard.readText()), '373');
    await win.selectOption('#dates-kind', 'add');
    await win.fill('#dates-days', '90');
    await win.waitForFunction(() => /Tuesday, 23 March 2027/.test(document.getElementById('dates-lines').textContent));
    await app.close();
    await launch();
    assert.equal(await win.inputValue('#dates-from'), '2026-12-23');
    assert.equal(await win.inputValue('#dates-days'), '90');
    // The menu holds the keys: the ninth type is Dates, the first Basic.
    const keys = await app.evaluate(({ Menu }) => ['mode:basic', 'mode:dates'].map((id) => Menu.getApplicationMenu().getMenuItemById(id).accelerator));
    assert.deepEqual(keys, ['CmdOrCtrl+1', 'CmdOrCtrl+9']);
    await win.selectOption('#mode', 'basic');
  });

  await step('About has Support us on Patreon, which opens the page in the browser and not in the app', async () => {
    await app.evaluate(({ shell }) => { global.opened = []; shell.openExternal = async (url) => { global.opened.push(url); }; });
    await menu('about');
    await win.waitForSelector('#about[open]');
    assert.match(await win.textContent('#about-version'), /^RT Calculator \d+\.\d+\.\d+/);
    assert.equal(await win.textContent('#about-support'), 'Support us on Patreon');
    // Enter on a window just opened closes it: it must not go to Patreon by itself.
    assert.equal(await win.evaluate(() => document.activeElement.id), 'about-close');
    await win.focus('#about-support');
    await win.keyboard.press('Enter');
    await win.click('#about-support');
    const page = 'https://www.patreon.com/ReconTowersSoftware';
    assert.deepEqual(await app.evaluate(() => global.opened), [page, page]);
    assert.equal(app.windows().length, 1);
    await win.click('#about-close');
    assert.equal(await win.isVisible('#about'), false);
  });

  await step('nothing gets out: a server on this computer hears nothing', async () => {
    let heard = 0;
    const server = http.createServer((request, response) => { heard += 1; response.end('ok'); });
    server.on('connection', () => { heard += 1; });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${server.address().port}/`;
    const before = errors.length;
    // From the page, and from the app's own browser session (which the page's policy does not cover).
    const fromPage = await win.evaluate(async (to) => {
      new Image().src = to;
      window.open(to);
      try { await window['fetch'](to); return 'got through'; } catch { return 'refused'; }
    }, url);
    const fromApp = await app.evaluate(async ({ session }, to) => {
      try { await session.defaultSession.fetch(to); return 'got through'; } catch { return 'refused'; }
    }, url);
    assert.deepEqual([fromPage, fromApp, heard, app.windows().length], ['refused', 'refused', 0, 1]);
    server.close();
    errors.length = before;     // the refusals above are meant to be reported
  });

  assert.deepEqual(errors, [], 'the page reported no errors');
  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  console.log('app: all passed');
})().catch(async (e) => {
  console.error('app FAILED:', e.message);
  await app?.close().catch(() => {});
  process.exit(1);
});
