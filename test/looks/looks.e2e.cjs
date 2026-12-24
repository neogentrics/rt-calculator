'use strict';
// Can this app's own screens be read? Every theme in the shared list, in every look: the toolbar, the
// display, the keypad, the history list and the help. Text over a gradient can't be judged from the colours alone, so
// this hides the text, takes a picture, and tests each control's real text colour against the worst pixel behind its
// words. The measuring is recon-theme's (test/looks/looks.e2e.cjs at v0.5.0); what is measured is ours. Every text
// needs 4.7:1 or more (4.5 and a margin of 0.2), since fonts and layout move text on another system.
// It also checks that every control has a name, and that High Contrast stays flat.
//
//   npm run test:looks                       (on Linux without a screen: xvfb-run -a npm run test:looks)
//   LOOKS_THEMES=red,slate                   measure just those
//   LOOKS_SCREENS=graph,steps                measure just those screens (when nothing else has changed)
//   LOOKS_SHOTS=some/folder                  also save a picture of each theme and look
const { _electron: electron } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const LIST = JSON.parse(fs.readFileSync(path.join(root, 'src/renderer/shared/theme/themes.json'), 'utf8')).themes;
const ONLY = process.env.LOOKS_THEMES ? process.env.LOOKS_THEMES.split(',') : null;
const THEMES = LIST.filter((t) => !ONLY || ONLY.includes(t.id));
const SURFACES = JSON.parse(fs.readFileSync(path.join(root, 'src/renderer/shared/theme/looks.json'), 'utf8')).looks.map((l) => l.id);     // from looks.json: none is named here
const SOME = process.env.LOOKS_SCREENS ? process.env.LOOKS_SCREENS.split(',') : null;
const MARGIN = process.env.LOOKS_MARGIN === undefined ? 0.2 : Number(process.env.LOOKS_MARGIN);
const SHOTS = process.env.LOOKS_SHOTS;

