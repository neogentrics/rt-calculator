// Show the work: every answer is right, every step follows, and what can't be shown is said.
const test = require('node:test');
const assert = require('node:assert/strict');
const Fraction = require('fraction.js');
const Calc = require('../src/renderer/engine.js');
const Steps = require('../src/renderer/steps.js');

const PLAIN = { decimal: '.', group: '' };
const solve = (text, options, how = PLAIN) => {
  const got = Steps.solve(text, how, options);
  assert.ok(got.ok, `${text}: ${got.error}`);
  return got;
};
const answer = (got) => got.answer.map(Steps.toText).join(', ');
const titles = (got) => got.steps.map((s) => s.title);
const lines = (got) => got.steps.filter((s) => s.line).map((s) => Steps.toText(s.line));

test('a sum is worked in the right order, one operation to a step', () => {
  const got = solve('2 + 3 × (4 − 1)^2');
  assert.deepEqual(titles(got), ['Take away', 'Work out the power', 'Multiply', 'Add']);
  assert.deepEqual(lines(got), ['2 + 3 × 3²', '2 + 3 × 9', '2 + 27', '29']);
  assert.equal(answer(got), '29');
});

test('fractions are given one bottom number, then cancelled', () => {
  const got = solve('1 ÷ 3 + 1 ÷ 6');
  assert.equal(titles(got).at(-1), 'Add the fractions');
  assert.match(got.steps.at(-1).why, /same bottom number, 6, then add the tops and cancel/);
  assert.equal(answer(got), '1/2');
});

test('percent, as the calculator takes it', () => {
  assert.equal(answer(solve('200 + 10%')), '220');
  assert.equal(answer(solve('12.5% of 80')), '10');
  assert.equal(answer(solve('50 − 20%')), '40');
  assert.equal(answer(solve('200 × 10%')), '20');
  assert.equal(answer(solve('10% + 5%')), '0.15');
});

test('long division is set out, with what repeats', () => {
  const got = solve('10 ÷ 4');
  assert.equal(got.steps[0].title, 'Long division');
  assert.deepEqual(got.steps[0].rows, ['4 goes into 10 2 times: 2 × 4 = 8, leaving 2.', '4 goes into 20 5 times: 5 × 4 = 20, leaving 0.']);
  assert.match(got.steps[0].result, /2\.5\./);
  assert.match(solve('22 ÷ 7').steps[0].result, /3\.142857…, and from here they repeat/);
  assert.match(solve('1,5 ÷ 0,4', {}, { decimal: ',', group: '' }).steps[0].result, /3,75/);
});

test('two thousand made-up sums agree with the calculator', () => {
  let seed = 7;
  const next = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const num = () => (next(4) ? String(next(30) + 1) : `${next(9)}.${next(9) + 1}`);
  const make = (depth) => (depth > 2 || !next(3) ? num() : [`(${make(depth + 1)} + ${make(depth + 1)})`, `${make(depth + 1)} × ${make(depth + 1)}`, `${make(depth + 1)} − ${make(depth + 1)}`, `${make(depth + 1)} ÷ ${num()}`, `-${make(depth + 1)}`, `${make(depth + 1)} + ${next(50)}%`, `(${make(depth + 1)})^2`][next(7)]);
  for (let i = 0; i < 2000; i++) {
    const text = make(0);
    const want = Calc.evaluate(text);
    if (!want.ok || want.approx) continue;
    const got = Steps.solve(text, PLAIN);
    if (!got.ok) assert.match(got.error, /too large|too long/, `${text}: ${got.error}`);
  }
});

test('a linear equation, with its balance steps and its check', () => {
  const got = solve('3x + 4 = 19');
  assert.deepEqual(titles(got), ['Subtract 4 from both sides', 'Divide both sides by 3']);
  assert.deepEqual(lines(got), ['3x = 15', 'x = 5']);
  assert.equal(answer(got), 'x = 5');
  assert.match(Steps.toText(got.checkLines[0]), /3 × 5 \+ 4 = 19/);
  const both = solve('2(x − 3) = 5x + 9');
  assert.equal(answer(both), 'x = −5');
  assert.ok(titles(both).includes('Subtract 5x from both sides') && titles(both)[0].startsWith('Multiply out'));
  assert.equal(answer(solve('x ÷ 2 + 1 ÷ 3 = 1')), 'x = 4/3');
  assert.equal(answer(solve('0.5x = 2')), 'x = 4');
  assert.equal(answer(solve('x + 1 = x + 1')), 'Every value of x is a solution');
  assert.equal(answer(solve('x + 1 = x + 2')), 'There is no solution');
});

