'use strict';
// The shared update notice (core.lock) and the shared updater (core-main.lock) here are exactly what their locks say (no
// copied file edited, removed or added to), and they are taken in at a tag. Works offline: nothing is fetched.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..');

test('the shared update notice is the copy core.lock describes', async () => {
  const { verify } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'core-sync.mjs')));
  assert.deepStrictEqual(verify(ROOT), []);
});

test('it is taken in at a tag, v0.2.0 or later (the first with the update notice)', () => {
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'core.lock'), 'utf8'));
  assert.match(lock.tag, /^v\d+\.\d+\.\d+$/);
  const [major, minor] = lock.tag.slice(1).split('.').map(Number);
  assert.ok(major > 0 || minor >= 2, `core.lock is at ${lock.tag}`);
  assert.deepStrictEqual(Object.keys(lock.pieces), ['update-notice', 'whats-new']);
  assert.ok(lock.pieces['update-notice'].files['update-notice.js'], 'the notice is copied');
});

test('the shared updater is the copy core-main.lock describes, taken in at v0.7.0 or later (the first with the updater)', async () => {
  const { verify } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'core-main-sync.mjs')));
  assert.deepStrictEqual(verify(ROOT), []);
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'core-main.lock'), 'utf8'));
  const [major, minor] = lock.tag.slice(1).split('.').map(Number);
  assert.ok(major > 0 || minor >= 7, `core-main.lock is at ${lock.tag}`);
  assert.deepStrictEqual(Object.keys(lock.pieces), ['updater', 'system-check', 'whats-new-notes']);
  assert.equal(lock.into, 'src/main/core');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies['electron-updater'], lock.pieces.updater.dependencies['electron-updater'], 'package.json asks for the range the updater names');
});
