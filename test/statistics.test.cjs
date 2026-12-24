// Statistics. The figures were worked by hand.
const test = require('node:test');
const assert = require('node:assert/strict');
const Statistics = require('../src/renderer/statistics.js');
const Calc = require('../src/renderer/engine.js');

const how = Calc.style();
const lines = (text, opts = {}) => { const got = Statistics.run(text, { how, ...opts }); assert.ok(got.ok, got.error); return Object.fromEntries(got.lines); };

test('one list: the middle, the spread and the rest', () => {
  // 2 4 4 4 5 5 7 9: mean 5, population deviation exactly 2.
  const l = lines('2, 4, 4, 4, 5, 5, 7, 9');
  assert.equal(l.Mean, '5');
  assert.equal(l.Median, '4.5');
  assert.equal(l.Sum, '40');
  assert.equal(l.Range, '7');
  assert.equal(l.Mode, '4 (3 times)');
  assert.equal(l['First quartile'], '4');
  assert.equal(l['Third quartile'], '5.5');
  assert.equal(l['Standard deviation (whole population)'], '2');
  assert.equal(l['Variance (sample)'], '≈ 4.571428571');
  assert.equal(lines('0.1\n0.2').Sum, '0.3');
  assert.equal(lines('2 8')['Geometric mean'], '4');
  assert.equal(lines('-1 5')['Geometric mean'], undefined);
  assert.equal(lines('7').Mode, 'No number repeats');
  assert.equal(lines('7')['Standard deviation (sample)'], undefined);
});

test('the number style decides what separates numbers', () => {
  const comma = Calc.style({ decimal: 'comma', thousands: 'mark' });
  assert.equal(Object.fromEntries(Statistics.run('1.000,5; 2,5 3', { how: comma }).lines).Sum, '1.006');
  const grouped = Calc.style({ thousands: 'mark' });
  assert.equal(Object.fromEntries(Statistics.run('1,000, 2,000 500', { how: grouped }).lines).Sum, '3,500');
  assert.match(Statistics.run('1,00 2', { how: grouped }).error, /one number/);
  assert.match(Statistics.run('4 five', { how }).error, /not a number/);
  // With no thousands mark chosen, a column copied from a spreadsheet is still read as thousands, and it says so.
  const column = Statistics.run('1,250\n900\n2,000.5', { how });
  assert.equal(Object.fromEntries(column.lines).Sum, '4150.5');
  assert.match(column.notes[0], /“1,250” was read as one number/);
  assert.equal(Object.fromEntries(Statistics.run('2,4,4,5', { how }).lines).Count, '4');
  assert.equal(Object.fromEntries(Statistics.run('2, 4, 4', { how }).lines).Count, '3');
  assert.equal(Object.fromEntries(Statistics.run('1.000 5', { how: Calc.style({ decimal: 'comma' }) }).lines).Sum, '1005');
  const spaced = Calc.style({ thousands: 'space' });
  assert.equal(Object.fromEntries(Statistics.run(`1${spaced.group}000 2`, { how: spaced }).lines).Count, '2');
  assert.equal(Statistics.run('  ', { how }).empty, true);
});

test('pairs: the least-squares line, how close it is, and a value read from it', () => {
  const l = lines('1 3\n2 5\n3 7', { kind: 'pairs', at: '10' });
  assert.equal(l['Line of best fit'], 'y = 1 + 2 x');
  assert.equal(l['Correlation r'], '1');
  assert.equal(l['y when x = 10'], '21');
  // x 1..4, y 2,4,5,8: slope 1.9, start 0, r² = 90.25/(5 × 18.75)... worked: Sxy 9.5, Sxx 5, Syy 18.75.
  const m = lines('1,2\n2,4\n3,5\n4,8', { kind: 'pairs' });
  assert.equal(m.Slope, '1.9');
  assert.equal(m['Where it crosses x = 0'], '0');
  assert.equal(m['r²'], '≈ 0.9626666667');
  assert.match(Statistics.run('1 2\n3', { how, kind: 'pairs' }).error, /Line 2/);
  assert.match(Statistics.run('1 2\n1 3', { how, kind: 'pairs' }).error, /same/);
  assert.match(Statistics.run('1 2', { how, kind: 'pairs' }).error, /two pairs/);
});
