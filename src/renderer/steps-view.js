// The steps screen: one box for a sum or an equation (a second line for a second equation), and the working under it.
// All the maths is steps.js; this draws it. What is typed is kept with the sum and the memory, so closing loses nothing.
const $ = (id) => document.getElementById(id);
const make = (tag, text, attrs = {}) => Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, attrs);

// What can be done: the value, its name, what the box is called, and examples to try.
const TASKS = [
  ['auto', 'Work out or solve', 'A sum or an equation', ['3x + 4 = 19', 'x² − 5x + 6 = 0', 'x + y = 5\nx − y = 1', '1/3 + 1/6', '22 ÷ 7']],
  ['simplify', 'Simplify', 'An expression in x', ['(x² − 1) ÷ (x − 1)', '2x + 3x − x']],
  ['expand', 'Expand', 'An expression in x', ['(x + 2)^3', '(x + 1)(x − 1)']],
  ['factor', 'Factor', 'A polynomial in x', ['x² − 9', 'x^3 − 6x² + 11x − 6']],
  ['derivative', 'Derivative', 'A function of x', ['x² sin(x)', 'sin(x²)', '(x + 1) ÷ (x − 1)']],
  ['integral', 'Integral', 'A function of x', ['2x cos(x²)', 'x e^x', '1 ÷ (1 + x²)']],
  ['limit', 'Limit', 'A function of x', ['sin(3x) ÷ (2x)', '(x² − 1) ÷ (x − 1)'], ['0', '1']],
];
const TASK = (value) => TASKS.find(([v]) => v === value) || TASKS[0];
const METHODS = {
  quadratic: [['auto', 'Whichever fits'], ['factor', 'Factoring'], ['formula', 'The quadratic formula'], ['square', 'Completing the square']],
  pair: [['auto', 'Whichever fits'], ['substitute', 'Substitution'], ['eliminate', 'Elimination']],
};

