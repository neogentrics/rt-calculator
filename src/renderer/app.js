// The screens: the keys and the keyboard, the answer, memory, history, copy, and the shared look.
// All arithmetic is engine.js; nothing here works with a float. One rule above the rest: the answer on screen always
// belongs to the sum on screen, so any change to the sum takes the old answer away.
// From recon-theme's docs/adopting.md: no theme id is written here; "Auto" is this app's own first choice; a saved
// name moves once (the marker below), never on every start.
import { mountPicker, applyChoice } from './shared/theme/picker.js';
import { createUserFonts } from './shared/theme/fonts-user.js';

const MOVED = 4;           // recon-theme 0.4: the saved names were moved at this release
const DEFAULT_THEME = 'dark';
const DIGITS = [2, 4, 6, 8, 10, 12, 16, 20, 30, 50];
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
let memory = null;         // an exact value, or null when memory is empty; forgotten when the app closes
let result = null;         // the exact value of the sum on screen, once worked out
let fresh = false;         // just after =: a digit starts a new sum, a sign carries on from the answer
let worked = '';           // the sum `result` belongs to

function resolveTheme(saved, list) {
  if (saved === 'auto') return 'auto';
  const found = list.themes.find((t) => t.id === saved || t.aliases.includes(saved));
  return found ? found.id : DEFAULT_THEME;     // an unknown name falls back, never a blank page
}

function applyLook(list) {
  const root = document.documentElement;
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const id = settings.theme === 'auto' ? list.themes.find((t) => t.tone === (dark ? 'dark' : 'light')).id : settings.theme;
  const theme = list.themes.find((t) => t.id === id);
  // applyChoice sets the theme, tone, finish, Crystal's blue version and the typeface. High Contrast takes no finish.
  applyChoice(root, { theme: theme.id, look: theme.flat ? 'solid' : settings.look, crystal: settings.crystal, font: settings.font }, lists, userFonts);
}

/** Each choice from `raw` that makes sense, and otherwise the one in `current`. Used for the saved file and imports. */
function clean(raw, current, list) {
  const one = (value, allowed, otherwise) => (allowed.includes(value) ? value : otherwise);
  const flag = (value, otherwise) => (typeof value === 'boolean' ? value : otherwise);
  const named = raw.theme === 'auto' || list.themes.some((t) => t.id === raw.theme || t.aliases.includes(raw.theme));
  return {
    // The saved name goes through the one function; the marker is saved, so a later release never switches a person back.
    theme: named ? resolveTheme(raw.theme, list) : current.theme,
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
    // Not in the settings file (src/main/settings-file.js): the answer belongs to this computer. Missing means not asked yet.
    updateCheck: flag(raw.updateCheck, current.updateCheck),
  };
}

const failed = (what) => (err) => say(`${what}: ${err.message}`);
const saveSettings = () => window.calc.saveSettings(settings).catch(failed('Your settings could not be saved'));
const saveHistory = () => window.calc.saveHistory(sums).catch(failed('Your history could not be saved'));

let saidTimer;
function say(text) {
  clearTimeout(saidTimer);
  $('said').textContent = text;
  saidTimer = setTimeout(() => { $('said').textContent = ''; }, 4000);
}

// ---- What a screen reader is told

let speakTimer;
/** Emptied first, so that the same words said twice are heard twice. */
function announce(text) {
  clearTimeout(speakTimer);
  $('spoken').textContent = '';
  speakTimer = setTimeout(() => { $('spoken').textContent = text; }, 50);
}

const inWords = (text) => Speech.spoken(text, how.decimal);
const valueInWords = (f) => (f.text.length > 100 ? `a number of ${f.text.length} characters` : inWords(f.text));

/** "1 divided by 4 equals 0.25" */
function sentence(sum, value) {
  const f = shown(value);
  return `${sum.length > 200 ? 'The answer' : inWords(sum)} ${f.exact ? 'equals' : 'is about'} ${valueInWords(f)}`;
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
}

// ---- The display

