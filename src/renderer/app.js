// The screens: the keys and the keyboard, the answer, memory, history, copy, and the shared look.
// All arithmetic is engine.js; nothing here works with a float. One rule above the rest: the answer on screen always
// belongs to the sum on screen, so any change to the sum takes the old answer away.
// From recon-theme's docs/adopting.md: Light, dark or auto is a choice of its own, Auto being this app's first; a
// colour that a release took out is moved to its family and said once.
import { mountPicker, applyChoice, cleanChoice, followSystem, replacedTheme } from './shared/theme/picker.js';
import { createUserFonts } from './shared/theme/fonts-user.js';
import { createMoneyView } from './money-view.js';
import { createGraphView } from './graph-view.js';
import { createStepsView } from './steps-view.js';
import { createProgrammerView, createStatisticsView, createDatesView } from './pages-view.js';

const MOVED = 12;          // recon-theme 0.12: the saved names were moved at this release
const DEFAULT_THEME = 'dark';
const TONES = ['light', 'dark', 'auto'];
const DIGITS = [2, 4, 6, 8, 10, 12, 16, 20, 30, 50];
const MODES = ['basic', 'scientific', 'units', 'money', 'graph', 'steps', 'programmer', 'statistics', 'dates'];
// These have a screen of their own in place of the sum box and the keys.
const PAGES = ['money', 'graph', 'steps', 'programmer', 'statistics', 'dates'];
let lookIds = [];          // the ids in looks.json, read at start: no look is named in this file
let lists;                 // { themes, looks, fonts }: themes.json, looks.json and fonts.json
let picker;                // the shared picker in Preferences (recon-theme 0.7)
let userFonts;             // the fonts the person added
const FONT = /^(user:)?[\w .()-]{1,100}$/u;     // what a saved typeface name may look like; the picker's list decides which are real
const DECIMALS = ['point', 'comma'];
const THOUSANDS = ['none', 'mark', 'space'];
const EXAMPLE = '12.5% of 80 + 3';
const MAX_SUMS = 500;

const $ = (id) => document.getElementById(id);
const input = $('sum');
const narrow = window.matchMedia('(max-width: 599px)');

let settings;
let how = Calc.style();    // how numbers are written: the decimal mark and what groups thousands
let sums = [];             // the history, newest first
let memory = null;         // { value, approx }, or null when memory is empty
let result = null;         // the value of the sum on screen, once worked out
let approx = false;        // that value was worked out to many digits, not exactly
let unit = null;           // the unit that value is in, after a conversion
let constants = new Map(); // the person's own named numbers, as the engine reads them
let moneyView;             // the money screen (money-view.js)
let graphView;             // the graph screen (graph-view.js)
let stepsView;             // the steps screen (steps-view.js)
let programmerView;        // the programmer and statistics screens (pages-view.js)
let statisticsView;
let datesView;
let fresh = false;         // just after =: a digit starts a new sum, a sign carries on from the answer
let worked = '';           // the sum `result` belongs to

/** The settings as the shared picker knows them. Its `mode` is light, dark or auto; this app's own `mode` is the calculator type. */
const choiceOf = (from = settings) => ({ theme: from.theme, mode: from.themeMode, look: from.look, crystal: from.crystal, font: from.font });
const themeNamed = (name) => lists.themes.themes.find((t) => t.id === name || t.aliases.includes(name));

function applyLook() {
  const root = document.documentElement;
  const choice = cleanChoice(choiceOf(), lists);
  const flat = Boolean(themeNamed(choice.theme).flat);
  root.toggleAttribute('data-flat', flat);      // High Contrast: the keys are outlined, not filled
  // applyChoice sets the theme, tone, finish, Crystal's blue version and the typeface. High Contrast takes no finish.
  applyChoice(root, flat ? { ...choice, look: 'solid' } : choice, lists, userFonts);
  graphView?.paint();        // its colours are the theme's
}

/** The colour and light-or-dark from `raw`, or the ones in `current`. A saved name from before there was a mode keeps the
    version it had, and the old "auto" name becomes Auto. */
function colours(raw, current) {
  const named = raw.theme === 'auto' || Boolean(themeNamed(raw.theme));
  const tone = TONES.includes(raw.themeMode) ? raw.themeMode : undefined;
  if (!named && !tone) return { theme: current.theme, themeMode: current.themeMode };
  const { theme, mode } = cleanChoice({ theme: named ? raw.theme : current.theme, mode: tone }, lists);
  return { theme, themeMode: mode };
}

/** Each choice from `raw` that makes sense, and otherwise the one in `current`. Used for the saved file and imports. */
function clean(raw, current) {
  const one = (value, allowed, otherwise) => (allowed.includes(value) ? value : otherwise);
  const flag = (value, otherwise) => (typeof value === 'boolean' ? value : otherwise);
  return {
    // The saved name goes through the one function; the marker is saved, so a later release never switches a person back.
    ...colours(raw, current),
    themeNamesMoved: Math.max(MOVED, Number(raw.themeNamesMoved) || 0),
    look: one(raw.look, lookIds, current.look),
    crystal: flag(raw.crystal, current.crystal),
    font: typeof raw.font === 'string' && FONT.test(raw.font) ? raw.font : current.font,
    digits: one(raw.digits, DIGITS, current.digits),
    decimal: one(raw.decimal, DECIMALS, current.decimal),
    thousands: one(raw.thousands, THOUSANDS, current.thousands),
    keepHistory: flag(raw.keepHistory, current.keepHistory),
    historyOpen: flag(raw.historyOpen, current.historyOpen),
    largeText: flag(raw.largeText, current.largeText),
    // How wide History was dragged, in pixels; 0 is the width that follows the window. Not in the settings file.
    historyWidth: Number.isInteger(raw.historyWidth) && raw.historyWidth >= 0 && raw.historyWidth <= 4000 ? raw.historyWidth : current.historyWidth,
    mode: one(raw.mode, MODES, current.mode),
    // The Units screen's two units: always a pair of one kind.
    ...units(raw, current),
    rounding: one(raw.rounding, Object.keys(Money.RULES), current.rounding),
    constants: Array.isArray(raw.constants) ? cleanConstants(raw.constants) : current.constants,
    angle: one(raw.angle, ['deg', 'rad'], current.angle),
    graphAngle: one(raw.graphAngle, ['deg', 'rad'], current.graphAngle),
    // Not in the settings file (src/main/settings-file.js): the answer belongs to this computer. Missing means not asked yet.
    updateCheck: flag(raw.updateCheck, current.updateCheck),
    // Like the update check, this belongs to this computer: a settings file cannot turn the network on.
    currencyRates: flag(raw.currencyRates, current.currencyRates),
  };
}

function units(raw, current) {
  const from = Units.UNITS.find((u) => u.sym === raw.unitFrom);
  const to = Units.UNITS.find((u) => u.sym === raw.unitTo);
  return from && to && from.cat === to.cat ? { unitFrom: from.sym, unitTo: to.sym } : { unitFrom: current.unitFrom, unitTo: current.unitTo };
}