// What's measured on each screen.
const SCREENS = {
  answer: {
    'toolbar buttons': '.toolbar button',
    'replaced colour message': '#theme-note-text, #theme-note-close',
    'the sum': '#sum', 'the answer': '#answer', 'about the answer': '#detail', 'memory': '#memory', 'said': '#said',
    'copy buttons': '#copy-answer, #copy-sum',
    'keys': '.key:not(.tb-primary)', 'equals': '.key.tb-primary',
    'history title': '.history h2', 'history switch': '.keep', 'history sums': '.h-sum', 'history answers': '.h-answer', 'history clear': '#history-clear',
  },
  scientific: { 'scientific keys': '#sci-keys .key', 'keys beside them': '.keys.basic .key', 'the calculator list': '#mode', 'degrees': '#angle' },
  units: { 'unit lists': '#units-bar select', 'unit words': '#units-bar label', 'swap units': '#unit-swap', 'the converted answer': '#answer' },
  start: { 'the placeholder': '#sum', 'nothing yet': '#history-note' },
  error: { 'an error in words': '#answer' },
  // Preferences, one screen for each section (the others are hidden while one is on show).
  about: { 'about heading': '#about h2', 'about words': '#about .about-body p:not(:empty):not(:has(button))', 'support and close': '#about button' },
  prefsAppearance: { 'preferences heading': '#prefs h2', 'preferences sections': '#prefs [role="tab"]', 'section heading': '#prefs-pane-appearance h3', 'picker headings': '#prefs-pane-appearance .rt-sec h3', 'picker group names': '#prefs-pane-appearance .rt-group', 'picker choices': '#prefs-pane-appearance .rt-name', 'picker notes': '#prefs-pane-appearance .rt-note, #prefs-pane-appearance .rt-blurb', 'preferences close': '#prefs-close' },
  prefsNumbers: { 'preferences sections': '#prefs [role="tab"]', 'section heading': '#prefs-pane-numbers h3', 'preferences labels': '#prefs-pane-numbers label', 'preferences boxes': '#prefs-pane-numbers select' },
  prefsFile: { 'preferences sections': '#prefs [role="tab"]', 'section heading': '#prefs-pane-file h3', 'section note': '#prefs-pane-file .hint', 'import settings': '#settings-import', 'export settings': '#settings-export' },
  prefsConstants: { 'preferences sections': '#prefs [role="tab"]', 'section heading': '#prefs-pane-constants h3', 'section note': '#prefs-pane-constants .hint', 'named numbers': '#constants-list span', 'remove': '#constants-list button', 'name and number': '#prefs-pane-constants label', 'name and number boxes': '#prefs-pane-constants input', 'add': '#constant-add', 'the question before closing': '#prefs-discard-text', 'its answers': '#prefs-discard button' },
  whatsNew: { 'notes heading': '#whatsNewTitle, #whatsNewIn', 'version': '#whatsNew h3', 'points': '.wn-points strong, .wn-points span', 'every change': '.wn-full li', 'notes buttons': '#whatsNew button' },
  money: { 'money labels': '.money-form label', 'money boxes': '#money-fields input, #money-fields select, #money-tool, #money-rounding', 'money results': '.money-line dt, .money-line dd', 'money said': '#money-said', 'money notes': '#money-notes p', 'money toolbar': '.toolbar button' },
  moneyTable: { 'table heading': '#money-table-title', 'table buttons': '#money-table-part button', 'table': '#money-table th, #money-table td' },
  moneyError: { 'money error': '#money-wait' },
  steps: { 'steps label': '.steps-label, #steps-hint', 'steps box': '#steps-input', 'steps examples': '#steps-examples button', 'steps method': '.steps-method label, #steps-method, #steps-task', 'steps answer': '#steps-title, #steps-answer .maths', 'steps lines': '#steps-list h3, #steps-list .why, #steps-list .maths', 'steps said': '#steps-said', 'steps toolbar': '.toolbar button' },
  moneyTax: { 'tax notice': '#money-about', 'tax boxes': '.money-fields label, .money-fields input, .money-fields select', 'tax figures': '.money-line dt, .money-line dd' },
  moneyTaxEnd: { 'tax saved': '#money-saved label, #money-saved input, #money-saved button', 'tax notes': '#money-notes p', 'tax table': '#money-table-title, #money-table th, #money-table td' },
  programmer: { 'programmer boxes': '#programmer label, #programmer input, #programmer select', 'programmer hint': '#programmer-hint', 'programmer figures': '#programmer-lines dt, #programmer-lines dd', 'programmer notes': '#programmer-notes p', 'programmer toolbar': '.toolbar button' },
  statistics: { 'statistics boxes': '#statistics label:not([hidden]), #statistics-input, #statistics-kind', 'statistics hint': '#statistics-hint', 'statistics figures': '#statistics-lines dt, #statistics-lines dd', 'statistics notes': '#statistics-notes p' },
  dates: { 'date boxes': '#dates label:not([hidden] *), #dates input:not([hidden] *), #dates select:not([hidden] *)', 'date hint': '#dates-hint', 'date figures': '#dates-lines dt, #dates-lines dd', 'date notes': '#dates-notes p' },
  moneyCurrency: { 'currency text': '#money-rates-text', 'currency buttons': '#money-rates button:not([hidden])', 'currency boxes': '.money-fields label, .money-fields input, .money-fields select', 'currency toolbar': '.toolbar button' },
  graph: { 'graph formulas': '.graph-curve label, .graph-curve input[type="text"]', 'graph headings and notes': '.graph-side h2, .graph-side .hint, .graph-angle label, .graph-angle select', 'graph points': '.graph-point', 'graph in words': '#graph-words p', 'graph error': '.graph-error:not(:empty)', 'graph buttons': '#graph .tb-btn', 'under the graph': '#graph-readout, #graph-said', 'graph toolbar': '.toolbar button' },
  help: { 'help headings': '#help h2, #help h3', 'help topics': '#help-nav button', 'help keys': '#help dt', 'help meanings': '#help dd' },
  // The end of Help is below the fold with some systems' fonts, so it is scrolled to and measured on its own.
  helpEnd: { 'help notes': '#help .hint', 'help links': '#help .help-link', 'help close': '#help-close' },
};

