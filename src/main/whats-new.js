'use strict';
// What's new: when the shared window opens and with what. The rule and the reading of CHANGELOG.md are recon-core's
// (core/whats-new-notes); what is here is this app's own part: where the version last shown is kept (seen.json, apart
// from the settings, which the page saves whole) and how a first run is told from an update.
const fs = require('node:fs');
const path = require('node:path');
const { due } = require('./core/whats-new-notes/notes');

const PAGE = 'https://github.com/neogentrics/rt-calculator/blob/main/CHANGELOG.md';

function create({ folder, root, version }) {
  const file = path.join(folder, 'seen.json');
  // Asked before anything is written: no file of the app's own means it has never run for this person.
  const fresh = !['settings.json', 'history.json', 'session.json', 'seen.json'].some((name) => fs.existsSync(path.join(folder, name)));
  const read = () => { try { return String(JSON.parse(fs.readFileSync(file, 'utf8')).version || ''); } catch { return ''; } };
  const keep = (value) => {
    try {
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(file, `${JSON.stringify({ version: value })}\n`);
    } catch { /* it is shown again next time */ }
  };
  const changelog = () => { try { return fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'); } catch { return ''; } };

  return {
    /** `asked` is the person choosing What's New: this version's notes, changing nothing. Otherwise the start of the app:
     *  { entries } after an update, or null. */
    since(asked) {
      const { notes, remember } = due({ changelog: changelog(), current: version, seen: read(), fresh, onStart: !asked });
      if (remember) keep(remember);
      return notes && { version, entries: notes.entries };
    },
  };
}

module.exports = { create, PAGE };