/** The named numbers from a saved or imported list: only the ones that can be used, each name once. */
function cleanConstants(list) {
  const seen = new Set();
  return list.filter((one) => {
    if (!Array.isArray(one) || one.length !== 2 || one.some((part) => typeof part !== 'string' || part.length > 200)) return false;
    const name = one[0].toLowerCase();
    if (seen.has(name) || !Calc.readConstants([one]).size) return false;
    seen.add(name);
    return true;
  }).slice(0, Calc.MAX_CONSTANTS);
}

const failed = (what) => (err) => say(`${what}: ${err.message}`);
const saveSettings = () => window.calc.saveSettings(settings).catch(failed('Your settings could not be saved'));
const saveHistory = () => window.calc.saveHistory(sums).catch(failed('Your history could not be saved'));

// Closing never loses work: the sum being typed and the memory are written down as they change, and put back at the
// next start. Nothing is written before they have been put back.
let kept = null;           // what was last written, so that nothing is written twice
function keepSession() {
  if (kept === null) return;
  const session = { sum: input.value, answered: Boolean(result), memory: memory ? Calc.literal(memory.value, Calc.CANONICAL, memory.approx) : '', money: moneyView.state(), graph: graphView.state(), steps: stepsView.state(), programmer: programmerView.state(), statistics: statisticsView.state(), dates: datesView.state() };
  const text = JSON.stringify(session);
  if (text === kept) return;
  kept = text;
  window.calc.saveSession(session).catch(failed('Your sum and memory could not be saved'));
}

function restoreSession(session = {}) {
  moneyView.restore(session.money);
  if (settings.mode === 'money') moneyView.draw();
  graphView.restore(session.graph);
  if (settings.mode === 'graph') graphView.show();
  stepsView.restore(session.steps);
  if (settings.mode === 'steps') stepsView.show();
  programmerView.restore(session.programmer);
  statisticsView.restore(session.statistics);
  datesView.restore(session.dates);
  if (settings.mode === 'dates') datesView.show();
  if (settings.mode === 'programmer') programmerView.show();
  if (settings.mode === 'statistics') statisticsView.show();
  const got = session.memory && Calc.evaluate(session.memory, Calc.CANONICAL);
  if (got && got.ok) memory = { value: got.value, approx: got.approx };
  drawMemory();
  if (session.sum) {
    setSum(session.sum);
    if (session.answered && work()) fresh = true;
  }
  kept = '';
  keepSession();
}

/** Trigonometry means something else in radians, so a history line that used them says so. */
const RAD = 'rad:';
const readKept = (entry) => (entry.startsWith(RAD) ? { sum: entry.slice(RAD.length), angle: 'rad' } : { sum: entry, angle: 'deg' });

let saidTimer;
function say(text, aloud = true) {
  clearTimeout(saidTimer);
  const place = $(PAGES.includes(settings?.mode) ? `${settings.mode}-said` : 'said');
  place.setAttribute('aria-hidden', String(!aloud));
  place.textContent = text;
  saidTimer = setTimeout(() => { place.textContent = ''; }, 4000);
}

// ---- What a screen reader is told

let speakTimer;
/** Emptied first, so that the same words said twice are heard twice. */
function announce(text) {
  clearTimeout(speakTimer);
  $('spoken').textContent = '';
  speakTimer = setTimeout(() => { $('spoken').textContent = text; }, 50);
}

/** A press with nothing to show for itself says so on the screen; a screen reader hears it once, from announce. */
function sayNothingDone(text) {
  say(text, false);
  announce(text);
}

const inWords = (text) => Speech.spoken(text, how.decimal);
const unitWords = (u) => (u ? ` ${u.plural}` : '');
const tail = (u) => (u ? ` ${u.sym}` : '');
const valueInWords = (f) => (f.text.length > 100 ? `a number of ${f.text.length} characters` : inWords(f.text));

/** "1 divided by 4 equals 0.25" */
function sentence(sum, value, near, into = null) {
  const f = shown(value, near);
  return `${sum.length > 200 ? 'The answer' : inWords(sum)} ${f.exact ? 'equals' : 'is about'} ${valueInWords(f)}${unitWords(into)}`;
}

// ---- How numbers are written

/** The decimal key, the thousands choice's wording and the examples follow the chosen style. */
function drawStyle() {
  const comma = how.decimal === ',';
  const key = $('key-decimal');
  key.textContent = how.decimal;
  key.dataset.insert = how.decimal;
  key.setAttribute('aria-label', comma ? 'Comma' : 'Point');
  $('thousands').querySelector('[value="mark"]').textContent = comma ? 'Point (1.000)' : 'Comma (1,000)';
  input.placeholder = `Type a sum, like ${Calc.restyle(EXAMPLE, Calc.CANONICAL, how)}`;
  for (const el of document.querySelectorAll('[data-sum]')) el.textContent = Calc.restyle(el.dataset.sum, Calc.CANONICAL, how);
}

/** After the choice changed: what is on screen is rewritten, so it still means the same. */
function restyle() {
  const was = how;
  how = Calc.style(settings);
  input.value = Calc.restyle(input.value, was, how);
  worked = Calc.restyle(worked, was, how);
  drawStyle();
  if (result) showAnswer();
  else $('answer').textContent = '';      // an error message may name the old mark
  drawMemory();
  drawHistory();
  drawConstants();
  moneyView.restyle(was, how);
  graphView.restyle(was, how);
  stepsView.restyle(was, how);
  if (settings.mode === 'statistics') statisticsView.show();      // the list stays as pasted; it is read with the new marks
}

// ---- The display

/** How a value is shown: "0.3", or "≈ 0.3333333333" when it had to be rounded. */
function shown(value, near = false) {
  const f = Calc.format(value, settings.digits, how, near);
  return { ...f, line: f.exact ? f.text : `≈ ${f.text}` };
}

function about(f) {
  if (f.exact) return '';
  if (unit) return 'Rounded.';      // the fraction behind a conversion says nothing a person wants
  if (!f.fraction || f.fraction.length > 60) return 'Rounded.';
  return f.repeating ? `Rounded. Exactly ${f.fraction} = ${f.repeating}, where the part in brackets repeats.` : `Rounded. Exactly ${f.fraction}.`;
}

function showAnswer() {
  const f = shown(result, approx);
  const line = `${f.line}${tail(unit)}`;
  $('answer').className = line.length > 20 ? 'long' : '';
  $('answer').textContent = line;
  $('detail').textContent = about(f);
}

function forget() {
  result = null;
  approx = false;
  unit = null;
  fresh = false;
  $('answer').className = '';
  $('answer').textContent = '';
  $('detail').textContent = '';
}

function setSum(text, caret = text.length) {
  input.value = text;
  input.setSelectionRange(caret, caret);
  if (caret === text.length) input.scrollLeft = input.scrollWidth;
  forget();
  keepSession();
}