/** How a value is shown: "0.3", or "≈ 0.3333333333" when it had to be rounded. */
function shown(value) {
  const f = Calc.format(value, settings.digits, how);
  return { ...f, line: f.exact ? f.text : `≈ ${f.text}` };
}

function about(f) {
  if (f.exact) return '';
  if (!f.fraction || f.fraction.length > 60) return 'Rounded.';
  return f.repeating ? `Rounded. Exactly ${f.fraction} = ${f.repeating}, where the part in brackets repeats.` : `Rounded. Exactly ${f.fraction}.`;
}

function showAnswer() {
  const f = shown(result);
  $('answer').className = f.line.length > 20 ? 'long' : '';
  $('answer').textContent = f.line;
  $('detail').textContent = about(f);
}

function forget() {
  result = null;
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
}

/** Work out the sum on screen. Returns whether there is an answer. */
function work() {
  if (result) return true;
  if (!input.value.trim()) return false;
  const got = Calc.evaluate(input.value, how);
  if (!got.ok) {
    forget();
    $('answer').className = 'error';
    $('answer').textContent = got.error;
    announce(got.error);
    return false;
  }
  result = got.value;
  worked = input.value.trim().replace(/\s*=$/, '');
  showAnswer();
  return true;
}

function equals() {
  if (!work()) return;
  fresh = true;
  announce(sentence(worked, result));
  const kept = Calc.restyle(worked, how, Calc.CANONICAL);      // saved one way, whatever is chosen
  if (settings.keepHistory && sums[0] !== kept) {
    sums = [kept, ...sums].slice(0, MAX_SUMS);
    saveHistory();
    drawHistory();
  }
}

// ---- The keys

const CARRIES_ON = /^\s*([+\-−*×·/÷xX%]|of)/;     // after =, these work on the answer

/** Before something is put into the sum just after =: start again, or start from the answer. */
function begin(text) {
  if (!fresh) return;
  setSum(CARRIES_ON.test(text) ? Calc.literal(result, how) : '');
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
    const sign = /( of | [+−×÷] |.)$/s.exec(input.value.slice(0, from));
    if (!sign) { announce('Nothing to delete'); return; }
    from -= sign[1].length;
  }
  const gone = input.value.slice(from, to);
  announce(`Deleted ${inWords(gone)}${gone === input.value ? '. The sum is empty' : ''}`);
  setSum(input.value.slice(0, from) + input.value.slice(to), from);
}

function plusMinus() {
  if (fresh) setSum(Calc.literal(result, how));
  setSum(Calc.toggleSign(input.value, how));
  announce(`Sum: ${inWords(input.value)}`);
}

function drawMemory() {
  const f = memory && shown(memory);
  $('memory').textContent = f ? `M ${f.exact ? '=' : '≈'} ${f.text}` : '';
}

function addToMemory(sign) {
  if (!work()) return;
  const value = sign > 0 ? result : result.neg();
  memory = memory ? memory.add(value) : value;
  drawMemory();
  fresh = true;
  const f = shown(memory);
  announce(`Memory is ${f.exact ? '' : 'about '}${valueInWords(f)}`);
}

const ACTIONS = {
  clear: () => { setSum(''); announce('Cleared'); },
  back: backspace,
  sign: plusMinus,
  equals,
  'm-add': () => addToMemory(1),
  'm-sub': () => addToMemory(-1),
  mr: () => {
    if (!memory) { announce('Memory is empty'); return; }
    insert(Calc.literal(memory, how));
    announce(`Memory recalled. Sum: ${inWords(input.value)}`);
  },
  mc: () => { memory = null; drawMemory(); announce('Memory cleared'); },
};

// ---- Copy: what was shown, to the last digit

async function copy(whole) {
  if (!result) { say('There is no answer to copy yet.'); return; }
  const f = shown(result);
  try {
    await window.calc.copy(whole ? `${worked} ${f.exact ? '=' : '≈'} ${f.text}` : f.text);
    say(whole ? 'Copied the sum and its answer.' : 'Copied the answer.');
  } catch (err) {
    failed('It could not be copied')(err);
  }
}

// ---- History

