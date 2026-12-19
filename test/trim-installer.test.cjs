'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { strip, noPortableElevate, apply, BUILDER, TEMPLATES, HELPER } = require('../scripts/trim-installer.cjs');
const pkg = require('../package.json');

test('only the lines that call WinShell go', () => {
  const before = 'a\n  WinShell::SetLnkAUMI "$x" "${APP_ID}"\nb\r\n\tWinShell::UninstShortcut "$y"\r\nc\n';
  assert.equal(strip(before), 'a\nb\r\nc\n');
  assert.equal(strip('nothing here\n'), 'nothing here\n');
});

test('the portable file is left out of elevate.exe, and a change in electron-builder is noticed', () => {
  const line = 'let isPackElevateHelper = target.options.packElevateHelper;';
  const once = noPortableElevate(`a\n${line}\nb\n`);
  assert.match(once, /target\.isPortable \? false : target\.options\.packElevateHelper/);
  assert.equal(noPortableElevate(once), once, 'done twice it changes nothing more');
  assert.throws(() => noPortableElevate('something else\n'), /no longer has the line/);
});

test('electron-builder’s own files take both changes, and no call to WinShell is left', () => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-builder-test-'));
  try {
    fs.cpSync(path.join(BUILDER, TEMPLATES), path.join(copy, TEMPLATES), { recursive: true });
    fs.mkdirSync(path.dirname(path.join(copy, HELPER)), { recursive: true });
    fs.copyFileSync(path.join(BUILDER, HELPER), path.join(copy, HELPER));
    apply(copy);                  // throws if any of its files still names WinShell
    assert.equal(apply(copy), 0, 'a second time there is nothing left to take out');
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('the Windows build trims first, and the installer is one that never needs elevate.exe', () => {
  assert.match(pkg.scripts['dist:win'], /^node scripts\/trim-installer\.cjs && electron-builder /);
  assert.equal(pkg.build.nsis.packElevateHelper, false);
  assert.equal(pkg.build.nsis.perMachine, false, 'elevate.exe is only needed by a per-machine installer');
  assert.equal(pkg.build.nsis.allowElevation, false);
});
