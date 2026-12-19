'use strict';
// The three files the app keeps, all in its own user folder: settings.json, history.json and window.json (where the
// window was; kept apart from the settings, which belong to the person and not to one computer's screens).
const fs = require('node:fs');
const path = require('node:path');

const MAX_SUMS = 500;
const MAX_LENGTH = 50000;   // the longest sum the engine takes

/** The JSON object in `file`, or {} when there is none. A file that can't be read is set aside, never written over.
 *  `spare` is a file in another folder to read instead when `file` is not there (read only: it is never set aside or changed). */
function read(file, spare) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
    throw new SyntaxError('not an object');
  } catch (err) {
    if (err.code === 'ENOENT' && spare) return readOnly(spare);
    if (err.code !== 'ENOENT') { try { fs.renameSync(file, `${file}.unreadable`); } catch { /* it stays where it is */ } }
    return {};
  }
}

/** The JSON object in `file` or {}, and whatever is wrong with it, nothing is done to the file. */
function readOnly(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

/** Written beside the file and then moved over it, so a crash leaves the old one or the new one, never half of one. */
function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.new`, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(`${file}.new`, file);
}

const sums = (list) => (Array.isArray(list) ? list.filter((s) => typeof s === 'string' && s && s.length <= MAX_LENGTH).slice(0, MAX_SUMS) : []);

/** `fallback` is { from, names }: files named in `names` that are missing from `folder` are read from the folder `from` instead
 *  (the files that could not be copied from the old Recon Calculator folder, src/main/legacy-data.js). Writes always go to `folder`. */
function store(folder, fallback = { from: null, names: [] }) {
  const spare = (name) => (fallback.from && fallback.names.includes(name) ? path.join(fallback.from, name) : null);
  const settingsFile = path.join(folder, 'settings.json');
  const historyFile = path.join(folder, 'history.json');
  const windowFile = path.join(folder, 'window.json');
  return {
    settings: () => read(settingsFile, spare('settings.json')),
    history: () => sums(read(historyFile, spare('history.json')).sums),                       // newest first
    saveSettings: (settings) => write(settingsFile, { ...settings }),
    saveHistory: (list) => write(historyFile, { version: 1, sums: sums(list) }),
    window: () => read(windowFile, spare('window.json')),
    saveWindow: (state) => write(windowFile, state),
  };
}

module.exports = { store, MAX_SUMS };