/** Work out the sum on screen. Returns whether there is an answer. */
function work() {
  if (result) return true;
  if (!input.value.trim()) return false;
  const text = asked();
  const got = Calc.evaluate(text, how, { angle: settings.angle, constants });
  if (!got.ok) {
    forget();
    $('answer').className = 'error';
    $('answer').textContent = got.error;
    announce(got.error);
    return false;
  }
  result = got.value;
  approx = got.approx;
  unit = got.unit || null;
  worked = text.trim().replace(/\s*=$/, '');
  if (got.unit) followUnits(got.from, got.unit);
  showAnswer();
  keepSession();
  return true;
}

function equals() {
  if (!work()) { if (!input.value.trim()) sayNothingDone('Type a sum first.'); return; }
  fresh = true;
  announce(sentence(worked, result, approx, unit));
  // Saved one way, whatever is chosen, and with named numbers written out: history stays true when they change.
  const one = Calc.restyle(Calc.expand(worked, how, constants), how, Calc.CANONICAL);
  const entry = settings.angle === 'rad' && Calc.usesAngle(one) ? `${RAD}${one}` : one;
  if (settings.keepHistory && sums[0] !== entry) {
    sums = [entry, ...sums].slice(0, MAX_SUMS);
    saveHistory();
    drawHistory();
  }
}

// ---- The keys

const CARRIES_ON = /^\s*([+\-−*×·/÷xX%^!]|of)/;     // after =, these work on the answer

/** Before something is put into the sum just after =: start again, or start from the answer. */
function begin(text) {
  if (!fresh) return;
  setSum(CARRIES_ON.test(text) ? Calc.literal(result, how, approx) : '');
}

function insert(text) {
  begin(text);
  const from = input.selectionStart;
  const to = input.selectionEnd;
  let added = text;
  if (from === 0) added = added.replace(/^ /, '');
  setSum(input.value.slice(0, from) + added + input.value.slice(to), from + added.length);
}

function backspace() {
  let from = input.selectionStart;
  const to = input.selectionEnd;
  if (from === to) {
    const sign = /( of | [+−×÷] |(?:asinh|acosh|atanh|asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|sqrt|cbrt|abs|log|ln|√|∛)\($| × 10\^|.)$/s.exec(input.value.slice(0, from));
    if (!sign) { sayNothingDone('Nothing to delete'); return; }
    from -= sign[1].length;
  }
  const gone = input.value.slice(from, to);
  announce(`Deleted ${inWords(gone)}${gone === input.value ? '. The sum is empty' : ''}`);
  setSum(input.value.slice(0, from) + input.value.slice(to), from);
}

function plusMinus() {
  if (fresh) setSum(Calc.literal(result, how, approx));
  const next = Calc.toggleSign(input.value, how);
  if (next === input.value) { sayNothingDone('There is no number here to change the sign of.'); return; }
  setSum(next);
  announce(`Sum: ${inWords(input.value)}`);
}

function drawMemory() {
  const f = memory && shown(memory.value, memory.approx);
  $('memory').textContent = f ? `M ${f.exact ? '=' : '≈'} ${f.text}` : '';
  keepSession();
}

function addToMemory(sign) {
  if (!work()) { sayNothingDone('There is no number to add to memory.'); return; }
  const value = sign > 0 ? result : result.neg();
  memory = memory ? { value: memory.value.add(value), approx: memory.approx || approx } : { value, approx };
  drawMemory();
  fresh = true;
  const f = shown(memory.value, memory.approx);
  announce(`Memory is ${f.exact ? '' : 'about '}${valueInWords(f)}`);
}

// ---- The Units screen: the number is in the sum box, the two units are chosen above the keys

/** What is to be worked out: on the Units screen a plain sum takes the chosen units, as if they had been typed. */
function asked() {
  const text = input.value;
  if (settings.mode !== 'units') return text;
  const typed = Units.conversion(text);
  const sum = text.replace(/[\s=]+$/, '');
  if (!typed) return `${sum} ${settings.unitFrom} in ${settings.unitTo}`;
  const sameKind = typed.from && !typed.to && typed.from.cat === Units.find(settings.unitTo).cat;
  return sameKind ? `${sum} in ${settings.unitTo}` : text;
}

/** A conversion typed by hand moves the two lists to its units. */
function followUnits(from, to) {
  if (settings.mode !== 'units' || (settings.unitFrom === from.sym && settings.unitTo === to.sym)) return;
  settings.unitFrom = from.sym;
  settings.unitTo = to.sym;
  saveSettings();
  drawUnits();
}

function drawUnits() {
  const cat = Units.find(settings.unitFrom).cat;
  $('unit-kind').value = cat;
  for (const [id, chosen] of [['unit-from', settings.unitFrom], ['unit-to', settings.unitTo]]) {
    $(id).replaceChildren(...Units.UNITS.filter((u) => u.cat === cat).map((u) => new Option(u.plural === u.sym ? u.sym : `${u.plural} (${u.sym})`, u.sym)));
    $(id).value = chosen;
  }
}

/** New units from the lists: the number stays, any units typed with it go, and it is converted again. */
function chooseUnits(from, to) {
  const typed = Units.conversion(input.value);
  if (typed?.from) setSum(typed.amount);
  settings.unitFrom = from;
  settings.unitTo = to;
  saveSettings();
  drawUnits();
  forget();
  if (input.value.trim() && work()) {
    fresh = true;
    announce(sentence(worked, result, approx, unit));
  }
}

function wireUnits() {
  $('unit-kind').replaceChildren(...Units.CATEGORIES.map((c) => new Option(c.label, c.id)));
  $('unit-kind').addEventListener('change', () => {
    const kind = Units.CATEGORIES.find((c) => c.id === $('unit-kind').value);
    chooseUnits(kind.from, kind.to);
  });
  $('unit-from').addEventListener('change', () => chooseUnits($('unit-from').value, settings.unitTo));
  $('unit-to').addEventListener('change', () => chooseUnits(settings.unitFrom, $('unit-to').value));
  $('unit-swap').addEventListener('click', () => chooseUnits(settings.unitTo, settings.unitFrom));
}

// ---- A person's own named numbers, kept with the settings

function drawConstants() {
  $('constants-list').replaceChildren(...settings.constants.map(([name, value]) => {
    const li = document.createElement('li');
    const text = document.createElement('span');
    text.textContent = `${name} = ${Calc.restyle(value, Calc.CANONICAL, how)}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'tb-btn';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${name}`);
    remove.addEventListener('click', () => {
      setConstants(settings.constants.filter(([other]) => other !== name));
      $('constant-name').focus();
      tell(`Removed ${name}.`);
    });
    li.append(text, remove);
    return li;
  }));
  $('constants-none').hidden = settings.constants.length > 0;
}

function setConstants(list) {
  settings.constants = list;
  constants = Calc.readConstants(list);
  saveSettings();
  drawConstants();
  // The answer on screen may have used a number that changed.
  if (result) { forget(); work(); }
  if (settings.mode === 'money') moneyView.draw();
  graphView.refresh();
  stepsView.refresh();
}

