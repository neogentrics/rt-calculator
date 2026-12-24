// The money screen: one tool at a time, its boxes, and what they come to, worked out as they are typed. All the
// arithmetic is money.js; this draws it. What is typed is kept with the sum and the memory, so closing loses nothing.
const $ = (id) => document.getElementById(id);
const make = (tag, text, attrs = {}) => Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, attrs);
const HEADINGS = { 'loan-schedule': 'Month by month', savings: 'Month by month' };

/**
 * `how`, `constants` and `rounding` give the number style, the named numbers and the rounding rule as they are now;
 * `onRounding` is a new rule chosen; `onChange` says what is typed has changed; `say` shows a short message.
 */
export function createMoneyView({ how, constants, rounding, onRounding, onChange, say }) {
  let state = { tool: Money.TOOLS[0].id, values: {} };
  let result = null;
  let speaking;
  let spoken = '';

  const tool = () => Money.TOOLS.find((t) => t.id === state.tool);
  const values = () => (state.values[state.tool] ||= {});

  function drawFields() {
    $('money-tool').value = state.tool;
    $('money-fields').replaceChildren(...tool().fields.flatMap((field) => {
      const id = `money-${field.id}`;
      const label = make('label', field.optional ? `${field.label}, if any` : field.label, { htmlFor: id });
      let input;
      if (field.type === 'choice') {
        input = make('select', undefined, { id });
        input.append(...field.choices.map(([value, words]) => new Option(words, value)));
        input.value = values()[field.id] || field.choices[0][0];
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

  function work() {
    result = Money.run(state.tool, values(), { how: how(), constants: constants(), rounding: rounding() });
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
  }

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