/** `how` and `constants` give the number style and the named numbers; `onChange` says what is kept has changed. */
export function createStepsView({ how, constants, onChange }) {
  let state = { text: '', method: 'auto', task: 'auto', to: '' };
  let result = null;
  let later;
  const box = $('steps-input');

  /** A line of maths as words, for a screen reader. Here x is a letter, not “times”. */
  function words(pieces) {
    const said = (list) => list.map((p) => {
      if (typeof p === 'string') return p;
      if (p.frac) return ` ${said(p.frac[0])} over ${said(p.frac[1])} `;
      if (p.sup) return Steps.toText(p.sup) === '2' ? ' squared ' : ` to the power ${said(p.sup)} `;
      return ` the square root of ${said(p.root)} `;
    }).join('');
    return Speech.spoken(said(pieces).replace(/x/g, 'ex').replace(/±/g, ' plus or minus '), how().decimal);
  }

  function draw(pieces) {
    return pieces.map((p) => {
      if (typeof p === 'string') return document.createTextNode(p);
      if (p.frac) {
        const frac = make('span', undefined, { className: 'frac' });
        for (const half of p.frac) { const part = make('span'); part.append(...draw(half)); frac.append(part); }
        return frac;
      }
      if (p.sup) { const sup = make('sup'); sup.append(...draw(p.sup)); return sup; }
      const root = make('span', '√', { className: 'root' });
      const under = make('span');
      under.append(...draw(p.root));
      root.append(under);
      return root;
    });
  }

  /** A line: drawn for the eye, and in words for the ear. */
  function line(pieces, className = 'maths') {
    const holder = make('p', undefined, { className });
    const seen = make('span');
    seen.setAttribute('aria-hidden', 'true');
    seen.append(...draw(pieces));
    holder.append(seen, make('span', words(pieces), { className: 'sr-only' }));
    return holder;
  }

  function methods(kind) {
    const list = METHODS[kind];
    $('steps-method-part').hidden = !list;
    if (!list) return;
    $('steps-method').replaceChildren(...list.map(([value, label]) => new Option(label, value)));
    $('steps-method').value = list.some(([value]) => value === state.method) ? state.method : 'auto';
  }

  function solved(typed) {
    const options = { constants: constants() };
    if (state.task !== 'auto') return Calculus.solve(state.task, typed, how(), { ...options, to: state.to });
    const got = Steps.solve(typed, how(), { ...options, method: state.method });
    // “x² − 4” has nothing to solve: say where to go with it. (In “3 x 4” the x is a times sign, and that works.)
    if (!got.ok && /x/i.test(typed) && !typed.includes('=')) return { ok: false, error: 'There is no “=” to solve. To work with an expression in x, choose what to do with it in the list above.' };
    return got;
  }

  function work() {
    const typed = state.text.trim();
    result = typed ? solved(typed) : null;
    const good = result?.ok;
    $('steps-wait').textContent = !typed ? (state.task === 'auto' ? 'Type a sum or an equation, or choose an example.' : 'Type something with x in it, or choose an example.') : good ? '' : result.error;
    $('steps-wait').className = typed && !good ? 'steps-wait error' : 'steps-wait';
    $('steps-work').hidden = !good;
    methods(good ? result.kind : null);
    if (!good) return;
    $('steps-title').textContent = result.title;
    $('steps-problem').replaceChildren(...(state.task === 'auto' ? [] : [line(result.problem)]));
    $('steps-answer').replaceChildren(...result.answer.map((a) => line(a, 'maths answer')), ...(result.note ? [make('p', result.note, { className: 'hint' })] : []));
    $('steps-list').replaceChildren(...result.steps.map((step) => {
      const li = make('li');
      li.append(make('h3', step.title), make('p', step.why, { className: 'why' }));
      for (const detail of step.detail) li.append(line(detail, 'maths detail'));
      if (step.rows) {
        const rows = make('ul', undefined, { className: 'rows' });
        rows.append(...step.rows.map((row) => make('li', row)));
        li.append(rows);
      }
      if (step.result) li.append(make('p', step.result));
      if (step.line) li.append(line(step.line));
      return li;
    }));
    $('steps-check').replaceChildren(...(result.check ? [make('p', `Check: ${result.check}`, { className: 'why' }), ...(result.checkLines || []).map((l) => line(l, 'maths detail'))] : []));
    $('steps-spoken').textContent = `${result.title}. ${result.steps.length} steps. ${result.answer.map(words).join(', ')}`;
  }

  /** Worked once the typing pauses, so half an equation is not called wrong as it is typed. */
  function soon(wait = 500) {
    clearTimeout(later);
    later = setTimeout(work, wait);
  }

  /** The names, hints and examples that go with what is to be done. */
  function dress() {
    const [task, , label, examples, goes] = TASK(state.task);
    $('steps-task').value = task;
    $('steps-label').textContent = label;
    $('steps-hint').textContent = task === 'auto' ? 'Enter shows the steps. Shift+Enter starts a second equation.' : 'Enter shows the steps. Angles are in radians.';
    box.placeholder = Calc.restyle(examples[0], Calc.CANONICAL, how());
    $('steps-to-part').hidden = task !== 'limit';
    $('steps-to').value = state.to;
    $('steps-examples').replaceChildren(...examples.map((example, i) => {
      const button = make('button', example.replace('\n', ' and '), { type: 'button', className: 'tb-btn' });
      button.addEventListener('click', () => {
        state = { ...state, text: Calc.restyle(example, Calc.CANONICAL, how()), method: 'auto', to: goes ? goes[i] : '' };
        onChange();
        show();
      });
      return button;
    }));
  }

  function show() {
    dress();
    box.value = state.text;
    work();
  }

  box.addEventListener('input', () => { state.text = box.value; onChange(); soon(); });
  box.addEventListener('keydown', (event) => {
    // Enter works it out; Shift+Enter starts the second equation.
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); soon(0); }
  });
  $('steps-method').addEventListener('change', () => { state.method = $('steps-method').value; onChange(); work(); });
  $('steps-task').append(...TASKS.map(([value, name]) => new Option(name, value)));
  $('steps-task').addEventListener('change', () => { state.task = $('steps-task').value; onChange(); show(); });
  $('steps-to').addEventListener('input', () => { state.to = $('steps-to').value; onChange(); soon(); });
  $('steps-to').addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); soon(0); } });

  return {
    show,
    /** The named numbers changed. */
    refresh: () => { if (!$('steps').hidden) work(); },
    state: () => state,
    restore(saved) {
      if (typeof saved?.text !== 'string') return;
      state = {
        text: saved.text.slice(0, 500),
        method: ['factor', 'formula', 'square', 'substitute', 'eliminate'].includes(saved.method) ? saved.method : 'auto',
        task: TASK(saved.task)[0],
        to: typeof saved.to === 'string' ? saved.to.slice(0, 40) : '',
      };
    },
    restyle(from, to) {
      state.text = Calc.restyle(state.text, from, to);
      onChange();
      if (!$('steps').hidden) show();
    },
    /** The answer, or with `whole` every step; null when there is nothing to copy. */
    copyText(whole) {
      clearTimeout(later);
      work();
      if (!result?.ok) return null;
      return whole ? Steps.asText(result) : result.answer.map(Steps.toText).join(', ');
    },
    focus: () => box.focus(),
  };
}