function addConstant() {
  const name = $('constant-name').value.trim();
  const value = $('constant-value').value.trim().replace(/\s*=$/, '');
  const bad = !name ? 'Give the number a name.' : Calc.nameError(name);
  if (bad) { tell(bad); $('constant-name').focus(); return; }
  const percent = value.endsWith('%');
  const got = Calc.evaluate(percent ? value.slice(0, -1) : value, how, { angle: settings.angle });
  const problem = !value ? 'Type the number, or a sum such as 1200 ÷ 12.' : !got.ok ? got.error : got.unit ? 'A named number has no unit.' : '';
  if (problem) { tell(problem); $('constant-value').focus(); return; }
  const kept = `${Calc.literal(got.value, Calc.CANONICAL, got.approx)}${percent ? '%' : ''}`;
  const had = settings.constants.some(([other]) => other.toLowerCase() === name.toLowerCase());
  if (!had && settings.constants.length >= Calc.MAX_CONSTANTS) { tell(`There is room for ${Calc.MAX_CONSTANTS} named numbers. Remove one first.`); return; }
  setConstants([...settings.constants.filter(([other]) => other.toLowerCase() !== name.toLowerCase()), [name, kept]]);
  $('constant-name').value = '';
  $('constant-value').value = '';
  $('prefs-discard').hidden = true;
  $('constant-name').focus();
  tell(had ? `Changed ${name}.` : `Added ${name}. Type ${name} in a sum to use it.`);
}

/** A number typed in Preferences and not yet added. */
const constantTyped = () => Boolean($('constant-name').value.trim() || $('constant-value').value.trim());

/** Every way of closing Preferences comes here: what was typed is only thrown away when the person says so. */
function closePrefs() {
  if (!constantTyped()) { $('prefs').close(); return; }
  showSection('constants');
  $('prefs-discard').hidden = false;
  $('prefs-keep').focus();
}

function keepEditing() {
  $('prefs-discard').hidden = true;
  $($('constant-name').value.trim() ? 'constant-value' : 'constant-name').focus();
}

function wireConstants() {
  $('constant-add').addEventListener('click', addConstant);
  $('prefs-keep').addEventListener('click', keepEditing);
  $('prefs-throw').addEventListener('click', () => {
    $('constant-name').value = '';
    $('constant-value').value = '';
    $('prefs-discard').hidden = true;
    $('prefs').close();
  });
  // Escape asks too, and a second Escape is "keep editing". Stopping the key stops the dialog closing on it.
  $('prefs').addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (!$('prefs-discard').hidden) { event.preventDefault(); keepEditing(); } else if (constantTyped()) { event.preventDefault(); closePrefs(); }
  });
  for (const id of ['constant-name', 'constant-value']) $(id).addEventListener('input', () => { if (!constantTyped()) $('prefs-discard').hidden = true; });
  for (const id of ['constant-name', 'constant-value']) $(id).addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); addConstant(); }
  });
}

// ---- Basic, Scientific, Units, Money, Graph and Steps

const MODE_WORDS = { basic: 'Basic keys', scientific: 'Scientific keys', units: 'Unit conversion', money: 'Money', graph: 'Graph', steps: 'Show the work', programmer: 'Programmer', statistics: 'Statistics', dates: 'Dates' };

function drawMode() {
  const scientific = settings.mode === 'scientific';
  document.documentElement.dataset.calc = settings.mode;   // data-mode is the theme’s (light, dark, auto)
  $('mode').value = settings.mode;
  $('sci-keys').hidden = !scientific;
  $('units-bar').hidden = settings.mode !== 'units';
  if (!scientific) showFunctions(false);
  drawUnits();
  drawAngle();
  const money = settings.mode === 'money';
  $('money').hidden = !money;
  const graph = settings.mode === 'graph';
  $('graph').hidden = !graph;
  const steps = settings.mode === 'steps';
  $('steps').hidden = !steps;
  const programmer = settings.mode === 'programmer';
  $('programmer').hidden = !programmer;
  const statistics = settings.mode === 'statistics';
  $('statistics').hidden = !statistics;
  const dates = settings.mode === 'dates';
  $('dates').hidden = !dates;
  // On the money, graph and steps screens the same two buttons copy what belongs there.
  const [one, all, popOne, popAll] = money || programmer || statistics || dates ? ['Copy answer', 'Copy all', 'Answer', 'Everything']
    : graph ? ['Copy picture', 'Copy points', 'Picture', 'Formulas and points']
    : steps ? ['Copy answer', 'Copy steps', 'Answer', 'Every step']
    : ['Copy answer', 'Copy sum', 'Answer', 'Sum and answer'];
  $('copy-answer').textContent = one;
  $('copy-sum').textContent = all;
  $('pop-answer').textContent = popOne;
  $('pop-sum').textContent = popAll;
  if (money) moneyView.draw();
  if (graph) graphView?.show();
  if (steps) stepsView?.show();
  if (programmer) programmerView?.show();
  if (statistics) statisticsView?.show();
  if (dates) datesView?.show();
}

/** Where typing goes: the sum, or on the money screen its first box. */
const focusMain = () => ({ money: moneyView, graph: graphView, steps: stepsView, programmer: programmerView, statistics: statisticsView, dates: datesView }[settings.mode] || input).focus();

function setMode(mode) {
  settings.mode = MODES.includes(mode) ? mode : 'basic';
  saveSettings();
  drawMode();
  // What is on screen may be read differently on another screen.
  if (result) { forget(); work(); }
  announce(MODE_WORDS[settings.mode]);
}

/** In a narrow window the scientific keys take the basic keys' place while asked for. */
function showFunctions(open) {
  $('pads').classList.toggle('functions', open);
  $('functions-toggle').setAttribute('aria-expanded', String(open));
}

function drawAngle() {
  const rad = settings.angle === 'rad';
  const key = $('key-angle');
  key.textContent = rad ? 'RAD' : 'DEG';
  key.setAttribute('aria-label', rad ? 'Angles are in radians. Use degrees' : 'Angles are in degrees. Use radians');
  $('angle').textContent = settings.mode === 'scientific' ? (rad ? 'RAD' : 'DEG') : '';
}

function swapAngle() {
  settings.angle = settings.angle === 'rad' ? 'deg' : 'rad';
  saveSettings();
  drawAngle();
  if (result) { result = null; work(); }
  announce(settings.angle === 'rad' ? 'Radians' : 'Degrees');
}

const ACTIONS = {
  angle: swapAngle,
  clear: () => {
    const empty = !input.value;
    setSum('');
    (empty ? sayNothingDone : announce)('Cleared');
  },
  back: backspace,
  sign: plusMinus,
  equals,
  'm-add': () => addToMemory(1),
  'm-sub': () => addToMemory(-1),
  mr: () => {
    if (!memory) { sayNothingDone('Memory is empty'); return; }
    insert(Calc.literal(memory.value, how, memory.approx));
    announce(`Memory recalled. Sum: ${inWords(input.value)}`);
  },
  mc: () => { memory = null; drawMemory(); sayNothingDone('Memory cleared'); },
};

