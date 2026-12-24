'use strict';
// The files the app keeps, all in its own user folder: settings.json, history.json, session.json (the sum being typed
// and the memory, so that closing loses nothing) and window.json (where the window was; kept apart from the settings, which belong to the person and not to one computer's screens).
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

const text = (value) => (typeof value === 'string' && value.length <= MAX_LENGTH ? value : '');
const plain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
/** What is typed on the money screen: { tool, values: { tool: { box: text } } }, short texts under plain names only. */
function money(from) {
  if (!plain(from) || !plain(from.values)) return undefined;
  const entries = (object, keep) => Object.fromEntries(Object.entries(object).filter(([name]) => /^[a-zA-Z0-9]{1,20}$/.test(name)).slice(0, 20).map(([name, value]) => [name, keep(value)]).filter(([, value]) => value !== undefined));
  const values = entries(from.values, (boxes) => (plain(boxes) ? entries(boxes, (box) => (typeof box === 'string' && box && box.length <= 200 ? box : undefined)) : undefined));
  return { tool: typeof from.tool === 'string' && from.tool.length <= 20 ? from.tool : '', values };
}
/** The graph screen: up to six typed formulas and the part of the plane on screen. */
function graph(from) {
  if (!plain(from) || !Array.isArray(from.curves)) return undefined;
  const curves = from.curves.filter((c) => typeof c?.text === 'string' && c.text.length <= 1000).slice(0, 6).map((c) => ({ text: c.text, hidden: c.hidden === true }));
  const v = from.view;
  const view = plain(v) && [v.cx, v.cy, v.w].every(Number.isFinite) && (v.h === null || Number.isFinite(v.h)) ? { cx: v.cx, cy: v.cy, w: v.w, h: v.h } : undefined;
  return { curves, ...(view ? { view } : {}) };
}
/** What is in the Steps box, and the method chosen. */
const word = (value, other) => (typeof value === 'string' && value.length <= 40 ? value : other);
const steps = (from) => (plain(from) && typeof from.text === 'string' && from.text.length <= 500 ? { text: from.text, method: word(from.method, 'auto'), task: word(from.task, 'auto'), to: word(from.to, '') } : undefined);
/** The boxes of the programmer and statistics screens. */
const pageBoxes = (from, limits) => (plain(from) ? Object.fromEntries(Object.entries(limits).filter(([key, most]) => typeof from[key] === 'string' && from[key].length <= most).map(([key]) => [key, from[key]])) : undefined);
/** The sum being typed, whether its answer was on screen, the memory, the money screen's boxes, the graphs and the steps. */
const session = (from) => {
  const boxes = money(from?.money);
  const drawn = graph(from?.graph);
  const worked = steps(from?.steps);
  const bitwise = pageBoxes(from?.programmer, { text: 500, width: 4, signed: 4 });
  const listed = pageBoxes(from?.statistics, { text: 200000, kind: 8, at: 40 });
  const dated = pageBoxes(from?.dates, { kind: 8, from: 10, to: 10, count: 3, way: 8, years: 6, months: 6, weeks: 6, days: 6 });
  return { sum: text(from?.sum), answered: from?.answered === true, memory: text(from?.memory), ...(boxes ? { money: boxes } : {}), ...(drawn ? { graph: drawn } : {}), ...(worked ? { steps: worked } : {}), ...(bitwise ? { programmer: bitwise } : {}), ...(listed ? { statistics: listed } : {}), ...(dated ? { dates: dated } : {}) };
};

/** The scenarios a person saved by name on the money screen: the tool, and the text in its boxes. */
const scenarios = (from) => (Array.isArray(from) ? from : []).filter((one) => plain(one) && typeof one.name === 'string' && one.name && one.name.length <= 60 && typeof one.tool === 'string' && one.tool.length <= 40 && plain(one.values))
  .slice(0, 100).map((one) => ({ name: one.name, tool: one.tool, values: Object.fromEntries(Object.entries(one.values).filter(([key, value]) => key.length <= 40 && typeof value === 'string' && value.length <= 200).slice(0, 30)) }));

/** `fallback` is { from, names }: files named in `names` that are missing from `folder` are read from the folder `from` instead
 *  (the files that could not be copied from the old Recon Calculator folder, src/main/legacy-data.js). Writes always go to `folder`. */
function store(folder, fallback = { from: null, names: [] }) {
  const spare = (name) => (fallback.from && fallback.names.includes(name) ? path.join(fallback.from, name) : null);
  const settingsFile = path.join(folder, 'settings.json');
  const historyFile = path.join(folder, 'history.json');
  const windowFile = path.join(folder, 'window.json');
  const sessionFile = path.join(folder, 'session.json');
  const scenariosFile = path.join(folder, 'scenarios.json');
  return {
    scenarios: () => scenarios(read(scenariosFile).saved),
    saveScenarios: (list) => {
      const kept = scenarios(list);
      if (kept.length) write(scenariosFile, { version: 1, saved: kept });
      else fs.rmSync(scenariosFile, { force: true });
    },
    settings: () => read(settingsFile, spare('settings.json')),
    history: () => sums(read(historyFile, spare('history.json')).sums),                       // newest first
    saveSettings: (settings) => write(settingsFile, { ...settings }),
    saveHistory: (list) => write(historyFile, { version: 1, sums: sums(list) }),
    window: () => read(windowFile, spare('window.json')),
    session: () => session(read(sessionFile)),
    saveSession: (value) => write(sessionFile, session(value)),
    saveWindow: (state) => write(windowFile, state),
  };
}

module.exports = { store, MAX_SUMS };
