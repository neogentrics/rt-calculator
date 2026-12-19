'use strict';
// The one-time copy from the Recon Calculator folder (src/main/legacy-data.js): what it takes, what it leaves, when it stops,
// and what happens when a copy fails (the old file is read for that session, and never changed).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { copyOnce, oldFolder, MARKER } = require('../src/main/legacy-data');
const { store } = require('../src/main/store');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-legacy-'));
const write = (dir, name, text) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), text); };
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).sort().map((n) => [n, fs.statSync(path.join(dir, n)).isFile() ? fs.readFileSync(path.join(dir, n), 'utf8') : '(folder)']));

test('settings, history and the window place are copied once, and the old folder is left as it was', () => {
  const root = temp();
  const [from, to] = [path.join(root, 'Recon Calculator'), path.join(root, 'RT Calculator')];
  write(from, 'settings.json', '{"theme":"dark"}');
  write(from, 'history.json', '{"sums":["1+1"]}');
  write(from, 'window.json', '{"maximized":true}');
  write(from, 'settings.json.unreadable', 'x');                 // anything else in the folder stays where it is
  write(from, 'Cache', 'not ours');
  const before = snapshot(from);
  const done = copyOnce({ from, to });
  assert.deepEqual(done.copied.sort(), ['history.json', 'settings.json', 'window.json']);
  assert.deepEqual(done.failed, []);
  assert.equal(fs.readFileSync(path.join(to, 'history.json'), 'utf8'), '{"sums":["1+1"]}');
  assert.deepEqual(fs.readdirSync(to).sort(), ['history.json', 'settings.json', 'window.json', MARKER].sort());
  assert.deepEqual(snapshot(from), before, 'the old folder is byte for byte as it was');
  // later: the person changes things, and nothing is copied over them, even if the files are deleted
  write(to, 'settings.json', '{"theme":"light"}');
  assert.deepEqual(copyOnce({ from, to }), { copied: [], failed: [] });
  fs.rmSync(path.join(to, 'history.json'));
  assert.deepEqual(copyOnce({ from, to }), { copied: [], failed: [] });
  assert.equal(fs.readFileSync(path.join(to, 'settings.json'), 'utf8'), '{"theme":"light"}');
  assert.deepEqual(snapshot(from), before);
});

test('no old folder, no folder at all, and a copy of the folder onto itself, copy nothing', () => {
  const root = temp();
  const from = path.join(root, 'Recon Calculator');
  write(from, 'settings.json', '{"theme":"dark"}');
  const none = { copied: [], failed: [] };
  assert.deepEqual(copyOnce({ from: path.join(root, 'nothing here'), to: path.join(root, 'fresh') }), none);
  assert.deepEqual(copyOnce({ from, to: from }), none);
  assert.deepEqual(copyOnce({ from: null, to: path.join(root, 'fresh2') }), none);
});

test('a file already in the new folder is never replaced', () => {
  const root = temp();
  const [from, to] = [path.join(root, 'old'), path.join(root, 'new')];
  write(from, 'settings.json', '{"theme":"dark"}');
  write(from, 'history.json', '{"sums":["1"]}');
  write(to, 'history.json', '{"sums":["mine"]}');
  assert.deepEqual(copyOnce({ from, to }).copied, ['settings.json']);
  assert.equal(fs.readFileSync(path.join(to, 'history.json'), 'utf8'), '{"sums":["mine"]}');
});

test('only ordinary files of a sensible size are taken', () => {
  const root = temp();
  const [from, to] = [path.join(root, 'old'), path.join(root, 'new')];
  write(from, 'settings.json', 'x'.repeat(3 * 1024 * 1024));    // too big to be ours
  fs.mkdirSync(path.join(from, 'history.json'));                // a folder with that name
  write(from, 'window.json', '{}');
  assert.deepEqual(copyOnce({ from, to }), { copied: ['window.json'], failed: [] });
  if (process.platform !== 'win32') {
    const link = path.join(root, 'old2');
    fs.mkdirSync(link);
    fs.symlinkSync('/etc/hostname', path.join(link, 'settings.json'));
    assert.deepEqual(copyOnce({ from: link, to: path.join(root, 'new2') }), { copied: [], failed: [] });
  }
});

test('a copy that fails is reported, nothing is marked done, and the next start tries again', () => {
  const root = temp();
  const [from, to] = [path.join(root, 'old'), path.join(root, 'new')];
  write(from, 'settings.json', '{"theme":"dark"}');
  write(from, 'history.json', '{"sums":["2+2"]}');
  const failing = { ...fs, copyFileSync(source, target, mode) { if (path.basename(source) === 'history.json') throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); return fs.copyFileSync(source, target, mode); } };
  const first = copyOnce({ from, to, fsx: failing });
  assert.deepEqual(first, { copied: ['settings.json'], failed: ['history.json'] });
  assert.equal(fs.existsSync(path.join(to, MARKER)), false);
  const second = copyOnce({ from, to });
  assert.deepEqual(second, { copied: ['history.json'], failed: [] });
  assert.equal(fs.existsSync(path.join(to, MARKER)), true);
  // a new folder that can't be made at all: everything usable is reported as failed
  const noFolder = { ...fs, mkdirSync() { throw Object.assign(new Error('read-only'), { code: 'EROFS' }); } };
  assert.deepEqual(copyOnce({ from, to: path.join(root, 'never'), fsx: noFolder }), { copied: [], failed: ['settings.json', 'history.json'] });
});

test('a file that could not be copied is read from the old folder, which is never written to', () => {
  const root = temp();
  const [from, to] = [path.join(root, 'old'), path.join(root, 'new')];
  write(from, 'settings.json', '{"theme":"dark","digits":4}');
  write(from, 'history.json', '{"version":1,"sums":["2+2"]}');
  write(from, 'window.json', 'this is not json');                // a bad old file is neither used nor set aside
  const before = snapshot(from);
  const files = store(to, { from, names: ['settings.json', 'history.json', 'window.json'] });
  assert.deepEqual(files.settings(), { theme: 'dark', digits: 4 });
  assert.deepEqual(files.history(), ['2+2']);
  assert.deepEqual(files.window(), {});
  assert.deepEqual(snapshot(from), before, 'the old folder was only read');
  // writes go to the new folder, and from then on the new file is the one that is read
  files.saveSettings({ theme: 'light' });
  assert.deepEqual(files.settings(), { theme: 'light' });
  assert.deepEqual(snapshot(from), before);
  // names not in the list are not read from the old folder
  assert.deepEqual(store(path.join(root, 'other'), { from, names: ['history.json'] }).settings(), {});
  assert.deepEqual(store(path.join(root, 'plain')).settings(), {});
});

test('the old folder is the one beside the new one, and only when the new one is where it usually is', () => {
  const appData = path.join(os.tmpdir(), 'appdata');
  const base = { appData, name: 'RT Calculator', packaged: true, env: {} };
  assert.equal(oldFolder({ ...base, userData: path.join(appData, 'RT Calculator') }), path.join(appData, 'Recon Calculator'));
  assert.equal(oldFolder({ ...base, userData: path.join(os.tmpdir(), 'chosen with --user-data-dir') }), null);
  const test = { RTCALC_OLD_DATA: '/somewhere/old' };
  assert.equal(oldFolder({ ...base, userData: '/x', packaged: false, env: test }), '/somewhere/old');
  assert.equal(oldFolder({ ...base, userData: '/x', packaged: true, env: test }), null, 'a packaged app ignores the test folder');
});