// ---- Copy: what was shown, to the last digit

async function copy(whole) {
  if (settings.mode === 'graph') { copyGraph(whole); return; }
  if (settings.mode === 'steps') { copySteps(whole); return; }
  if (settings.mode === 'programmer') { copyPage(programmerView, whole); return; }
  if (settings.mode === 'statistics') { copyPage(statisticsView, whole); return; }
  if (settings.mode === 'dates') { copyPage(datesView, whole); return; }
  const money = settings.mode === 'money';
  let text = money ? moneyView.copyText(whole) : null;
  if (!money && result) {
    const f = shown(result, approx);
    const answer = `${f.text}${tail(unit)}`;
    text = whole ? `${worked} ${f.exact ? '=' : '≈'} ${answer}` : answer;
  }
  if (text === null) { say('There is no answer to copy yet.'); return; }
  try {
    await window.calc.copy(text);
    say(money ? (whole ? 'Copied everything.' : 'Copied the figure.') : whole ? 'Copied the sum and its answer.' : 'Copied the answer.');
  } catch (err) {
    failed('It could not be copied')(err);
  }
}

/** On the graph screen: the picture, or with `whole` the formulas and the points as text. */
async function copyGraph(whole) {
  const got = whole ? graphView.copyText() : graphView.picture();
  if (!got) { say('There is no curve to copy yet.'); return; }
  try {
    if (whole) await window.calc.copy(got);
    else await window.calc.copyPicture(got);
    say(whole ? 'Copied the formulas and points.' : 'Copied the picture.');
  } catch (err) {
    failed('It could not be copied')(err);
  }
}

async function copyPage(view, whole) {
  const text = view.copyText(whole);
  if (text === null) { say('There is no answer to copy yet.'); return; }
  try {
    await window.calc.copy(text);
    say(whole ? 'Copied everything.' : 'Copied the figure.');
  } catch (err) {
    failed('It could not be copied')(err);
  }
}

async function copySteps(whole) {
  const text = stepsView.copyText(whole);
  if (text === null) { say('There is no answer to copy yet.'); return; }
  try {
    await window.calc.copy(text);
    say(whole ? 'Copied every step.' : 'Copied the answer.');
  } catch (err) {
    failed('It could not be copied')(err);
  }
}

// ---- History

function drawHistory() {
  $('history-list').replaceChildren(...sums.map((entry) => {
    const { sum, angle } = readKept(entry);
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'history-item';
    const written = Calc.restyle(sum, Calc.CANONICAL, how);
    const got = Calc.evaluate(sum, Calc.CANONICAL, { angle });
    const f = got.ok && shown(got.value, got.approx);
    const answer = !got.ok ? got.error : `${f.exact ? `= ${f.text}` : f.line}${tail(got.unit)}`;
    for (const [cls, text] of [['h-sum', angle === 'rad' ? `${written}  (radians)` : written], ['h-answer', answer]]) {
      const span = document.createElement('span');
      span.className = cls;
      span.textContent = text;
      button.append(span);
    }
    if (got.ok) button.setAttribute('aria-label', sentence(written, got.value, got.approx, got.unit));
    button.addEventListener('click', () => {
      if (Calc.usesAngle(sum) && settings.angle !== angle) swapAngle();
      setSum(written);
      if (work()) announce(sentence(written, result, approx, unit));
      fresh = true;
      if (narrow.matches) showHistory(false);
      input.focus();
    });
    li.append(button);
    return li;
  }));
  $('history-keep').checked = settings.keepHistory;
  $('history-note').textContent = !settings.keepHistory
    ? `History is off: new sums are not saved.${sums.length ? ' These stay until you clear them.' : ''}`
    : sums.length ? '' : 'No sums yet.';
}

function showHistory(open) {
  $('history').hidden = !open;
  $('history-toggle').setAttribute('aria-expanded', String(open));
  drawHistoryWidth();
}

// ---- How wide History is: dragged, or the arrow keys, on the line beside it. The style holds it within what fits.

function drawHistoryWidth() {
  const root = document.documentElement.style;
  if (settings.historyWidth) root.setProperty('--history-width', `${settings.historyWidth}px`);
  else root.removeProperty('--history-width');
  const grip = $('history-grip');
  if (!$('history').hidden) grip.setAttribute('aria-valuenow', String(Math.round($('history').getBoundingClientRect().width)));
}

function setHistoryWidth(px) {
  settings.historyWidth = Math.round(Math.min(Math.max(px, 0), 4000)) || 0;
  drawHistoryWidth();
  settings.historyWidth = Number($('history-grip').getAttribute('aria-valuenow'));      // what fitted is what is kept
  drawHistoryWidth();
}

function gripHistory() {
  const grip = $('history-grip');
  const width = () => $('history').getBoundingClientRect().width;
  let from = null;
  grip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    from = { x: event.clientX, width: width() };
    grip.setPointerCapture(event.pointerId);
    grip.classList.add('dragging');
  });
  grip.addEventListener('pointermove', (event) => { if (from) setHistoryWidth(Math.max(from.width + from.x - event.clientX, 1)); });
  for (const type of ['pointerup', 'pointercancel']) grip.addEventListener(type, () => {
    if (!from) return;
    from = null;
    grip.classList.remove('dragging');
    saveSettings();
  });
  grip.addEventListener('keydown', (event) => {
    const to = { ArrowLeft: width() + 20, ArrowRight: width() - 20, Home: 1, End: 4000 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setHistoryWidth(to);
    saveSettings();
  });
  grip.addEventListener('dblclick', () => { setHistoryWidth(0); saveSettings(); });
  window.addEventListener('resize', drawHistoryWidth);
}

// ---- The keyboard

function onKey(event) {
  if (document.querySelector('dialog[open], #copy-pop:popover-open')) return;      // Escape closes the pop-up, not the sum
  const { key } = event;
  const command = event.ctrlKey || event.metaKey;
  const on = event.target;
  if (PAGES.includes(settings.mode)) {      // the sum's keys mean nothing here: only copying is the app's, the rest is the box's
    const chosen = on.selectionStart !== on.selectionEnd || String(getSelection()) !== '';
    if (command && !event.altKey && key.toLowerCase() === 'c' && (event.shiftKey || !chosen)) { event.preventDefault(); copy(event.shiftKey); }
    return;
  }
  if (command && !event.altKey) {
    const memoryKey = event.ctrlKey && !event.shiftKey && { p: 'm-add', q: 'm-sub', r: 'mr', l: 'mc' }[key.toLowerCase()];
    if (memoryKey) {
      event.preventDefault();
      ACTIONS[memoryKey]();
    } else if (key.toLowerCase() === 'c' && (event.shiftKey || (input.selectionStart === input.selectionEnd && String(getSelection()) === ''))) {
      event.preventDefault();
      copy(event.shiftKey);
    }
    // Select all means the sum, not every word in the window.
    if (key.toLowerCase() === 'a' && !event.shiftKey && on !== input) {
      event.preventDefault();
      input.focus();
      input.select();
    }
    return;
  }
  if (key === 'Escape') {
    event.preventDefault();
    ACTIONS.clear();
    input.focus();
  } else if (event.code === 'NumpadDecimal' && (key === '.' || key === ',') && key !== how.decimal && (on === input || on === document.body)) {
    event.preventDefault();       // the number pad's mark is whichever one was chosen
    input.focus();
    insert(how.decimal);
  } else if (key === 'F9') {
    event.preventDefault();
    plusMinus();
  } else if ((key === 'Enter' && (on === input || on === document.body)) || key === '=') {
    event.preventDefault();
    equals();
  } else if (on !== input && on.tagName !== 'SELECT' && /^[\d.,+\-*/%()^!a-z]$/i.test(key)) {
    input.focus();                // typing with a button in focus still types into the sum
  }
}

