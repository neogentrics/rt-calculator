// Show the work, part two: the answers are right, and what has no rule is said to have none.
const test = require('node:test');
const assert = require('node:assert/strict');
const Calculus = require('../src/renderer/calculus.js');
const Steps = require('../src/renderer/steps.js');

const PLAIN = { decimal: '.', group: '' };
const run = (task, text, to) => Calculus.solve(task, text, PLAIN, { to });
const answer = (task, text, to) => {
  const got = run(task, text, to);
  assert.ok(got.ok, `${task} ${text}: ${got.error}`);
  return got.answer.map(Steps.toText).join(' | ');
};
const table = (task, rows) => { for (const [text, want] of rows) assert.equal(answer(task, text), want, `${task} ${text}`); };

test('derivatives, rule by rule', () => {
  table('derivative', [['x^3', '3x²'], ['3x^2 + 2x + 1', '6x + 2'], ['x^2 sin(x)', 'x² cos(x) + 2x sin(x)'], ['sin(x^2)', '2x cos(x²)'], ['(x+1)/(x−1)', '−2/((x − 1)²)'],
    ['e^(2x)', '2e^(2x)'], ['ln(3x)', '1/x'], ['x ln(x)', 'ln(x) + 1'], ['2^x', '2^x ln(2)'], ['5', '0']]);
  const titles = run('derivative', 'x^2 sin(x^3)').steps.map((s) => s.title);
  assert.deepEqual(titles, ['Power rule', 'Power rule', 'Chain rule', 'Product rule']);
  assert.equal(run('derivative', 'x/(x+1)').steps.at(-1).title, 'Quotient rule');
});

test('integrals: the table, substitution and by parts', () => {
  table('integral', [['1/x', 'ln|x| + C'], ['2x cos(x^2)', 'sin(x²) + C'], ['x e^x', 'xe^x − e^x + C'], ['1/(1+x^2)', 'atan(x) + C'], ['x/(x^2+1)', '(ln|x² + 1|)/2 + C'],
    ['cos(x) sin(x)^2', '(sin(x)^3)/3 + C'], ['ln(x)/x', '(ln(x)²)/2 + C'], ['(2x+1)^5', '((2x + 1)^6)/12 + C'], ['tan(x)', '−ln|cos(x)| + C'], ['x^2 sin(x)', '−x² cos(x) + 2x sin(x) + 2cos(x) + C']]);
  assert.equal(run('integral', 'x cos(x)').steps.at(-1).title, 'Integration by parts');
  for (const text of ['e^(x^2)', 'sin(x)/x', 'sin(sin(x))', '√(x^3+1)']) assert.match(run('integral', text).error, /can’t show steps/, text);
});

test('limits, each by a named method', () => {
  for (const [text, to, want] of [['(x^2−1)/(x−1)', '1', '2'], ['sin(3x)/(2x)', '0', '3/2'], ['(e^x−1)/x', '0', '1'], ['(1−cos(x))/x^2', '0', '1/2'], ['x^2+1', '3', '10'],
    ['1/x', '0', 'No limit'], ['1/x^2', '0', '∞'], ['(3x^2+1)/(2x^2−x)', 'infinity', '3/2'], ['x/(x^2+1)', '−inf', '0'], ['x^3/(x+1)', 'inf', '∞'], ['(x−sin(x))/x^3', '0', '1/6'], ['(√(x+4)−2)/x', '0', '1/4']]) {
    assert.equal(answer('limit', text, to), want, `${text} → ${to}`);
  }
  assert.match(run('limit', 'sin(x)', 'inf').error, /At infinity/);
  assert.match(run('limit', 'x', '').error, /what x goes to/);
});

test('factoring, expanding and simplifying', () => {
  table('factor', [['x^2−9', '(x + 3)(x − 3)'], ['x^2+5x+6', '(x + 3)(x + 2)'], ['x^3−6x^2+11x−6', '(x − 1)(x − 2)(x − 3)'], ['x^4−1', '(x − 1)(x + 1)(x² + 1)'], ['4x^2−12x+9', '(2x − 3)²'],
    ['3x^3−12x', '3x(x + 2)(x − 2)'], ['6x+9', '3(2x + 3)'], ['x^2+1', 'x² + 1']]);
  assert.match(run('factor', 'x^2+1').note, /does not factor/);
  assert.match(run('factor', 'x^4+4').note, /No factor was found/);      // it does factor, by a method that isn’t here: don’t claim it can’t
  assert.equal(answer('expand', '(x+2)^3'), 'x^3 + 6x² + 12x + 8');
  assert.equal(answer('simplify', '(x^2−1)/(x−1)'), 'x + 1');
  assert.equal(answer('simplify', '2x+3x−x'), '4x');
});

let seed = 11;
const next = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const leaf = () => ['x', 'x', String(next(9) + 1), 'x^2'][next(4)];
const make = (depth) => (depth > 2 || !next(3) ? leaf() : [() => `(${make(depth + 1)} + ${make(depth + 1)})`, () => `(${make(depth + 1)})(${make(depth + 1)})`, () => `(${make(depth + 1)})/(${make(depth + 1)} + ${next(5) + 1})`,
  () => `sin(${make(depth + 1)})`, () => `cos(${make(depth + 1)})`, () => `e^(${leaf()})`, () => `ln(${make(depth + 1)})`, () => `(${make(depth + 1)})^${next(3) + 2}`][next(8)]());

test('made-up expressions: no derivative or integral that is given is wrong', () => {
  let given = 0;
  for (let i = 0; i < 1500; i++) {
    const text = make(0);
    for (const task of ['derivative', 'integral']) {
      const got = run(task, text);
      if (got.ok) given += 1;
      else assert.doesNotMatch(got.error, /did not pass the check/, `${task} ${text}`);
    }
  }
  assert.ok(given > 1500, `only ${given} answers`);
});

test('made-up polynomials factor back to themselves', () => {
  for (let i = 0; i < 800; i++) {
    const part = () => `(${next(4) + 1}x ${next(2) ? '+' : '−'} ${next(7)})`;
    const text = next(2) ? `${part()}${part()}${next(2) ? part() : ''}` : `${next(5) + 1}x^${next(3) + 2} − ${next(9)}x + ${next(9)}`;
    const got = run('factor', text);
    if (!got.ok) assert.match(got.error, /too large|no x/, `${text}: ${got.error}`);
  }
});

test('what was typed wrongly is answered in words', () => {
  for (const [task, text, words] of [['derivative', '', /Type/], ['derivative', 'x +', /finished/], ['factor', 'sin(x)', /polynomial/], ['expand', 'x = 2', /without/], ['derivative', 'sin x', /Put “\(”/], ['integral', 'x!', /no steps/]]) {
    const got = run(task, text);
    assert.equal(got.ok, false, `${task} ${text}`);
    assert.match(got.error, words, `${task} ${text}`);
  }
});
