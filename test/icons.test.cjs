'use strict';
// Linux desktops look for an app's icon in set sizes and ignore others: with only the 1024x1024 picture, Fedora showed
// a blank icon. Every size the packages ship is here, and is the size its name says.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('the Linux packages get an icon in every usual size', () => {
  assert.equal(require('../package.json').build.linux.icon, 'build/icons');
  for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
    const png = fs.readFileSync(path.join(root, 'build', 'icons', `${size}x${size}.png`));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], `${size}x${size}`);
  }
});