// ---- Settings as a file

/** Said where it can be seen: in Preferences when that is open. */
function tell(text) {
  if ($('prefs').open) $('prefs-said').textContent = text;
  else say(text);
}

async function exportSettings() {
  try {
    const done = await window.calc.exportSettings(settings);
    if (done) tell(done.message);
  } catch (err) {
    tell(`The settings could not be exported: ${err.message}`);
  }
}

async function importSettings() {
  try {
    const got = await window.calc.importSettings();
    if (!got) return;
    if (got.settings) {
      settings = clean(got.settings, settings);
      constants = Calc.readConstants(settings.constants);
      saveSettings();
      apply();
    }
    tell(got.message);
  } catch (err) {
    tell(`The settings could not be imported: ${err.message}`);
  }
}

const drawTextSize = () => { document.documentElement.dataset.text = settings.largeText ? 'large' : 'normal'; };

/** Put every choice on screen. */
function apply() {
  for (const name of ['digits', 'decimal', 'thousands']) $(name).value = String(settings[name]);
  picker.update(choiceOf());
  $('large-text').checked = settings.largeText;
  $('update-check').checked = settings.updateCheck === true;
  drawTextSize();
  applyLook();
  restyle();
  drawMode();
  showHistory(settings.historyOpen && !narrow.matches);
}

// ---- Updates: the app looks for a newer version, and only after the person said yes (or asked by name)

let notice;          // the shared update card
let known = '';      // the newer version the updater told us of, if any
let kind = '';       // what it said about it: 'downloading', 'ready' (can restart into it) or 'available' (only told)

/** The Help dialog says it too, so the dot on the Help button leads somewhere. */
function drawUpdateLine() {
  $('help-update').hidden = !known;
  $('help-update-text').textContent = !known ? ''
    : kind === 'ready' ? `Version ${known} is ready to install.`
    : kind === 'downloading' ? `Version ${known} is available and is downloading.`
    : `Version ${known} is available.`;
  $('help-update-open').hidden = kind !== 'available';
  $('help-update-restart').hidden = kind !== 'ready';
}

/** The updater said something (on its own, or when asked): show what it means. */
function hearUpdate(status) {
  if (['available', 'ready', 'downloading'].includes(status?.state)) {
    known = status.version;
    kind = status.state;
    notice.update({ state: status.state, version: status.version });
  } else if (status?.state === 'current' || status?.state === 'idle') {
    known = '';
    kind = '';
    notice.update({ state: 'idle' });
  }
  drawUpdateLine();
}

/** Ask whether a newer version is out. `asked` is a person choosing Check now or Check for Updates: it is then said aloud. */
async function checkUpdates(asked) {
  let got;
  try { got = await window.calc.checkUpdate(asked); } catch { got = { state: 'error' }; }
  hearUpdate(got);
  if (!asked) return;
  if (got.state === 'ready') tell(`Version ${got.version} is ready to install. Choose Restart to update.`);
  else if (got.state === 'downloading') tell(`Version ${got.version} is available. It is downloading now.`);
  else if (got.state === 'available') tell(`Version ${got.version} is available.`);
  else if (got.state === 'current') tell('This is the newest version.');
  else if (got.state === 'unsupported') tell(got.message);
  else tell('Could not look for new versions just now. Nothing was changed. Try again later.');
}

const openDownloadPage = () => window.calc.openDownloadPage(known).then((opened) => { if (!opened) tell('The download page could not be opened.'); }, () => tell('The download page could not be opened.'));
const restartToUpdate = () => window.calc.installUpdate().catch(() => tell('The app could not restart to update just now.'));

/** The first-time question. Yes and No are saved and not asked again; Ask me next time is not saved. */
function askAboutUpdates() {
  const answer = (value) => {
    $('update-ask').close();
    input.focus();
    if (value === null) return;
    settings.updateCheck = value;
    $('update-check').checked = value;
    // Saved first: the app reads the setting from its file when the page asks for the check.
    saveSettings().then(() => { if (value) checkUpdates(false); });
  };
  $('update-yes').addEventListener('click', () => answer(true));
  $('update-no').addEventListener('click', () => answer(false));
  $('update-later').addEventListener('click', () => answer(null));
  show('update-ask');
}

// ---- What's new: once after an update, the notes of the versions since the one last shown; again whenever asked

let whatsNew;             // the shared window (core/whats-new)

/** Returns whether the window opened. Asked for by name, it opens even with nothing to show, and says so. */
async function openWhatsNew(asked) {
  let notes = null;
  try { notes = await window.calc.whatsNew(asked); } catch { /* nothing to show */ }
  if (!notes && !asked) return false;
  for (const open of document.querySelectorAll('dialog[open]')) open.close();
  whatsNew.show({ heading: `What’s new in RT Calculator${notes ? ` ${notes.version}` : ''}`, entries: notes?.entries ?? [] });
  return true;
}

function wireWhatsNew() {
  whatsNew = window.RTWhatsNew.create({
    openOnline: () => window.calc.openChangelog(),
    // Its buttons are the app's buttons, and it closes on a click outside like the other windows here.
    onBuilt: (dialog) => {
      for (const button of dialog.querySelectorAll('button')) button.classList.add('tb-btn');
      closeOnOutsideClick(dialog);
    },
  });
  $('help-whats-new').addEventListener('click', () => openWhatsNew(true));
}

// ---- Dialogs and the menu bar

/** Open one dialog at its top, closing any other. Preferences opens on the section it was last on. */
function show(id) {
  for (const open of document.querySelectorAll('dialog[open]')) open.close();
  $('prefs-said').textContent = '';
  $('prefs-discard').hidden = true;
  $('about-said').textContent = '';
  $(id).showModal();
  $(id).scrollTop = 0;
  if (id === 'help') { $('help-search').value = ''; searchHelp(); showTopic('home'); }
  if (id === 'prefs') showSection(prefsSection, true);
}

