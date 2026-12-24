'use strict';
// Settings as a file a person can move to another computer. It holds the choices only: no history, no memory, and
// nothing about this computer's screens. What each value may be is checked by the page, as it is for the saved file.

const KEYS = ['theme', 'themeMode', 'look', 'crystal', 'font', 'digits', 'decimal', 'thousands', 'keepHistory', 'historyOpen', 'largeText', 'mode', 'angle', 'graphAngle', 'unitFrom', 'unitTo', 'constants', 'rounding'];
const MAX_BYTES = 100000;
// Files exported before 1.1.0 say 'Recon Calculator' (the app's old name); they still import.
const NAMES = ['RT Calculator', 'Recon Calculator'];

// A font the person added is on this computer only, so the file does not name it (and the page checks any typeface it reads).
const pick = (from) => Object.fromEntries(KEYS.filter((key) => Object.hasOwn(from, key) && !(key === 'font' && String(from[key]).startsWith('user:'))).map((key) => [key, from[key]]));

const pack = (settings) => `${JSON.stringify({ app: 'RT Calculator', kind: 'settings', version: 1, settings: pick(settings) }, null, 2)}\n`;

/** The choices in an exported file, or null when the text is not one. */
function unpack(text) {
  if (text.length > MAX_BYTES) return null;
  try {
    const data = JSON.parse(text.replace(/^﻿/, ''));        // Notepad may add the mark
    const ours = NAMES.includes(data?.app) && data.kind === 'settings' && data.settings && typeof data.settings === 'object';
    return ours ? pick(data.settings) : null;
  } catch {
    return null;
  }
}

module.exports = { pack, unpack, MAX_BYTES };
