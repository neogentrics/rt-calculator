'use strict';
// Closing never loses work: the sum and the memory are written as they change, and a save that fails keeps the window open.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { store } = require('../src/main/store');
const { keeper } = require('../src/main/session-keeper');
const installed = require('../src/main/installed');

const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-session-'));

test('what was typed and remembered comes back', () => {
  const dir = folder();
  keeper(store(dir), assert.fail).save({ sum: '123+456', answered: false, memory: '42' });
  assert.deepEqual(store(dir).session(), { sum: '123+456', answered: false, memory: '42' });
});

test('a file that makes no sense gives an empty start', () => {
  const dir = folder();
  fs.writeFileSync(path.join(dir, 'session.json'), '{"sum": 5, "answered": "yes", "memory": ["1"]}');
  assert.deepEqual(store(dir).session(), { sum: '', answered: false, memory: '' });
});

test('a save that fails keeps the window open while there is something to lose, and says why', () => {
  let broken = true;
  const told = [];
  const files = { saveSession: () => { if (broken) throw new Error('the drive is read-only'); } };
  const session = keeper(files, (message) => told.push(message));
  assert.equal(session.mayClose(), true, 'nothing typed yet');
  assert.throws(() => session.save({ sum: '1+1', memory: '' }), /read-only/);
  assert.equal(session.mayClose(), false);
  assert.deepEqual(told, ['the drive is read-only']);
  assert.throws(() => session.save({ sum: '', memory: '' }));
  assert.equal(session.mayClose(), true, 'an empty calculator has nothing to lose');
  assert.throws(() => session.save({ sum: '2', memory: '' }));
  broken = false;
  assert.equal(session.mayClose(), true, 'the drive came back');
});

test('the installed list says what starts the app', () => {
  assert.equal(installed.launchPath({ platform: 'win32', env: {}, execPath: 'C:\\a\\RT Calculator.exe' }), 'C:\\a\\RT Calculator.exe');
  assert.equal(installed.launchPath({ platform: 'win32', env: { PORTABLE_EXECUTABLE_FILE: 'D:\\p.exe' }, execPath: 'C:\\temp\\x.exe' }), 'D:\\p.exe');
  assert.equal(installed.launchPath({ platform: 'darwin', env: {}, execPath: '/Applications/RT Calculator.app/Contents/MacOS/RT Calculator' }), '/Applications/RT Calculator.app');
  assert.equal(installed.launchPath({ platform: 'linux', env: { APPIMAGE: '/h/RT.AppImage' }, execPath: '/tmp/x' }), '/h/RT.AppImage');
  const dir = folder();
  assert.equal(installed.write({ isPackaged: true, getPath: () => dir, getVersion: () => '1.2.0' }, { platform: 'linux', env: {}, execPath: '/opt/rt' }), true);
  const entry = JSON.parse(fs.readFileSync(path.join(installed.folder(dir), 'recon-calculator.json'), 'utf8'));
  assert.deepEqual(entry, { id: 'recon-calculator', name: 'RT Calculator', version: '1.2.0', launch: '/opt/rt', protocol: 1 });
});

test('the graph formulas and the view are kept, and nothing else that is slipped in with them', () => {
  const dir = folder();
  const view = { cx: 1, cy: -2, w: 30, h: null };
  store(dir).saveSession({ sum: '', graph: { curves: [{ text: 'x^2', hidden: true, f: 'no' }, { text: 7 }], view, more: 1 } });
  assert.deepEqual(store(dir).session().graph, { curves: [{ text: 'x^2', hidden: true }], view });
  store(dir).saveSession({ graph: { curves: [], view: { cx: 'a', cy: 0, w: 1, h: null } } });
  assert.deepEqual(store(dir).session().graph, { curves: [] });
  const told = [];
  const kept = keeper({ saveSession: () => { throw new Error('full'); } }, (message) => told.push(message));
  assert.throws(() => kept.save({ sum: '', memory: '', graph: { curves: [{ text: 'x' }] } }), /full/);
  assert.equal(kept.mayClose(), false, 'a typed formula is something to lose');
});