function line(sum) {
  const got = Calc.evaluate(sum, Calc.CANONICAL);
  if (!got.ok) return got.error;
  const f = shown(got.value);
  return f.exact ? `= ${f.text}` : f.line;
}

function drawHistory() {
  $('history-list').replaceChildren(...sums.map((sum) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'history-item';
    const written = Calc.restyle(sum, Calc.CANONICAL, how);
    for (const [cls, text] of [['h-sum', written], ['h-answer', line(sum)]]) {
      const span = document.createElement('span');
      span.className = cls;
      span.textContent = text;
      button.append(span);
    }
    const got = Calc.evaluate(sum, Calc.CANONICAL);
    if (got.ok) button.setAttribute('aria-label', sentence(written, got.value));
    button.addEventListener('click', () => {
      setSum(written);
      if (work()) announce(sentence(written, result));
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
}

// ---- The keyboard

function onKey(event) {
  if (document.querySelector('dialog[open]')) return;
  const { key } = event;
  const command = event.ctrlKey || event.metaKey;
  const on = event.target;
  if (command && !event.altKey) {
    const memoryKey = event.ctrlKey && !event.shiftKey && { p: 'm-add', q: 'm-sub', r: 'mr', l: 'mc' }[key.toLowerCase()];
    if (memoryKey) {
      event.preventDefault();
      ACTIONS[memoryKey]();
    } else if (key.toLowerCase() === 'c' && (event.shiftKey || (input.selectionStart === input.selectionEnd && String(getSelection()) === ''))) {
      event.preventDefault();
      copy(event.shiftKey);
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
  } else if (on !== input && on.tagName !== 'SELECT' && /^[\d.,+\-*/%()]$/.test(key)) {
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

async function importSettings(list) {
  try {
    const got = await window.calc.importSettings();
    if (!got) return;
    if (got.settings) {
      settings = clean(got.settings, settings, list);
      saveSettings();
      apply(list);
    }
    tell(got.message);
  } catch (err) {
    tell(`The settings could not be imported: ${err.message}`);
  }
}

const drawTextSize = () => { document.documentElement.dataset.text = settings.largeText ? 'large' : 'normal'; };

/** Put every choice on screen. */
function apply(list) {
  for (const name of ['digits', 'decimal', 'thousands']) $(name).value = String(settings[name]);
  picker.update({ theme: settings.theme, look: settings.look, crystal: settings.crystal, font: settings.font });
  $('large-text').checked = settings.largeText;
  $('update-check').checked = settings.updateCheck === true;
  drawTextSize();
  applyLook(list);
  restyle();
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

// ---- Dialogs and the menu bar

/** Open one dialog at its top, closing any other. Preferences opens on the section it was last on. */
function show(id) {
  for (const open of document.querySelectorAll('dialog[open]')) open.close();
  $('prefs-said').textContent = '';
  $(id).showModal();
  $(id).scrollTop = 0;
  if (id === 'prefs') showSection(prefsSection, true);
}

// ---- Preferences: sections, as tall as the one on show, closed by a click outside

const SECTIONS = ['appearance', 'numbers', 'updates', 'file'];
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

/** A click outside the box closes the dialog, when the press began outside too (a drag that ends there does not). */
function closeOnOutsideClick(dialog) {
  const outside = (event) => {
    const box = dialog.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (event) => { pressedOutside = outside(event); });
  dialog.addEventListener('click', (event) => {
    const close = pressedOutside && event.detail > 0 && outside(event);      // detail 0: the keyboard, which has no place
    pressedOutside = false;
    if (close) dialog.close();
  });
}

/** The person chose a theme, a look, Crystal's blue version or a typeface (in the picker, or from the View menu). */
function choose(choice) {
  Object.assign(settings, choice);
  if (settings.look !== 'crystal') settings.crystal = false;
  saveSettings();
  applyLook(lists.themes);
  picker.update({ theme: settings.theme, look: settings.look, crystal: settings.crystal, font: settings.font });
}

/** A menu command. Theme and Look go through the same picker as in Preferences. */
function onMenu(command, value) {
  if (command === 'theme' || command === 'look') choose({ [command]: value });
  else if (command === 'preferences') show('prefs');
  else if (command === 'help') show('help');
  else if (command === 'history') $('history-toggle').click();
  else if (command === 'large-text') $('large-text').click();
  else if (command === 'update-now') checkUpdates(true);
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
    theme: was.theme ? DEFAULT_THEME : 'auto', look: 'solid', crystal: false, font: 'theme', digits: 10, decimal: 'point', thousands: 'none', keepHistory: true, historyOpen: true, largeText: false,
  };
  settings = clean(was, first, list);
  sums = saved.history;
  saveSettings();
  picker = mountPicker($('appearance-picker'), {
    themes: lists.themes, looks: lists.looks, fonts: lists.fonts, userFonts,
    choice: { theme: settings.theme, look: settings.look, crystal: settings.crystal, font: settings.font },
    auto: { id: 'auto', label: 'Auto (system)' },        // this app's own first choice: follow the system
    onChange: (choice) => choose({ theme: choice.theme, look: choice.look, crystal: choice.crystal, font: choice.font }),
  });

  $('version').textContent = `Version ${saved.version}`;
  showSection(prefsSection);
  apply(list);
  for (const name of ['decimal', 'thousands']) {
    $(name).addEventListener('change', () => { settings[name] = $(name).value; saveSettings(); restyle(); });
  }
  $('large-text').addEventListener('change', () => { settings.largeText = $('large-text').checked; saveSettings(); drawTextSize(); });
  $('settings-export').addEventListener('click', exportSettings);
  $('settings-import').addEventListener('click', () => importSettings(list));

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyLook(list));
  $('digits').addEventListener('change', () => {
    settings.digits = Number($('digits').value);
    saveSettings();
    if (result) showAnswer();
    drawMemory();
    drawHistory();
  });

  // The mouse leaves the caret where it is; Tab still reaches every key.
  document.querySelector('.keys').addEventListener('mousedown', (event) => event.preventDefault());
  for (const key of document.querySelectorAll('.key')) {
    key.addEventListener('click', () => {
      if (key.dataset.act) { ACTIONS[key.dataset.act](); return; }
      insert(key.dataset.insert);
      announce(inWords(key.dataset.insert));
    });
  }
  // Typing or pasting straight after = starts again, or carries on from the answer.
  input.addEventListener('beforeinput', (event) => {
    if (!fresh) return;
    if (event.inputType === 'insertText' && event.data?.trim()) begin(event.data);
    else if (event.inputType === 'insertFromPaste' || event.inputType === 'insertFromDrop') setSum('');
  });
  input.addEventListener('input', forget);
  input.addEventListener('mousedown', () => { fresh = false; });
  input.addEventListener('keydown', (event) => { if (/^(Arrow|Home|End)/.test(event.key)) fresh = false; });
  document.addEventListener('keydown', onKey);

  $('copy-answer').addEventListener('click', () => copy(false));
  $('copy-sum').addEventListener('click', () => copy(true));
  $('history-toggle').addEventListener('click', () => {
    const open = $('history').hidden;
    showHistory(open);
    if (!narrow.matches) { settings.historyOpen = open; saveSettings(); }
  });
  $('history-keep').addEventListener('change', () => { settings.keepHistory = $('history-keep').checked; saveSettings(); drawHistory(); });
  $('history-clear').addEventListener('click', () => { sums = []; saveHistory(); drawHistory(); });
  $('help-open').addEventListener('click', () => show('help'));
  $('prefs-close').addEventListener('click', () => $('prefs').close());
  for (const id of SECTIONS) $(`prefs-tab-${id}`).addEventListener('click', () => showSection(id));
  $('prefs-nav').addEventListener('keydown', onSectionKey);
  closeOnOutsideClick($('prefs'));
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

  input.focus();
  document.documentElement.dataset.ready = '1';
  // With the switch on, the app checks on its own a few seconds after it starts, and every six hours.
  if (settings.updateCheck === undefined) askAboutUpdates();
}

start().catch((err) => { document.body.textContent = `RT Calculator could not start: ${err.message}`; });
