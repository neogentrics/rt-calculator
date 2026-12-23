'use strict';
// What's new: the notes the app already carries (CHANGELOG.md), for the versions the person has not yet seen. A version's
// section starts `### 1.3.0 (date, name)`; `#### In short` holds a few points written `- **Headline.** One sentence.`, and
// `#### Every change` the full list. A first run has nothing to be new since, and is only noted. The version last shown is
// kept in seen.json, apart from the settings. Every word reaches the page as text, never as markup.
const fs = require('node:fs');
const path = require('node:path');

const PAGE = 'https://github.com/neogentrics/rt-calculator/blob/main/CHANGELOG.md';
const HEADING = /^#{2,3} \[?(\d+\.\d+\.\d+)\b/;

const whole = (version) => String(version).split(/[-+]/)[0];
function older(a, b) {
  const x = whole(a).split('.').map(Number);
  const y = whole(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
}

const plain = (text) => text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '').replace(/ \((?:#\d+(?:, )?)+\)/g, '').trim();

/** The changelog as [{ version, points: [{ title, text }], changes: [text] }], in the order written. */
function parse(changelog) {
  const found = [];
  let now = null;
  let short = false;
  for (const line of String(changelog).split(/\r?\n/)) {
    const heading = HEADING.exec(line);
    if (heading) { now = { version: heading[1], points: [], changes: [] }; found.push(now); short = false; continue; }
    if (/^#{1,3} /.test(line)) { now = null; continue; }
    if (!now) continue;
    if (/^#### /.test(line)) { short = /^#### In short\b/.test(line); continue; }
    const item = /^- (.+)$/.exec(line);
    if (!item) continue;
    const point = short && /^\*\*(.+?)\*\*\s*(.*)$/.exec(item[1]);
    if (short) now.points.push(point ? { title: plain(point[1]), text: plain(point[2]) } : { title: '', text: plain(item[1]) });
    else now.changes.push(plain(item[1]));
  }
  return found;
}

/** The notes after `seen` up to `current`, newest first and at most four; only `current` when `seen` isn't known. */
function notesSince(changelog, seen, current) {
  const all = parse(changelog);
  const wanted = seen
    ? all.filter((e) => older(seen, e.version) && !older(current, e.version))
    : all.filter((e) => e.version === whole(current));
  return wanted.sort((a, b) => (older(a.version, b.version) ? 1 : -1)).slice(0, 4);
}

function create({ folder, root, version }) {
  const file = path.join(folder, 'seen.json');
  const fresh = !['settings.json', 'history.json', 'session.json', 'seen.json'].some((name) => fs.existsSync(path.join(folder, name)));
  const read = () => { try { return String(JSON.parse(fs.readFileSync(file, 'utf8')).version || ''); } catch { return ''; } };
  const keep = () => {
    try {
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(file, `${JSON.stringify({ version: whole(version) })}\n`);
    } catch { /* it is shown again next time */ }
  };
  const changelog = () => { try { return fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'); } catch { return ''; } };

  return {
    /** `asked` is the person choosing What's New: this version's notes, changing nothing. Otherwise the start of the app. */
    since(asked) {
      if (asked) return { version, entries: notesSince(changelog(), '', version) };
      const seen = read();
      if (seen === whole(version)) return null;
      const back = seen && older(version, seen);      // an older copy than the one last run: nothing is new, nothing is forgotten
      const entries = fresh || back ? [] : notesSince(changelog(), seen, version);
      if (!back) keep();
      return entries.length ? { version, entries } : null;
    },
  };
}

module.exports = { create, parse, notesSince, older, PAGE };