// ---- Preferences: sections, all the same height, closed by a click outside (Help too)

const SECTIONS = ['appearance', 'numbers', 'constants', 'updates', 'file'];
let prefsSection = SECTIONS[0];

function showSection(name, focus = false) {
  prefsSection = SECTIONS.includes(name) ? name : SECTIONS[0];
  for (const id of SECTIONS) {
    const on = id === prefsSection;
    const tab = $(`prefs-tab-${id}`);
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;       // one stop in the list; the arrow keys move within it
    $(`prefs-pane-${id}`).hidden = !on;
    if (on && focus) tab.focus();
  }
  $('prefs-panes').scrollTop = 0;
}

/** The arrow keys move through the sections (up and down in a column, left and right in a row), as in any tab list. */
function onSectionKey(event) {
  const at = SECTIONS.indexOf(prefsSection);
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: -at, End: SECTIONS.length - 1 - at }[event.key];
  if (step === undefined) return;
  event.preventDefault();
  showSection(SECTIONS[(at + step + SECTIONS.length) % SECTIONS.length], true);
}

// ---- The Help Center: named topics, one page at a time, and a search over all of them

const topicTabs = () => [...$('help-nav').children];
const topicIds = () => topicTabs().map((tab) => tab.id.slice('help-tab-'.length));
let topic = 'home';

function showTopic(name, focus = false) {
  topic = topicIds().includes(name) ? name : 'home';
  for (const id of topicIds()) {
    const on = id === topic;
    const tab = $(`help-tab-${id}`);
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    $(`help-pane-${id}`).hidden = !on;
    if (on && focus) tab.focus();
  }
  $('help-topic').value = topic;
  $('help-page').scrollTop = 0;
}

/** Only the topics that mention what was typed stay listed, and the first of them is shown. */
function searchHelp() {
  const wanted = $('help-search').value.trim().toLowerCase();
  const found = topicIds().filter((id) => !wanted || $(`help-pane-${id}`).textContent.toLowerCase().includes(wanted));
  for (const id of topicIds()) {
    $(`help-tab-${id}`).hidden = !found.includes(id);
    $('help-topic').querySelector(`[value="${id}"]`).hidden = !found.includes(id);
  }
  $('help-none').hidden = found.length > 0;
  if (!found.length) { for (const id of topicIds()) $(`help-pane-${id}`).hidden = true; return; }
  showTopic(wanted && !found.includes(topic) ? found[0] : topic);
}

function onTopicKey(event) {
  const ids = topicIds().filter((id) => !$(`help-tab-${id}`).hidden);
  const at = Math.max(ids.indexOf(topic), 0);
  const step = { ArrowDown: 1, ArrowUp: -1, Home: -at, End: ids.length - 1 - at }[event.key];
  if (step === undefined || !ids.length) return;
  event.preventDefault();
  showTopic(ids[(at + step + ids.length) % ids.length], true);
}

function wireHelp() {
  for (const tab of topicTabs()) tab.addEventListener('click', () => showTopic(tab.id.slice('help-tab-'.length)));
  $('help-nav').addEventListener('keydown', onTopicKey);
  $('help-topic').addEventListener('change', () => showTopic($('help-topic').value));
  $('help-search').addEventListener('input', searchHelp);
  for (const link of document.querySelectorAll('#help [data-go]')) link.addEventListener('click', () => showTopic(link.dataset.go, true));
}

/** A click outside the box closes the dialog, when the press began outside too (a drag that ends there does not). */
function closeOnOutsideClick(dialog, shut = () => dialog.close()) {
  const outside = (event) => {
    const box = dialog.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (event) => { pressedOutside = outside(event); });
  dialog.addEventListener('click', (event) => {
    const close = pressedOutside && event.detail > 0 && outside(event);      // detail 0: the keyboard, which has no place
    pressedOutside = false;
    if (close) shut();
  });
}

/** The person chose a theme, a look, Crystal's blue version or a typeface (in the picker, or from the View menu). */
function choose(choice) {
  Object.assign(settings, choice);
  if (settings.look !== 'crystal') settings.crystal = false;
  Object.assign(settings, colours(settings, settings));     // the colour's version that goes with light, dark or auto
  saveSettings();
  applyLook();
  picker.update(choiceOf());
}

/** A menu command. Theme and Look go through the same picker as in Preferences. */
function onMenu(command, value) {
  if (command === 'look') choose({ look: value });
  else if (command === 'theme-mode') choose({ themeMode: value });
  else if (command === 'theme-family') choose({ theme: lists.themes.families.find((f) => f.id === value)?.light ?? settings.theme });
  else if (command === 'preferences') show('prefs');
  else if (command === 'help') show('help');
  else if (command === 'about') show('about');
  else if (command === 'history') $('history-toggle').click();
  else if (command === 'large-text') $('large-text').click();
  else if (command === 'mode') setMode(value);
  else if (command === 'update-now') checkUpdates(true);
  else if (command === 'whats-new') openWhatsNew(true);
  else if (['history-clear', 'copy-answer', 'copy-sum', 'settings-import', 'settings-export'].includes(command)) $(command).click();
}

// ---- Start

