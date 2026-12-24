'use strict';
// A key the menu shows must do what the menu says. Ctrl+Q subtracts from memory, so Exit must not claim it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { menuTemplate } = require('../src/main/menu.js');

test('Exit does not show a key that the sum box takes for itself', () => {
  const menu = menuTemplate({ send: () => {}, about: () => {}, themes: { groups: [], themes: [] }, looks: { looks: [] }, settings: {}, version: '1.0.0' });
  const exit = menu.find((m) => m.label === '&File').submenu.find((i) => i.role === 'quit');
  assert.equal(exit.accelerator, 'Alt+F4');
});