/** Put sample words on a screen, the way the app writes them. */
async function fill(screen) {
  const $ = (id) => document.getElementById(id);
  const error = screen === 'error';
  const sci = screen === 'scientific';
  const money = screen.startsWith('money');
  const graph = screen === 'graph';
  if (graph) {
    if ($('mode').value !== 'graph') { $('mode').value = 'graph'; $('mode').dispatchEvent(new Event('change')); }
    document.documentElement.dataset.calc = 'graph';
    if (document.querySelectorAll('#graph-curves li').length < 2) $('graph-add').click();
    for (const [id, value] of [['graph-formula-0', 'x^2 - 4'], ['graph-formula-1', 'x +']]) {
      $(id).value = value;
      $(id).dispatchEvent(new Event('input'));
    }
    await new Promise((done) => setTimeout(done, 400));
    $('graph-readout').textContent = 'Curve 1: (0, −4)';
    $('graph-said').textContent = 'Copied the picture.';
    document.activeElement?.blur();
    return;
  }
  if ($('mode').value === 'graph') { $('mode').value = 'basic'; $('mode').dispatchEvent(new Event('change')); }
  if (screen === 'steps') {
    $('mode').value = 'steps';
    $('mode').dispatchEvent(new Event('change'));
    document.documentElement.dataset.calc = 'steps';
    $('steps-input').value = 'x^2 - 5x + 6 = 0';
    $('steps-input').dispatchEvent(new Event('input'));
    await new Promise((done) => setTimeout(done, 700));
    $('steps-said').textContent = 'Copied the answer.';
    document.activeElement?.blur();
    return;
  }
  if ($('mode').value === 'steps') { $('mode').value = 'basic'; $('mode').dispatchEvent(new Event('change')); }
  if (screen === 'dates') {
    $('mode').value = 'dates';
    $('mode').dispatchEvent(new Event('change'));
    document.documentElement.dataset.calc = 'dates';
    for (const [id, value] of [['dates-from', '2026-12-23'], ['dates-to', '2027-12-31']]) {
      $(id).value = value;
      $(id).dispatchEvent(new Event('input'));
    }
    await new Promise((done) => setTimeout(done, 400));
    document.activeElement?.blur();
    return;
  }
  if ($('mode').value === 'dates') { $('mode').value = 'basic'; $('mode').dispatchEvent(new Event('change')); }
  if (screen === 'programmer' || screen === 'statistics') {
    $('mode').value = screen;
    $('mode').dispatchEvent(new Event('change'));
    document.documentElement.dataset.calc = screen;
    $(`${screen}-input`).value = screen === 'programmer' ? '0xFF / 2' : '2 4 4 4 5 5 7 9';
    $(`${screen}-input`).dispatchEvent(new Event('input'));
    await new Promise((done) => setTimeout(done, 400));
    document.activeElement?.blur();
    return;
  }
  if ($('mode').value === 'programmer' || $('mode').value === 'statistics') { $('mode').value = 'basic'; $('mode').dispatchEvent(new Event('change')); }
  if (money && $('mode').value !== 'money') { $('mode').value = 'money'; $('mode').dispatchEvent(new Event('change')); }
  if (!money && $('mode').value === 'money') { $('mode').value = 'basic'; $('mode').dispatchEvent(new Event('change')); }
  document.documentElement.dataset.calc = money ? 'money' : sci ? 'scientific' : screen === 'units' ? 'units' : 'basic';
  const moneyTool = screen === 'moneyCurrency' ? 'currency' : screen.startsWith('moneyTax') ? 'incometax' : 'loan';
  if (money && $('money-tool').value !== moneyTool) {
    $('money-tool').value = moneyTool;
    $('money-tool').dispatchEvent(new Event('change'));
  }
  if (screen.startsWith('moneyTax')) {
    $('money-wages').value = '75000';
    $('money-wages').dispatchEvent(new Event('input'));
    $('money-saved-name').value = 'My figures';
    $('money-said').textContent = 'Copied the figure.';
    for (const part of [$('money'), document.querySelector('.money-results')]) part.scrollTop = screen === 'moneyTaxEnd' ? part.scrollHeight : 0;
    document.activeElement?.blur();
    return;
  }
  if (screen === 'moneyCurrency') {
    $('money-said').textContent = 'Copied the figure.';
    $('money').scrollTop = 0;
    document.activeElement?.blur();
    return;
  }
  if (money) {
    for (const [id, value] of [['money-amount', screen === 'moneyError' ? 'x' : '200000'], ['money-rate', '6'], ['money-length', '2']]) {
      $(id).value = value;
      $(id).dispatchEvent(new Event('input'));
    }
    $('money-said').textContent = 'Copied the figure.';
    for (const part of [$('money'), document.querySelector('.money-results')]) part.scrollTop = screen === 'moneyTable' ? part.scrollHeight : 0;
    document.activeElement?.blur();
    return;
  }
  $('units-bar').hidden = screen !== 'units';
  $('theme-note').hidden = screen !== 'answer';
  $('theme-note-text').textContent = 'Your colour theme was replaced by Plum. You can change it under Theme.';
  const el = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text || '', className: className || '' });
  if (screen === 'prefsConstants') {
    const li = el('li');
    li.append(el('span', 'vat = 20%'), el('button', 'Remove', 'tb-btn'));
    $('constants-list').replaceChildren(li);
    $('constants-none').hidden = true;
    $('prefs-discard').hidden = false;
  }
  if (screen === 'whatsNew') {
    const points = el('ul', '', 'wn-points');
    const point = el('li');
    point.append(el('strong', 'Convert units.'), el('span', 'Type 5 km in miles.'));
    points.append(point);
    const full = el('div', '', 'wn-full wn-always');
    const changes = el('ul');
    changes.append(el('li', 'Added: unit conversion.'));
    full.append(changes);
    const section = el('section', '', 'wn-version');
    section.append(el('h3', 'Version 1.3.0'), points, full);
    $('whatsNewNotes').replaceChildren(section);
  }
  $('sci-keys').hidden = !sci;
  $('angle').textContent = sci ? 'DEG' : '';
  $('sum').value = screen === 'start' ? '' : error ? '1 ÷ 0' : '(12.5% of 80 + 3) ÷ 39';
  $('answer').textContent = screen === 'start' ? '' : error ? 'You can’t divide by zero.' : '≈ 0.3333333333';
  $('answer').className = error ? 'error' : '';
  $('detail').textContent = screen === 'answer' ? 'Rounded. Exactly 1/3 = 0.(3), where the part in brackets repeats.' : '';
  $('memory').textContent = screen === 'answer' ? 'M = 42.5' : '';
  $('said').textContent = screen === 'answer' ? 'Copied the answer.' : '';
  $('history-note').textContent = screen === 'start' ? 'No sums yet.' : '';
  const items = screen === 'start' ? [] : [['1 ÷ 3', '≈ 0.3333333333'], ['0.1 + 0.2', '= 0.3'], ['200 + 10%', '= 220']];
  $('history-list').replaceChildren(...items.map(([sum, answer]) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'history-item';
    for (const [cls, text] of [['h-sum', sum], ['h-answer', answer]]) {
      const span = document.createElement('span');
      span.className = cls;
      span.textContent = text;
      button.append(span);
    }
    li.append(button);
    return li;
  }));
  document.activeElement?.blur();
}