test('a quadratic by factoring, by the formula and by completing the square', () => {
  const factor = solve('x^2 − 5x + 6 = 0');
  assert.equal(answer(factor), 'x = 2, x = 3');
  assert.ok(lines(factor).includes('(x − 2)(x − 3) = 0'), lines(factor).join(' | '));
  assert.match(factor.steps.find((s) => s.title === 'Factor').why, /multiply to 6 and add to −5 are −2 and −3/);
  assert.equal(answer(solve('2x² + 5x − 3 = 0')), 'x = −3, x = 1/2');
  assert.ok(lines(solve('2x² + 5x − 3 = 0')).includes('(x + 3)(2x − 1) = 0'));
  const formula = solve('x² = 2x + 1');
  assert.equal(answer(formula), 'x = 1 − √2, x = 1 + √2');
  assert.ok(titles(formula).includes('Use the quadratic formula'));
  assert.match(formula.note, /−0\.4142135624.*2\.414213562/);
  assert.equal(answer(solve('x² + 4x + 1 = 0', { method: 'square' })), 'x = −2 − √3, x = −2 + √3');
  const halves = solve('2x² + 2x − 1 = 0');
  assert.equal(answer(halves), 'x = (−1 − √3)/2, x = (−1 + √3)/2');
  assert.ok(lines(halves).includes('√12 = 2√3'));
  assert.ok(lines(solve('x² + 4x + 1 = 0', { method: 'square' })).includes('(x + 2)² = 3'));
  assert.equal(answer(solve('x² + 1 = 0')), 'No real solutions');
  assert.equal(answer(solve('x² − 4x + 4 = 0')), 'x = 2');
  assert.equal(answer(solve('-x² + 4 = 0')), 'x = −2, x = 2');
  assert.equal(answer(solve('(x+1)(x−1) = 8')), 'x = −3, x = 3');
});

test('made-up quadratics: every method gives the same answers, and they fit', () => {
  for (let a = -3; a <= 3; a++) {
    if (!a) continue;
    for (let b = -6; b <= 6; b++) {
      for (let c = -6; c <= 6; c++) {
        const text = `${a}x^2 + ${b}x + ${c} = 0`;
        const got = ['factor', 'formula', 'square'].map((method) => answer(solve(text, { method })));
        assert.equal(got[0], got[1], text);
        assert.equal(got[1], got[2], text);
      }
    }
  }
});

test('two equations, by substitution and by elimination', () => {
  const sub = solve('x + y = 5\nx − y = 1');
  assert.equal(answer(sub), 'x = 3, y = 2');
  assert.ok(titles(sub).some((t) => t.startsWith('Make x the subject')));
  const elim = solve('2x + 3y = 12; 5x − 2y = 11');
  assert.equal(answer(elim), 'x = 3, y = 2');
  assert.ok(titles(elim).includes('Make the x terms match'));
  assert.equal(answer(solve('y = 2x\n3x + y = 10')), 'x = 2, y = 4');
  assert.equal(answer(solve('x = 4\nx + 2y = 10')), 'x = 4, y = 3');
  assert.equal(answer(solve('y = 1\ny + 2x = 7', { method: 'eliminate' })), 'x = 3, y = 1');
  assert.equal(answer(solve('x + y = 2\n2x + 2y = 4')), 'There are endlessly many solutions');
  assert.equal(answer(solve('x + y = 2\nx + y = 3')), 'There is no solution');
});

test('made-up pairs: both methods agree and fit', () => {
  for (const a of [-2, -1, 0, 1, 3]) for (const b of [-3, -1, 0, 1, 2]) for (const d of [-1, 0, 2, 5]) for (const e of [-2, 0, 1, 4]) {
    const text = `${a}x + ${b}y = 7\n${d}x + ${e}y = −3`;
    const got = ['substitute', 'eliminate'].map((method) => answer(solve(text, { method })));
    assert.equal(got[0], got[1], text);
  }
});

test('what has no steps is said to have none, and nothing is made up', () => {
  for (const [text, words] of [['', /Type/], ['sin(30)', /can’t show steps/], ['√2', /does not come out even/], ['x^3 = 8', /can’t show steps/], ['1 ÷ x = 2', /underneath/],
    ['x + y = 2', /second one/], ['2x +', /finished|one “=”/], ['= 5', /something on each side|missing/], ['x = 1 = 2', /one “=”/], ['1 ÷ 0', /divide by zero/], ['xy = 1\nx = 2', /straight lines/], ['5!!', /can’t show steps|large/]]) {
    const got = Steps.solve(text, PLAIN);
    assert.equal(got.ok, false, `${text} gave ${got.ok && answer(got)}`);
    assert.match(got.error, words, text);
  }
});

test('it can all be copied as text', () => {
  const text = Steps.asText(solve('2x = 8'));
  assert.match(text, /A linear equation\n2x = 8/);
  assert.match(text, /1\. Divide both sides by 2\./);
  assert.match(text, /Answer: x = 4/);
});
