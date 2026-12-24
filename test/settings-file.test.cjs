'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pack, unpack } = require('../src/main/settings-file');

test('what is exported is read back, and nothing else goes into the file', () => {
  const settings = { theme: 'dark', themeMode: 'auto', look: 'glass', digits: 4, decimal: 'comma', thousands: 'space', keepHistory: false, historyOpen: true, largeText: true };
  const file = pack({ ...settings, themeNamesMoved: 4, sums: ['1+1'], surprise: 'x' });
  assert.deepEqual(unpack(file), settings);
  assert.deepEqual(unpack(`﻿${file}`), settings);
  assert.doesNotMatch(file, /sums|surprise|themeNamesMoved/);
});

test('the update-check answer stays on this computer: it is not exported, and a file cannot turn it on', () => {
  const file = pack({ theme: 'dark', updateCheck: true });
  assert.doesNotMatch(file, /updateCheck/);
  const sent = JSON.stringify({ app: 'RT Calculator', kind: 'settings', version: 1, settings: { theme: 'dark', updateCheck: true } });
  assert.deepEqual(unpack(sent), { theme: 'dark' });
});

test('a file exported before the rename (as Recon Calculator) still imports, and new ones say RT Calculator', () => {
  const old = JSON.stringify({ app: 'Recon Calculator', kind: 'settings', version: 1, settings: { theme: 'dark', digits: 4 } });
  assert.deepEqual(unpack(old), { theme: 'dark', digits: 4 });
  assert.equal(JSON.parse(pack({ theme: 'dark' })).app, 'RT Calculator');
});

test('a file that is not an export is turned down', () => {
  for (const bad of ['', 'hello', '[]', 'null', '{"theme":"dark"}', '{"app":"Other","kind":"settings","settings":{}}', ' '.repeat(200000)]) {
    assert.equal(unpack(bad), null, bad.slice(0, 40));
  }
});