const step = async (name, fn) => { await fn(); console.log('ok -', name); };

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-looks-'));
  // These tests are about the calculator: the update question has been answered (No). test/update.e2e.cjs asks it.
  fs.writeFileSync(path.join(profile, 'settings.json'), '{"updateCheck": false}\n');
  // And this version's notes have been seen (test/app.e2e.cjs opens them).
  fs.writeFileSync(path.join(profile, 'seen.json'), JSON.stringify({ version: require('../../package.json').version.split('-')[0] }));
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ executablePath: require('electron'), args: [root, `--user-data-dir=${profile}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], env });
  const win = await app.firstWindow();
  await win.waitForSelector('html[data-ready="1"]');
  await win.setViewportSize({ width: 760, height: 720 });
  await win.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'none' });
  const cdp = await win.context().newCDPSession(win);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'no-preference' }, { name: 'prefers-contrast', value: 'no-preference' }] });

  async function look(theme, surface) {
    await win.evaluate(([t, s]) => Object.assign(document.documentElement.dataset, { theme: t.id, tone: t.tone, surface: t.flat ? 'solid' : s }), [theme, surface]);
  }
  const finish = (selector) => win.evaluate((q) => {
    const cs = getComputedStyle(document.querySelector(q));
    return (cs.getPropertyValue('--m-sheen-bar') + cs.getPropertyValue('--m-sheen-panel') + cs.getPropertyValue('--g-sheen') + cs.getPropertyValue('--c-facets') + ['neon', 'matte', 'retro', 'holographic', 'carbon'].map((n) => cs.getPropertyValue(`--${n}-finish`)).join('')).trim() !== '';
  }, selector);

  async function measure(groups) {
    const tagged = await win.evaluate((groups) => {
      document.querySelectorAll('[data-m]').forEach((e) => e.removeAttribute('data-m'));
      const out = {};
      let n = 0;
      for (const [name, selector] of Object.entries(groups)) {
        out[name] = 0;
        for (const el of document.querySelectorAll(selector)) {
          const r = el.getBoundingClientRect();
          if (el.disabled || r.width < 6 || r.height < 6 || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) continue;
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none') continue;
          // Not scrolled out of sight: something inside a scrolling box (a long dialog) that's past its edge is clipped, not
          // painted, and the window behind it is what a measurement would land on. It's measured when it's scrolled into view.
          let clipped = false;
          for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
            if (getComputedStyle(a).overflowY === 'visible') continue;
            const ar = a.getBoundingClientRect();     // what it clips to is inside its border, which isn't a surface the text sits on
            const top = ar.top + a.clientTop, left = ar.left + a.clientLeft;
            if (r.top < top - 0.5 || r.bottom > top + a.clientHeight + 0.5 || r.left < left - 0.5 || r.right > left + a.clientWidth + 0.5) { clipped = true; break; }
          }
          if (clipped) continue;
          el.setAttribute('data-m', `${name}|${n++}`);
          out[name]++;
        }
      }
      return out;
    }, groups);
    // Hide the text and the icons, so what's left under them is the surface itself. (A constructed sheet: the page's
    // security policy refuses an added <style>, which is as it should be.)
    await win.evaluate(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; }'
        + ' svg, svg * { stroke: transparent !important; fill: transparent !important; } ::placeholder { color: transparent !important; }');
      document.adoptedStyleSheets = [sheet];
    });
    await win.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const shot = (await win.screenshot()).toString('base64');
    const failures = await win.evaluate(async ([shot, margin]) => {
      document.adoptedStyleSheets = [];
      const bytes = Uint8Array.from(atob(shot), (c) => c.charCodeAt(0));     // not fetch(): the page's security policy rules out data: addresses
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.drawImage(bitmap, 0, 0);
      const scale = bitmap.width / innerWidth;
      const rgba = (css) => {                                   // any CSS colour, as [r, g, b, a]
        const c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
        c.clearRect(0, 0, 1, 1); c.fillStyle = css; c.fillRect(0, 0, 1, 1);
        const d = c.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2], d[3] / 255];
      };
      const lum = ([r, g2, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g2) + 0.0722 * f(b); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const failures = [];
      for (const el of document.querySelectorAll('[data-m]')) {
        const [name] = el.getAttribute('data-m').split('|');
        const cs = getComputedStyle(el);
        const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || (el.matches('select, input') && true) || (el.children.length > 0 && el.textContent.trim().length > 0);
        // The colour that's really painted: icons by their stroke, text by its colour, through every level of opacity above.
        const icon = !hasText && el.querySelector('svg');
        // An empty box shows its placeholder, which has a colour of its own.
        let fg = rgba(icon ? getComputedStyle(icon).stroke : el.matches('input[placeholder], textarea[placeholder]') && !el.value ? getComputedStyle(el, '::placeholder').color : cs.color);
        let alpha = fg[3];
        for (let e = el; e; e = e.parentElement) alpha *= Number(getComputedStyle(e).opacity);
        const need = 4.5 + margin;     // large text too: the roadmap asks 4.7:1 or more of every screen
        // Where the words (or the icon) are: the boxes of their text, not the whole control, which can hold a menu or a rim.
        const boxes = [];
        if (el.matches('input[type="date"]')) {
          // The date as written: the calendar button at its end is a picture, not words behind the words.
          const b = el.getBoundingClientRect();
          boxes.push(new DOMRect(b.left + 4, b.top + 4, b.width - 36, b.height - 8));
        } else if (icon || el.matches('select, input')) boxes.push(el.getBoundingClientRect());
        else if (el.matches('textarea')) {
          // Where its words are: inside the border and padding. The resize grip in the corner is not behind any of them.
          const b = el.getBoundingClientRect();
          const [t, rt, bm, l] = ['top', 'right', 'bottom', 'left'].map((side) => parseFloat(cs.getPropertyValue(`padding-${side}`)) + parseFloat(cs.getPropertyValue(`border-${side}-width`)));
          boxes.push(new DOMRect(b.left + l, b.top + t, b.width - l - rt - 16, b.height - t - bm));
        }
        else {
          const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let n = walk.nextNode(); n; n = walk.nextNode()) {
            if (!n.textContent.trim() || n.parentElement.closest('select, option, .sr-only')) continue;      // .sr-only is heard, not seen
            const range = document.createRange();
            range.selectNodeContents(n);
            boxes.push(...range.getClientRects());
          }
          if (!boxes.length) boxes.push(el.getBoundingClientRect());
        }
        const r = el.getBoundingClientRect();
        // Stay inside the control's rim: a rounded corner has a light edge, which isn't what the text sits on.
        const radius = Math.max(...['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].map((c) => { const v = cs[`border${c}Radius`]; return v.endsWith('%') ? (parseFloat(v) / 100) * Math.min(r.width, r.height) : parseFloat(v) || 0; }));
        const inset = icon || el.matches('select, input') ? 3 + 0.3 * Math.min(radius, Math.min(r.width, r.height) / 2) : 0;
        let worst = Infinity, at = null;
        for (const box of boxes) {
          const x0 = Math.max(0, Math.round((box.left + inset) * scale)), y0 = Math.max(0, Math.round((box.top + inset) * scale));
          const w = Math.max(1, Math.round((box.width - 2 * inset) * scale)), h = Math.max(1, Math.round((box.height - 2 * inset) * scale));
          const px = g.getImageData(x0, y0, w, h).data;
          for (let i = 0; i < px.length; i += 4 * Math.max(1, Math.floor(px.length / 4 / 600))) {     // up to ~600 samples per box
            const bg = [px[i], px[i + 1], px[i + 2]];
            const shown = [0, 1, 2].map((k) => alpha * fg[k] + (1 - alpha) * bg[k]);
            const c = ratio(shown, bg);
            if (c < worst) { worst = c; at = bg; }
          }
        }
        if (worst < need) failures.push(`${name} ${el.id ? `#${el.id}` : el.className.toString().split(' ')[0]} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 18)}" ${worst.toFixed(2)}:1 needs ${need}:1 (text ${cs.color}, worst background rgb(${at})) `);
      }
      return failures;
    }, [shot, MARGIN]);
    return Object.assign(failures, { counts: tagged });
  }

  async function readable(groups) {
    const failures = await measure(groups);
    for (const [name, count] of Object.entries(failures.counts)) {
      if (count > 0) continue;
      // Say where the first one is and how big the window is: a box the window is too small for looks just like a missing one.
      const where = await win.evaluate((q) => {
        const el = document.querySelector(q);
        const r = el?.getBoundingClientRect();
        return `window ${innerWidth}x${innerHeight}; first match ${r ? `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}` : 'none'}`;
      }, groups[name]);
      assert.fail(`nothing matched for "${name}" (${groups[name]}): the test would be looking at nothing (${where})`);
    }
    return [...failures];
  }

  async function everything() {
    const bad = [];
    for (const [screen, groups] of Object.entries(SCREENS).filter(([name]) => !SOME || SOME.includes(name))) {
      await win.evaluate(fill, screen);
      const dialog = { help: 'help', helpEnd: 'help', prefsAppearance: 'prefs', prefsNumbers: 'prefs', prefsFile: 'prefs', prefsConstants: 'prefs', whatsNew: 'whatsNew', about: 'about' }[screen];
      const section = { help: 'keys', helpEnd: 'home', prefsAppearance: 'appearance', prefsNumbers: 'numbers', prefsFile: 'file', prefsConstants: 'constants' }[screen];
      if (dialog) {
        await win.evaluate(([id, end, one]) => {
          const box = document.getElementById(id);
          box.showModal();
          if (one) document.getElementById(`${id}-tab-${one}`).click();
          const scrolls = box.querySelector('.help-page') || box;
          scrolls.scrollTop = end ? scrolls.scrollHeight : 0;
          document.activeElement.blur();
        }, [dialog, screen === 'helpEnd', section]);
      }
      bad.push(...await readable(groups));
      if (dialog) await win.evaluate((id) => document.getElementById(id).close(), dialog);
    }
    if (SOME) return bad;
    // Under the pointer: each kind of button.
    await win.evaluate(fill, 'answer');
    for (const selector of ['.key[data-insert="7"]', '.key.tb-primary', '.keys.basic .key.k-op', '.keys.basic .key.k-mem', '.keys.basic .key.k-clear', '.history-item', '#history-toggle']) {
      await win.hover(selector);
      bad.push(...(await readable({ 'under the pointer': `${selector}:hover${selector === '.history-item' ? ' span' : ''}` })));
    }
    await win.mouse.move(0, 0);
    // A narrow window, where the history lies over the keypad.
    await win.setViewportSize({ width: 380, height: 640 });
    await win.waitForSelector('#history', { state: 'hidden' });      // the keys keep a narrow window until History is asked for
    await win.evaluate(() => { document.getElementById('history').hidden = false; });
    bad.push(...await readable({ 'narrow: history sums': '.h-sum', 'narrow: history answers': '.h-answer', 'narrow: history title': '.history h2', 'narrow: toolbar': '.toolbar button' }));
    await win.setViewportSize({ width: 760, height: 720 });
    return bad;
  }

  await step('every control has a name', async () => {
    const unnamed = await win.evaluate(() => [...document.querySelectorAll('button, input, select, textarea')]
      .filter((e) => !e.closest('[hidden]'))       // the update card is built empty and hidden until there is news (test/update.e2e.cjs checks its names)
      .filter((e) => !(e.getAttribute('aria-label') || [...(e.labels || [])].map((l) => l.textContent).join('') || (e.tagName === 'BUTTON' && e.textContent) || '').trim())
      .map((e) => e.outerHTML.slice(0, 80)));
    assert.deepEqual(unnamed, []);
  });

  await step('the finishes are on the bar and the panels, and High Contrast stays flat', async () => {
    for (const surface of SURFACES.filter((s) => s !== 'solid')) {
      await look(LIST.find((t) => !t.flat), surface);
      for (const part of ['.toolbar', '.keypad', '.history']) assert.ok(await finish(part), `${part} has the ${surface} finish`);
      for (const flat of LIST.filter((t) => t.flat)) {
        await look(flat, surface);
        assert.ok(!(await finish('.toolbar')), `${flat.id} is flat`);
      }
    }
  });

  const failures = [];
  for (const theme of THEMES) {
    for (const surface of theme.flat ? ['solid'] : SURFACES) {
      await look(theme, surface);
      const bad = await everything();
      if (SHOTS) {
        await win.evaluate(fill, 'answer');
        await win.screenshot({ path: path.join(SHOTS, `${theme.id}-${surface}.png`) });
      }
      failures.push(...bad.map((line) => `${theme.id}, ${surface}: ${line}`));
      console.log(`${bad.length ? 'not ok' : 'ok'} - ${theme.id}, ${surface}`);
    }
  }

  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  assert.deepEqual(failures, [], `${failures.length} texts that can't be read well:\n  ${failures.join('\n  ')}`);
  console.log(`looks: all passed (${THEMES.length} themes, each look, needing ${4.5 + MARGIN}:1)`);
})().catch((e) => { console.error('looks FAILED:', e.message); process.exit(1); });