async function start() {
  const [loaded, saved] = await Promise.all([window.calc.appearance(), window.calc.load()]);
  lists = loaded;
  const list = lists.themes;
  lookIds = lists.looks.looks.map((l) => l.id);
  // The fonts a person added are put back before the first screen. One that no longer loads is skipped, not an error.
  userFonts = createUserFonts({ storage: window.reconFonts });
  await userFonts.loadAll().catch(() => {});
  for (const n of DIGITS) $('digits').append(new Option(String(n), String(n)));

  const was = saved.settings;
  const first = {      // a theme name nobody knows falls back to the default; no name at all means Auto
    theme: DEFAULT_THEME, themeMode: was.theme ? 'dark' : 'auto', look: 'solid', crystal: false, font: 'theme', digits: 10, decimal: 'point', thousands: 'none', keepHistory: true, historyOpen: true, largeText: false, mode: 'basic', angle: 'deg', graphAngle: 'rad', historyWidth: 0, currencyRates: false,
    unitFrom: 'km', unitTo: 'mi', constants: [], rounding: 'half-up',
  };
  settings = clean(was, first);
  constants = Calc.readConstants(settings.constants);
  sums = saved.history;
  saveSettings();
  picker = mountPicker($('appearance-picker'), {
    themes: lists.themes, looks: lists.looks, fonts: lists.fonts, userFonts,
    choice: choiceOf(),
    onChange: (choice) => choose({ theme: choice.theme, themeMode: choice.mode, look: choice.look, crystal: choice.crystal, font: choice.font }),
  });

  $('version').textContent = `Version ${saved.version}`;
  $('about-version').textContent = `RT Calculator ${saved.version}`;
  wireUnits();
  wireConstants();
  wireWhatsNew();
  moneyView = createMoneyView({
    how: () => how,
    constants: () => constants,
    rounding: () => settings.rounding,
    onRounding: (rule) => { settings.rounding = rule; saveSettings(); },
    ratesOn: () => settings.currencyRates === true,
    setRates: (on) => { settings.currencyRates = on; return saveSettings(); },      // saved first: the app reads it from the file before asking the bank
    onChange: keepSession,
    say,
  });
  graphView = createGraphView({
    how: () => how,
    constants: () => constants,
    angle: () => settings.graphAngle,
    onAngle: (choice) => { settings.graphAngle = choice === 'deg' ? 'deg' : 'rad'; saveSettings(); },
    onChange: keepSession,
    say,
  });
  stepsView = createStepsView({ how: () => how, constants: () => constants, onChange: keepSession });
  programmerView = createProgrammerView({ onChange: keepSession });
  statisticsView = createStatisticsView({ how: () => how, onChange: keepSession });
  datesView = createDatesView({ onChange: keepSession });
  showSection(prefsSection);
  apply();
  for (const name of ['decimal', 'thousands']) {
    $(name).addEventListener('change', () => { settings[name] = $(name).value; saveSettings(); restyle(); });
  }
  $('large-text').addEventListener('change', () => { settings.largeText = $('large-text').checked; saveSettings(); drawTextSize(); });
  $('settings-export').addEventListener('click', exportSettings);
  $('settings-import').addEventListener('click', () => importSettings());

  followSystem(() => applyLook());      // Auto follows the system while the app is open
  const gone = replacedTheme(was.theme, lists.themes);
  if (gone) {
    $('theme-note-text').textContent = `Your colour theme was replaced by ${gone.family.label}. You can change it under Theme.`;
    $('theme-note').hidden = false;
  }
  $('theme-note-close').addEventListener('click', () => { $('theme-note').hidden = true; });
  $('digits').addEventListener('change', () => {
    settings.digits = Number($('digits').value);
    saveSettings();
    if (result) showAnswer();
    drawMemory();
    drawHistory();
  });

  // The mouse leaves the caret where it is; Tab still reaches every key.
  $('pads').addEventListener('mousedown', (event) => event.preventDefault());
  // Chosen with the mouse, the sum gets the keyboard back, so Enter still works it out. By keyboard, the list keeps it.
  let byMouse = false;
  $('mode').addEventListener('pointerdown', () => { byMouse = true; });
  $('mode').addEventListener('keydown', () => { byMouse = false; });
  $('mode').addEventListener('change', () => {
    setMode($('mode').value);
    if (byMouse) focusMain();
  });
  $('theme-open').addEventListener('click', () => { showSection('appearance'); show('prefs'); });
  $('functions-toggle').addEventListener('click', () => showFunctions(!$('pads').classList.contains('functions')));
  for (const key of document.querySelectorAll('.key')) {
    key.addEventListener('click', () => {
      if (key.dataset.act) { ACTIONS[key.dataset.act](); return; }
      insert(key.dataset.insert);
      announce(inWords(key.dataset.insert));
      if (key.closest('#sci-keys')) showFunctions(false);      // back to the digits, where the keys are folded
    });
  }
  // Typing or pasting straight after = starts again, or carries on from the answer.
  input.addEventListener('beforeinput', (event) => {
    if (!fresh) return;
    if (event.inputType === 'insertText' && event.data?.trim()) begin(event.data);
    else if (event.inputType === 'insertFromPaste' || event.inputType === 'insertFromDrop') setSum('');
  });
  input.addEventListener('input', () => { forget(); keepSession(); });
  input.addEventListener('mousedown', () => { fresh = false; });
  input.addEventListener('keydown', (event) => { if (/^(Arrow|Home|End)/.test(event.key)) fresh = false; });
  document.addEventListener('keydown', onKey);

  $('copy-answer').addEventListener('click', () => copy(false));
  $('copy-sum').addEventListener('click', () => copy(true));
  for (const [id, whole] of [['pop-answer', false], ['pop-sum', true]]) $(id).addEventListener('click', () => { $('copy-pop').hidePopover(); copy(whole); });
  gripHistory();
  $('history-toggle').addEventListener('click', () => {
    const open = $('history').hidden;
    showHistory(open);
    if (!narrow.matches) { settings.historyOpen = open; saveSettings(); }
  });
  $('history-keep').addEventListener('change', () => { settings.keepHistory = $('history-keep').checked; saveSettings(); drawHistory(); });
  $('history-clear').addEventListener('click', () => {
    if (!sums.length) { $('history-note').textContent = 'There is nothing to clear.'; return; }
    sums = [];
    saveHistory();
    drawHistory();
  });
  // A window made narrow keeps the keys: History steps aside, and comes back with the room.
  narrow.addEventListener('change', () => showHistory(settings.historyOpen && !narrow.matches));
  $('help-open').addEventListener('click', () => show('help'));
  wireHelp();
  $('prefs-close').addEventListener('click', closePrefs);
  for (const id of SECTIONS) $(`prefs-tab-${id}`).addEventListener('click', () => showSection(id));
  $('prefs-nav').addEventListener('keydown', onSectionKey);
  closeOnOutsideClick($('prefs'), closePrefs);
  closeOnOutsideClick($('help'));
  closeOnOutsideClick($('about'));
  $('about-close').addEventListener('click', () => $('about').close());
  $('about-support').addEventListener('click', async () => {
    if (!await window.calc.openSupport()) $('about-said').textContent = 'Your browser could not be opened. The address is patreon.com/ReconTowersSoftware.';
  });
  restoreSession(saved.session);
  window.calc.onMenu(onMenu);
  $('help-close').addEventListener('click', () => $('help').close());

  // Updates. The card is the shared one: "ready" offers Restart to update (an installed Windows app or a Linux AppImage
  // downloads the update itself), "available" offers the download page (every other copy is only told). The dot, while the
  // person has said Later, is on the Help button.
  notice = window.RTUpdate.createUpdateNotice({ onRestart: restartToUpdate, onDownload: openDownloadPage, dotTarget: '#help-open' });
  $('help-update-open').addEventListener('click', openDownloadPage);
  $('help-update-restart').addEventListener('click', restartToUpdate);
  window.calc.onUpdate(hearUpdate);
  window.calc.updateState().then(hearUpdate, () => {});
  $('update-check').addEventListener('change', () => {
    settings.updateCheck = $('update-check').checked;
    saveSettings().then(() => { if (settings.updateCheck) checkUpdates(false); });
  });
  $('update-now').addEventListener('click', () => checkUpdates(true));

  focusMain();
  document.documentElement.dataset.ready = '1';
  // With the switch on, the app checks on its own a few seconds after it starts, and every six hours.
  const ask = () => { if (settings.updateCheck === undefined) askAboutUpdates(); };
  // After an update the notes come first, and the question (if it was never answered) when they are closed.
  openWhatsNew(false).then((opened) => {
    if (opened) $('whatsNew').addEventListener('close', ask, { once: true });
    else ask();
  });
}

start().catch((err) => { document.body.textContent = `RT Calculator could not start: ${err.message}`; });
