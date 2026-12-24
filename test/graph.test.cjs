// Formulas in x, and what is read off their curves.
const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../src/renderer/engine.js');
const Graph = require('../src/renderer/graph-math.js');

const PLAIN = { decimal: '.', group: '' };
const fx = (text, options, how = PLAIN) => {
  const got = Graph.formula(text, how, options);
  assert.ok(got.ok, `${text}: ${got.error}`);
  return got.f;
};
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-6, `${why || ''} ${a} is not ${b}`);

test('a formula reads as a sum does, with x as the variable', () => {
  for (const [text, x, y] of [
    ['y = 2x + 1', 3, 7], ['f(x) = x^2 - 4', 3, 5], ['x²', -3, 9], ['2(x + 1)', 2, 6], ['x(x+1)', 3, 12], ['xx', 3, 9], ['2πx', 1, 2 * Math.PI],
    ['-x^2', 3, -9], ['√x', 9, 3], ['√(x+1)', 8, 3], ['sin(x)', Math.PI / 2, 1], ['ln(e^x)', 2.5, 2.5], ['x% of 200', 10, 20],
    ['200 + x%', 10, 220], ['3!x', 2, 12], ['1 ÷ 2 × x', 8, 4], ['10^x', 3, 1000], ['abs(x)', -4, 4], ['X + 1', 1, 2],
  ]) near(fx(text)(x), y, text);
  near(fx('x^(1÷3)')(-8), -2, 'the real cube root');
  near(fx('x^(2÷3)')(-8), 4);
  assert.ok(Number.isNaN(fx('x^0.5')(-4)));
  near(fx('sin(x)', { angle: 'deg' })(90), 1);
  near(fx('asin(x)', { angle: 'deg' })(1), 90);
});

test('a decimal comma and a named number work as they do in a sum', () => {
  near(fx('0,5x + 1', {}, { decimal: ',', group: '' })(4), 3);
  const constants = Calc.readConstants([['rate', '1.5'], ['vat', '20%']]);
  near(fx('rate × x', { constants })(4), 6);
  near(fx('x + vat', { constants })(100), 120);
});

test('what cannot be drawn is said in words', () => {
  for (const [text, words] of [['', /formula with x/], ['y =', /formula with x/], ['x = 3', /y = /], ['x + y', /Only x/], ['x!', /Factorial/],
    ['1 ÷ 2x', /two ways/], ['2 +', /finished/], ['(x', /bracket/], ['sin x', /Put “\(”/], ['x + z', /don’t know/], ['sinx', /Put “\(”/], ['x) ', /too many/]]) {
    const got = Graph.formula(text, PLAIN);
    assert.equal(got.ok, false, text);
    assert.match(got.error, words, text);
  }
});

test('zeros, including a touch, and no zero at a jump', () => {
  assert.deepEqual(Graph.zeros(fx('x^2 - 4'), -10, 10), [-2, 2]);
  assert.deepEqual(Graph.zeros(fx('x^2'), -10, 10), [0]);
  assert.deepEqual(Graph.zeros(fx('(x-1)^2'), -10, 10), [1]);
  assert.deepEqual(Graph.zeros(fx('1÷x'), -10, 10), []);
  assert.deepEqual(Graph.zeros(fx('x^2 + 1'), -10, 10), []);
  assert.equal(Graph.zeros(fx('0x'), -10, 10), null);
  const sine = Graph.zeros(fx('sin(x)'), -7, 7);
  assert.equal(sine.length, 5);
  near(sine[3], Math.PI);
});

test('high and low points, and none at a break', () => {
  const [low] = Graph.turns(fx('x^2 - 2x'), -10, 10);
  assert.deepEqual([low.x, low.y, low.high], [1, -1, false]);
  const cubic = Graph.turns(fx('x^3 - 3x'), -10, 10);
  assert.deepEqual(cubic.map((p) => [p.x, p.y, p.high]), [[-1, 2, true], [1, -2, false]]);
  assert.deepEqual(Graph.turns(fx('1÷x'), -10, 10), []);
  assert.deepEqual(Graph.turns(fx('1÷x^2'), -10, 10), []);
});

test('where two curves cross', () => {
  assert.deepEqual(Graph.crossings(fx('x^2'), fx('x + 2'), -10, 10), [{ x: -1, y: 1 }, { x: 2, y: 4 }]);
  assert.deepEqual(Graph.crossings(fx('x'), fx('x + 1'), -10, 10), []);
  assert.equal(Graph.crossings(fx('2x'), fx('x + x'), -10, 10), null);
});

test('the curve is broken where it has no value or jumps, and not where it is only steep', () => {
  assert.equal(Graph.runs(fx('1÷x'), -10, 10, 20).length, 2);
  assert.equal(Graph.runs(fx('tan(x)'), -4, 4, 20).length, 3);
  assert.equal(Graph.runs(fx('1000x'), -10, 10, 20).length, 1);
  assert.equal(Graph.runs(fx('x^3'), -10, 10, 20).length, 1);
  const root = Graph.runs(fx('√x'), -10, 10, 20);
  assert.equal(root.length, 1);
  near(root[0][0][0], 0, 'it starts at the edge');
});

test('the shape in order', () => {
  assert.deepEqual(Graph.shape(fx('x^2'), -10, 10).parts, ['falls', 'rises']);
  assert.deepEqual(Graph.shape(fx('3'), -10, 10).parts, ['level']);
  const root = Graph.shape(fx('√x'), -10, 10);
  assert.deepEqual(root.parts, ['rises']);
  assert.equal(root.none.length, 1);
  assert.equal(Graph.shape(fx('1÷x'), -10, 10).runs, 2);
});

test('grid steps are 1, 2 or 5 times a power of ten', () => {
  assert.equal(Graph.gridStep(20, 10), 2);
  assert.equal(Graph.gridStep(1, 10), 0.1);
  assert.equal(Graph.gridStep(7000, 10), 500);
});
