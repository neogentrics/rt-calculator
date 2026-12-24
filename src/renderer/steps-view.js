// The steps screen: one box for a sum or an equation (a second line for a second equation), and the working under it.
// All the maths is steps.js; this draws it. What is typed is kept with the sum and the memory, so closing loses nothing.
const $ = (id) => document.getElementById(id);
const make = (tag, text, attrs = {}) => Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, attrs);

const EXAMPLES = ['3x + 4 = 19', 'x² − 5x + 6 = 0', 'x + y = 5\nx − y = 1', '1/3 + 1/6', '22 ÷ 7'];
const METHODS = {
  quadratic: [['auto', 'Whichever fits'], ['factor', 'Factoring'], ['formula', 'The quadratic formula'], ['square', 'Completing the square']],
  pair: [['auto', 'Whichever fits'], ['substitute', 'Substitution'], ['eliminate', 'Elimination']],
};

/** `how` and `constants` give the number style and the named numbers; `onChange` says what is kept has changed. */
export function createStepsView({ how, constants, onChange }) {
  let state = { text: '', method: 'auto' };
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

  function work() {
    const typed = state.text.trim();
    result = typed ? Steps.solve(typed, how(), { constants: constants(), method: state.method }) : null;
    const good = result?.ok;
    $('steps-wait').textContent = !typed ? 'Type a sum or an equation, or choose an example.' : good ? '' : result.error;
    $('steps-wait').className = typed && !good ? 'steps-wait error' : 'steps-wait';
    $('steps-work').hidden = !good;
    methods(good ? result.kind : null);
    if (!good) return;
    $('steps-title').textContent = result.title;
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

  function show() {
    box.value = state.text;
    work();
  }

  box.addEventListener('input', () => { state.text = box.value; onChange(); soon(); });
  box.addEventListener('keydown', (event) => {
    // Enter works it out; Shift+Enter starts the second equation.
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); soon(0); }
  });
  $('steps-method').addEventListener('change', () => { state.method = $('steps-method').value; onChange(); work(); });
  $('steps-examples').append(...EXAMPLES.map((example) => {
    const button = make('button', example.replace('\n', ' and '), { type: 'button', className: 'tb-btn' });
    button.addEventListener('click', () => {
      state = { text: Calc.restyle(example, Calc.CANONICAL, how()), method: 'auto' };
      box.value = state.text;
      onChange();
      work();
    });
    return button;
  }));

  return {
    show,
    /** The named numbers changed. */
    refresh: () => { if (!$('steps').hidden) work(); },
    state: () => state,
    restore(saved) {
      if (typeof saved?.text === 'string') state = { text: saved.text.slice(0, 500), method: ['factor', 'formula', 'square', 'substitute', 'eliminate'].includes(saved.method) ? saved.method : 'auto' };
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
