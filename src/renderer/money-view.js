// The money screen: one tool at a time, its boxes, and what they come to, worked out as they are typed. All the
// arithmetic is money.js; this draws it. What is typed is kept with the sum and the memory, so closing loses nothing.
const $ = (id) => document.getElementById(id);
const make = (tag, text, attrs = {}) => Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, attrs);
const HEADINGS = { 'loan-schedule': 'Month by month', savings: 'Month by month', brackets: 'The brackets' };

/**
 * `how`, `constants` and `rounding` give the number style, the named numbers and the rounding rule as they are now;
 * `onRounding` is a new rule chosen; `onChange` says what is typed has changed; `say` shows a short message.
 */
export function createMoneyView({ how, constants, rounding, ratesOn, setRates, onRounding, onChange, say }) {
  let state = { tool: Money.TOOLS[0].id, values: {} };
  let result = null;
  let speaking;
  let spoken = '';
  let rates = null;          // the saved list: { date, fetched, rates }
  let problem = '';          // why the last asking failed
  let asked = false;         // whether today's list was asked for since the app started
  const names = new Intl.DisplayNames('en', { type: 'currency' });

  let saved = [];            // the scenarios saved by name: { name, tool, values }
  let sure = false;          // "Delete all saved" was pressed once
  const tool = () => Money.TOOLS.find((t) => t.id === state.tool);
  const values = () => (state.values[state.tool] ||= {});

  /** The saved scenarios, on the tools that keep them. */
  function drawSaved() {
    const mine = tool().saves === true;
    $('money-saved').hidden = !mine;
    $('money-about').hidden = !tool().about;
    $('money-about').textContent = tool().about || '';
    if (!mine) return;
    sure = false;
    $('money-saved-clear').textContent = 'Delete all saved';
    const here = saved.filter((one) => one.tool === state.tool);
    $('money-saved-list-part').hidden = !saved.length;
    $('money-saved-list').replaceChildren(new Option(here.length ? 'Choose one to load' : 'None for this tool', ''), ...here.map((one) => new Option(one.name, one.name)));
  }

  async function keep(list, message) {
    try {
      await window.calc.saveScenarios(list);
      saved = list;
      drawSaved();
      say(message);
    } catch (err) {
      say(`It could not be saved: ${err.message}`);
    }
  }

  function drawFields() {
    drawSaved();
    $('money-tool').value = state.tool;
    $('money-fields').replaceChildren(...tool().fields.flatMap((field) => {
      const id = `money-${field.id}`;
      const label = make('label', field.optional ? `${field.label}, if any` : field.label, { htmlFor: id });
      let input;
      if (field.type === 'choice') {
        input = make('select', undefined, { id });
        const choices = field.list ? Object.keys(rates?.rates || { [field.first]: '1' }).sort().map((code) => [code, `${code} – ${names.of(code)}`]) : field.choices;
        input.append(...choices.map(([value, words]) => new Option(words, value)));
        const kept = values()[field.id];
        input.value = choices.some(([value]) => value === kept) ? kept : field.first || choices[0][0];
      } else {
        input = make('input', undefined, { id, type: 'text', autocomplete: 'off', spellcheck: false, maxLength: 200, value: values()[field.id] || '' });
        input.setAttribute('inputmode', 'decimal');
        input.setAttribute('aria-describedby', 'money-wait');
      }
      input.addEventListener(field.type === 'choice' ? 'change' : 'input', () => {
        if (input.value) values()[field.id] = input.value;
        else delete values()[field.id];
        onChange();
        work();
      });
      return [label, input];
    }));
  }

  function drawTable(table) {
    $('money-table-part').hidden = !table;
    if (!table) { $('money-table').replaceChildren(); return; }
    $('money-table-title').textContent = HEADINGS[table.name];
    const row = (cells, tag) => {
      const tr = make('tr');
      tr.append(...cells.map((cell, i) => make(i && tag === 'td' ? 'td' : 'th', i && tag === 'td' ? Money.dress(cell, how()) : cell, tag === 'th' ? { scope: 'col' } : i ? {} : { scope: 'row' })));
      return tr;
    };
    const head = make('thead');
    head.append(row(table.head, 'th'));
    const body = make('tbody');
    body.append(...table.rows.map((cells) => row(cells, 'td')));
    $('money-table').replaceChildren(head, body);
  }

  /** Said once the typing pauses, and only when it is new. */
  function announce(text) {
    clearTimeout(speaking);
    speaking = setTimeout(() => {
      if (text === spoken) return;
      spoken = text;
      $('money-spoken').textContent = text;
    }, 900);
  }

  /** The part of the Currency tool that says where the list comes from, and switches it. */
  function drawRates() {
    const mine = state.tool === 'currency';
    $('money-rates').hidden = !mine;
    if (!mine) return;
    const on = ratesOn();
    $('money-rates-text').textContent = !on
      ? 'Currency rates are off. Turned on, the app asks the European Central Bank (www.ecb.europa.eu) for its daily list. Nothing about you or your sums is sent, though the bank’s site, like any website, sees your computer’s address.'
      : rates ? `The list of ${rates.date} is saved here and works without a connection.${problem ? ` ${problem}` : ''}`
        : problem || 'Fetching the list…';
    $('money-rates-on').hidden = on;
    $('money-rates-update').hidden = !on;
    $('money-rates-off').hidden = !on && !rates;
    $('money-rates-off').textContent = on ? 'Turn off and delete the list' : 'Delete the saved list';
  }

  /** Ask for today's list: by itself once after starting, when the saved one is from an earlier day, or when asked. */
  async function fetchRates(byHand) {
    if (!ratesOn()) return;
    if (!byHand && (asked || rates?.fetched.slice(0, 10) === new Date().toISOString().slice(0, 10))) return;
    asked = true;
    problem = '';
    if (byHand) $('money-rates-text').textContent = 'Fetching the list…';
    try {
      const got = await window.calc.updateRates();
      rates = got.list;
      problem = got.problem || '';
      if (byHand) say(got.problem || `Fetched the list of ${got.list.date}.`);
    } catch (err) {
      problem = `The rates could not be fetched: ${err.message}.`;
    }
    if (state.tool === 'currency') { drawFields(); work(); }
  }

  function work() {
    drawRates();
    result = Money.run(state.tool, values(), { how: how(), constants: constants(), rounding: rounding(), rates });
    for (const input of $('money-fields').querySelectorAll('input')) input.setAttribute('aria-invalid', String(!result.ok && input.id === `money-${result.field}`));
    $('money-wait').className = result.ok || result.missing ? 'money-wait' : 'money-wait error';
    $('money-wait').textContent = result.ok ? '' : result.missing ? `Fill in: ${result.missing.join(', ')}.` : result.error;
    const lines = result.ok ? result.lines : [];
    $('money-lines').replaceChildren(...lines.map(([label, value], i) => {
      const line = make('div', undefined, { className: i ? 'money-line' : 'money-line main' });
      line.append(make('dt', label), make('dd', value));
      return line;
    }));
    $('money-notes').replaceChildren(...(result.ok ? result.notes : []).map((note) => make('p', note, { className: 'hint' })));
    drawTable(result.ok ? result.table : null);
    announce(result.ok ? lines.map(([label, value]) => `${label}: ${value}`).join('. ') : result.error || '');
  }

  function draw() {
    $('money-rounding').value = rounding();
    drawFields();
    work();
    if (state.tool === 'currency') {
      window.calc.savedRates().then((list) => {
        if (list && !rates) { rates = list; drawFields(); work(); }
        fetchRates(false);
      }, () => fetchRates(false));
    }
  }

  $('money-saved-keep').addEventListener('click', () => {
    const name = $('money-saved-name').value.trim();
    if (!name) { say('Type a name first.'); $('money-saved-name').focus(); return; }
    const others = saved.filter((one) => one.tool !== state.tool || one.name !== name);
    if (others.length >= 100) { say('A hundred are saved already. Delete them to save more.'); return; }
    keep([...others, { name, tool: state.tool, values: { ...values() } }], `Saved as ${name}.`);
  });
  $('money-saved-list').addEventListener('change', () => {
    const one = saved.find((s) => s.tool === state.tool && s.name === $('money-saved-list').value);
    if (!one) return;
    state.values[state.tool] = { ...one.values };
    $('money-saved-name').value = one.name;
    onChange();
    drawFields();
    work();
    $('money-saved-list').value = one.name;
    say(`Loaded ${one.name}.`);
  });
  $('money-saved-clear').addEventListener('click', () => {
    if (!sure) {
      sure = true;
      $('money-saved-clear').textContent = 'Press again to delete them all';
      return;
    }
    $('money-saved-name').value = '';
    keep([], 'All saved figures are deleted.');
  });
  window.calc.scenarios().then((list) => { saved = list; if (!$('money').hidden) drawSaved(); }, () => {});

  $('money-rates-on').addEventListener('click', async () => {
    await setRates(true);
    fetchRates(true);
    work();
  });
  $('money-rates-update').addEventListener('click', () => fetchRates(true));
  $('money-rates-off').addEventListener('click', async () => {
    await setRates(false);
    await window.calc.forgetRates();
    rates = null;
    problem = '';
    asked = false;
    draw();
    say('Currency rates are off and the saved list is deleted.');
  });

  $('money-tool').append(...Money.TOOLS.map((t) => new Option(t.label, t.id)));
  $('money-tool').addEventListener('change', () => {
    state.tool = $('money-tool').value;
    onChange();
    draw();
  });
  $('money-rounding').append(...Object.entries(Money.RULES).map(([id, rule]) => new Option(rule.label, id)));
  $('money-rounding').addEventListener('change', () => { onRounding($('money-rounding').value); work(); });
  $('money-table-copy').addEventListener('click', async () => {
    if (!result?.table) return;
    try {
      await window.calc.copy(Money.tableText(result.table, how()));
      say('Copied the schedule. It pastes into a spreadsheet as a table.');
    } catch (err) {
      say(`It could not be copied: ${err.message}`);
    }
  });
  $('money-table-save').addEventListener('click', async () => {
    if (!result?.table) return;
    try {
      const done = await window.calc.saveTable(result.table.name, Money.tableText(result.table, how(), 'file'));
      if (done) say(done.message);
    } catch (err) {
      say(`The schedule could not be saved: ${err.message}`);
    }
  });

  return {
    draw,
    /** What is typed, to be kept; and put back at the next start. */
    state: () => state,
    restore(saved) {
      if (saved && typeof saved.values === 'object') state = { tool: Money.TOOLS.some((t) => t.id === saved.tool) ? saved.tool : state.tool, values: saved.values };
    },
    /** The number style changed: what was typed is rewritten, so it still means the same. */
    restyle(from, to) {
      for (const [id, boxes] of Object.entries(state.values)) {
        const chosen = Money.TOOLS.find((t) => t.id === id)?.fields.filter((f) => f.type === 'choice').map((f) => f.id) || [];
        for (const key of Object.keys(boxes)) if (!chosen.includes(key)) boxes[key] = Calc.restyle(boxes[key], from, to);
      }
      onChange();
      if (!$('money').hidden) draw();
    },
    /** The main figure, or with `whole` the boxes and every result; null when there is no result yet. */
    copyText: (whole) => (result?.ok ? (whole ? Money.asText(state.tool, values(), result) : result.copy) : null),
    focus: () => $('money-fields').querySelector('input')?.focus(),
  };
}
