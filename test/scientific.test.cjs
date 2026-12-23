'use strict';
// Powers, roots, logs, angles and factorials: exact where there is a fraction for an answer, marked ≈ where there isn't.
const test = require('node:test');
const assert = require('node:assert');
const Calc = require('../src/renderer/engine');

const show = (sum, options) => {
  const got = Calc.evaluate(sum, Calc.CANONICAL, options);
  if (!got.ok) return got.code;
  const f = Calc.format(got.value, 10, Calc.style(), got.approx);
  return f.exact ? f.text : `≈ ${f.text}`;
};
const all = (cases, options) => { for (const [sum, want] of cases) assert.equal(show(sum, options), want, sum); };

test('powers', () => {
  all([['2^10', '1024'], ['2^3^2', '512'], ['-2^2', '-4'], ['(-2)^2', '4'], ['2^-2', '0.25'], ['0^0', '1'], ['0^-1', 'divide-by-zero'],
    ['8^(1÷3)', '2'], ['4^0.5', '2'], ['(-8)^(1÷3)', '-2'], ['(-4)^0.5', 'domain'], ['5²', '25'], ['2³+1', '9'], ['2^0.5', '≈ 1.4142135624'],
    ['10^100000', 'too-big'], ['9^9^9', 'too-big'], ['1.5^2', '2.25'], ['1^1000000000', '1'], ['50% of 2^3', '4'], ['200 + 10%', '220']]);
});

test('roots, and what is left exact', () => {
  all([['√9', '3'], ['sqrt(2)', '≈ 1.4142135624'], ['√2 × √2', '≈ 2'], ['√2 × √2 − 2', '≈ 0'], ['√(1÷4)', '0.5'], ['√(9', '3'], ['√2^2', '2'], ['∛27', '3'], ['∛-8', 'unfinished'], ['∛(-8)', '-2'],
    ['√(-1)', 'domain'], ['3√4', '6'], ['abs(-3)', '3']]);
});

test('logarithms and constants', () => {
  all([['ln(1)', '0'], ['log(1000)', '3'], ['log(0.001)', '-3'], ['log(2)', '≈ 0.3010299957'], ['ln(e)', '≈ 1'], ['π', '≈ 3.1415926536'],
    ['2π', '≈ 6.2831853072'], ['pi × 2', '≈ 6.2831853072'], ['e^0', '≈ 1'], ['ln(0)', 'domain'], ['log(-1)', 'domain'], ['1e3', '1000'], ['2e', '≈ 5.4365636569']]);
});

test('angles in degrees are exact where they can be', () => {
  all([['sin(30)', '0.5'], ['cos(60)', '0.5'], ['sin(180)', '0'], ['cos(90)', '0'], ['tan(45)', '1'], ['tan(90)', 'domain'], ['sin(-30)', '-0.5'],
    ['sin(390)', '0.5'], ['sin(45)', '≈ 0.7071067812'], ['asin(0.5)', '30'], ['acos(0.5)', '60'], ['atan(1)', '45'], ['asin(2)', 'domain'], ['sin(30', '0.5']]);
});

test('angles in radians', () => {
  all([['sin(0)', '0'], ['cos(0)', '1'], ['sin(π)', '≈ 0'], ['cos(π)', '≈ -1'], ['tan(π÷2)', 'domain'], ['sin(1)', '≈ 0.8414709848']], { angle: 'rad' });
});

test('hyperbolic functions and factorials', () => {
  all([['sinh(0)', '0'], ['cosh(0)', '1'], ['tanh(1)', '≈ 0.761594156'], ['asinh(1)', '≈ 0.881373587'], ['acosh(1)', '0'], ['atanh(1)', 'domain'],
    ['5!', '120'], ['0!', '1'], ['3!!', '720'], ['(-1)!', 'domain'], ['2.5!', 'domain'], ['6000!', 'domain'], ['100!÷99!', '100']]);
});

test('very large and very small approximate answers are written with an exponent', () => {
  all([['√2 × 1e30', '≈ 1.4142135624e+30'], ['√2 × 1e-30', '≈ 1.4142135624e-30']]);
});

test('an approximate answer stays approximate when it is put back', () => {
  const root = Calc.evaluate('√2');
  const carried = Calc.literal(root.value, Calc.style(), root.approx);
  assert.match(carried, /^≈1\.41421356/);
  const again = Calc.evaluate(`${carried} + 1`);
  assert.equal(again.approx, true);
  const minus = Calc.evaluate('0 − √2');
  assert.equal(Calc.evaluate(Calc.literal(minus.value, Calc.style(), true)).approx, true);
  assert.equal(Calc.evaluate(Calc.literal(Calc.evaluate('1÷3').value, Calc.style())).approx, false);
});

test('plus or minus takes the function with its bracket, and a constant', () => {
  assert.equal(Calc.toggleSign('sin(30)'), '−sin(30)');
  assert.equal(Calc.toggleSign('2 + sin(30)'), '2 + (−sin(30))');
  assert.equal(Calc.toggleSign('−sin(30)'), 'sin(30)');
  assert.equal(Calc.toggleSign('2 × π'), '2 × (−π)');
  assert.equal(Calc.toggleSign('≈1.5'), '−≈1.5');
});

test('which sums depend on degrees or radians', () => {
  for (const sum of ['sin(1)', 'atan(1) + 2', 'cos(π)']) assert.equal(Calc.usesAngle(sum), true, sum);
  for (const sum of ['sinh(1)', 'atanh(0.5)', '2 + 2', 'ln(3)']) assert.equal(Calc.usesAngle(sum), false, sum);
});
