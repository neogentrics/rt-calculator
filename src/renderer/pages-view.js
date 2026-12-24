// The programmer, statistics and dates screens: something typed on one side, what it comes to on the other, worked out as it
// is typed. The arithmetic is programmer.js, statistics.js and dates.js. What is typed is kept, so closing loses nothing.
const $ = (id) => document.getElementById(id);
const make = (tag, text, attrs = {}) => Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, attrs);

/**
 * One screen. `fields` names its boxes: [key, element id, first value]. `work` gives the result for what is in them:
 * { ok, lines, notes, copy } or { ok: false, empty } or { ok: false, error }.
 */
function page(name, { fields, work, asked, onChange, after = () => {} }) {
  const state = Object.fromEntries(fields.map(([key, , first]) => [key, first]));
  let result = null;
  let later;
  let speaking;
  const element = (id) => $(`${name}-${id}`);

  function draw() {
    clearTimeout(later);
    after(state);
    result = work(state);
    element('wait').className = result.ok || result.empty ? 'money-wait' : 'money-wait error';
    element('wait').textContent = result.ok ? '' : result.empty ? asked(state) : result.error;
    element('lines').replaceChildren(...(result.ok ? result.lines : []).map(([label, value], i) => {
      const line = make('div', undefined, { className: i ? 'money-line' : 'money-line main' });
      line.append(make('dt', label), make('dd', value));
      return line;
    }));
    element('notes').replaceChildren(...(result.ok ? result.notes : []).map((note) => make('p', note, { className: 'hint' })));
    clearTimeout(speaking);
    const words = result.ok ? `${result.lines[0][0]}: ${result.lines[0][1]}` : result.error || '';
    speaking = setTimeout(() => { element('spoken').textContent = words; }, 900);
  }

  for (const [key, id] of fields) {
    const input = $(id);
    const typed = input.tagName !== 'SELECT';
    input.addEventListener(typed ? 'input' : 'change', () => {
      state[key] = input.value;
      onChange();
      clearTimeout(later);
      later = setTimeout(draw, typed ? 250 : 0);       // a long list is worked once the typing pauses
    });
  }

  function show() {
    for (const [key, id] of fields) $(id).value = state[key];
    draw();
  }

  return {
    show,
    state: () => state,
    restore(saved) {
      for (const [key] of fields) if (typeof saved?.[key] === 'string') state[key] = saved[key];
    },
    /** The main figure, or with `whole` every line; null when there is no result. */
    copyText(whole) {
      draw();
      if (!result.ok) return null;
      return whole ? result.lines.map(([label, value]) => `${label}: ${value}`).join('\n') : result.copy.replace(/^≈ /, '');
    },
    focus: () => $(fields[0][1]).focus(),
  };
}

export function createProgrammerView({ onChange }) {
  return page('programmer', {
    onChange,
    fields: [['text', 'programmer-input', ''], ['width', 'programmer-width', '32'], ['signed', 'programmer-signed', 'yes']],
    asked: () => 'Type a whole number or a sum.',
    work: (state) => Programmer.run(state.text, { width: Number(state.width), signed: state.signed !== 'no' }),
  });
}

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export function createDatesView({ onChange }) {
  return page('dates', {
    onChange,
    fields: [['kind', 'dates-kind', 'between'], ['from', 'dates-from', ''], ['to', 'dates-to', ''], ['count', 'dates-count', 'no'], ['way', 'dates-way', 'add'],
      ['years', 'dates-years', ''], ['months', 'dates-months', ''], ['weeks', 'dates-weeks', ''], ['days', 'dates-days', '']],
    asked: (state) => (state.kind === 'add' ? 'Choose a starting date.' : 'Choose the second date.'),
    after: (state) => {
      $('dates-between-part').hidden = state.kind === 'add';
      $('dates-add-part').hidden = state.kind !== 'add';
      $('dates-from-label').textContent = state.kind === 'add' ? 'Starting date' : 'First date';
    },
    work: (state) => Dates.run(state, today()),
  });
}

export function createStatisticsView({ how, onChange }) {
  return page('statistics', {
    onChange,
    fields: [['text', 'statistics-input', ''], ['kind', 'statistics-kind', 'list'], ['at', 'statistics-at', '']],
    asked: (state) => (state.kind === 'pairs' ? 'Type or paste one pair a line, x then y.' : 'Type or paste your numbers.'),
    after: (state) => {
      $('statistics-at-part').hidden = state.kind !== 'pairs';
      $('statistics-label').textContent = state.kind === 'pairs' ? 'Pairs, one a line: x then y' : 'Your numbers';
    },
    work(state) {
      const got = Statistics.run(state.text, { how: how(), kind: state.kind, at: state.at });
      return got.ok ? { ...got, notes: [`Read ${got.count} ${state.kind === 'pairs' ? 'pairs' : got.count === 1 ? 'number' : 'numbers'}.`, ...got.notes] } : got;
    },
  });
}
