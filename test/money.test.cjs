'use strict';
// The money screens' arithmetic. The figures pinned here were worked out a second time with Python's decimal module,
// apart from this code.
const test = require('node:test');
const assert = require('node:assert');
const Money = require('../src/renderer/money.js');
const Calc = require('../src/renderer/engine.js');

const how = Calc.style();
const run = (tool, texts, opts = {}) => Money.run(tool, texts, { how, ...opts });
const lines = (got) => { assert.ok(got.ok, got.error || String(got.missing)); return Object.fromEntries(got.lines); };

test('a 30-year loan: the payment, the totals, and a schedule that ends at nothing', () => {
  const got = run('loan', { amount: '200000', rate: '6', length: '30', unit: 'years' });
  assert.deepStrictEqual(lines(got), { 'Monthly payment': '1199.10', 'Total interest': '231677.04', 'Total paid': '431677.04', 'Paid off in': '30 years' });
  assert.strictEqual(got.table.rows.length, 360);
  assert.deepStrictEqual(got.table.rows[0], ['1', '1199.10', '1000.00', '199.10', '199800.90']);
  assert.deepStrictEqual(got.table.rows[359].slice(0, 2), ['360', '1200.14']);
  assert.strictEqual(got.table.rows[359][4], '0.00');
  const principal = got.table.rows.reduce((sum, r) => sum + Math.round(Number(r[3]) * 100), 0);
  assert.strictEqual(principal, 20000000, 'the principal paid is exactly what was borrowed, to the cent');
});

test('paying extra: each month, or once, shortens the loan and says by how much', () => {
  const monthly = lines(run('loan', { amount: '200000', rate: '6', length: '360', unit: 'months', extra: '200' }));
  assert.strictEqual(monthly['Total interest'], '151876.18');
  assert.strictEqual(monthly['Each month with the extra'], '1399.10');
  assert.strictEqual(monthly['Paid off in'], '21 years');
  assert.strictEqual(monthly['Interest saved by paying extra'], '79800.86');
  assert.strictEqual(monthly['Sooner by'], '9 years');
  const once = lines(run('loan', { amount: '200000', rate: '6', length: '30', lump: '10000', lumpMonth: '12' }));
  assert.strictEqual(once['Total interest'], '190632.68');
  assert.strictEqual(once['Paid off in'], '26 years and 6 months');
  assert.match(run('loan', { amount: '200000', rate: '6', length: '30', lump: '10000' }).error, /which month/);
  assert.match(run('loan', { amount: '200000', rate: '6', length: '30', lump: '1', lumpMonth: '361' }).error, /from 1 to 360/);
});

test('a short loan, one with no interest, and one whose payment barely covers the interest', () => {
  assert.strictEqual(lines(run('loan', { amount: '10000', rate: '5', length: '1' }))['Total interest'], '272.89');
  const free = run('loan', { amount: '100', rate: '0', length: '3', unit: 'months' });
  assert.deepStrictEqual(free.table.rows.map((r) => r[1]), ['33.33', '33.33', '33.34']);
  const dear = run('loan', { amount: '100000', rate: '30', length: '100' });
  assert.match(dear.notes.join(' '), /barely covers the interest/);
});

test('savings, with interest added each month or each year', () => {
  const at = (more) => lines(run('savings', { start: '1000', rate: '12', length: '1', ...more }))['At the end'];
  assert.strictEqual(at({ every: 'month' }), '1126.84');
  assert.strictEqual(at({ every: 'year' }), '1120.00');
  assert.deepStrictEqual(lines(run('savings', { deposit: '100', rate: '6', length: '10' })), { 'At the end': '16387.98', 'You put in': '12000.00', 'Interest earned': '4387.98' });
  // A part year at the end still gets its interest.
  assert.strictEqual(lines(run('savings', { start: '500', deposit: '100', rate: '6', length: '30', unit: 'months', every: 'year' }))['At the end'], '3802.33');
  assert.deepStrictEqual(run('savings', { rate: '5', length: '1' }).missing, ['a starting amount or a monthly amount']);
});

test('the rounding rule is the one chosen, and the screen is told which', () => {
  const half = run('discount', { price: '0.25', percent: '50' });
  const bank = run('discount', { price: '0.25', percent: '50' }, { rounding: 'half-even' });
  assert.strictEqual(lines(half)['You save'], '0.13');
  assert.strictEqual(lines(bank)['You save'], '0.12');
  assert.match(half.notes.at(-1), /half a cent goes up/);
  assert.match(bank.notes.at(-1), /bank rounding/);
});

test('percent change, discount, tip and sales tax', () => {
  assert.deepStrictEqual(lines(run('change', { from: '80', to: '100' })), { Increase: '25%', Difference: '20' });
  assert.deepStrictEqual(lines(run('change', { from: '150', to: '100' })), { Decrease: '≈ 33.33%', Difference: '50' });
  assert.match(run('change', { from: '0', to: '5' }).error, /no percent change from nothing/);
  assert.deepStrictEqual(lines(run('discount', { price: '79.99', percent: '15%' })), { 'You pay': '67.99', 'You save': '12.00' });
  assert.deepStrictEqual(lines(run('tip', { bill: '48.60', percent: '18' })), { 'Total with tip': '57.35', Tip: '8.75' });
  assert.deepStrictEqual(lines(run('tax', { price: '19.99', rate: '8.25' })), { 'Total with tax': '21.64', Tax: '1.65' });
  assert.deepStrictEqual(lines(run('tax', { price: '120', rate: '20', way: 'included' })), { 'Before tax': '100.00', Tax: '20.00' });
  assert.match(run('discount', { price: '5', percent: '101' }).error, /no more than 100/);
});

test('splitting a bill says who pays the odd cents, and the shares add up', () => {
  assert.deepStrictEqual(lines(run('split', { total: '100', people: '3' })), { '1 person pays': '33.34', '2 people pay': '33.33', Total: '100.00' });
  assert.deepStrictEqual(lines(run('split', { total: '90', percent: '10', people: '3' })), { 'Each pays': '33.00', Total: '99.00', 'of which tip': '9.00' });
  assert.match(run('split', { total: '10', people: '2.5' }).error, /whole number of people/);
});

test('unit price, alone or beside a second one', () => {
  assert.deepStrictEqual(lines(run('unitprice', { price: '3', amount: '12' })), { 'Price for one': '0.25' });
  const two = lines(run('unitprice', { price: '4.50', amount: '500', price2: '8', amount2: '1000' }));
  assert.deepStrictEqual(two, { 'First, for one': '0.009', 'Second, for one': '0.008', Cheaper: 'The second, by ≈ 11.11%' });
  assert.match(run('unitprice', { price: '4', amount: '1', price2: '5' }).error, /how much you get for the second/);
});

test('a box takes a sum or a named number, in the person’s own marks', () => {
  const constants = Calc.readConstants([['vat', '20%'], ['rent', '1200']]);
  assert.strictEqual(lines(run('tax', { price: 'rent + 100', rate: 'vat' }, { constants }))['Total with tax'], '1560.00');
  const comma = Calc.style({ decimal: 'comma', thousands: 'mark' });
  const got = run('tip', { bill: '1.234,50', percent: '10' }, { how: comma });
  assert.strictEqual(lines(got)['Total with tip'], '1.357,95');
  assert.strictEqual(got.copy, '1.357,95');
});

test('what is empty, and what cannot be used, is said by the box’s name', () => {
  assert.deepStrictEqual(run('loan', {}).missing, ['Amount borrowed', 'Interest rate a year (%)', 'Length']);
  assert.deepStrictEqual(run('loan', { amount: 'abc', rate: '5', length: '1' }).field, 'amount');
  assert.match(run('loan', { amount: '-5', rate: '5', length: '1' }).error, /Amount borrowed: it can’t be below nothing/);
  assert.match(run('loan', { amount: '50%', rate: '5', length: '1' }).error, /a % doesn’t go here/);
  assert.match(run('loan', { amount: '1', rate: '5', length: '101' }).error, /whole months/);
  assert.match(run('loan', { amount: '1e13', rate: '5', length: '1' }).error, /more than these screens take/);
  assert.match(run('tip', { bill: '5 km', percent: '1' }).error, /Bill: /);
});

test('the schedule as text to paste, and as a file a spreadsheet opens', () => {
  const got = run('loan', { amount: '100', rate: '0', length: '2', unit: 'months' });
  assert.strictEqual(Money.tableText(got.table, how), 'Month\tPayment\tInterest\tPrincipal\tBalance\r\n1\t50.00\t0.00\t50.00\t50.00\r\n2\t50.00\t0.00\t50.00\t0.00\r\n');
  assert.strictEqual(Money.tableText(got.table, how, 'file').split('\r\n')[1], '1,50.00,0.00,50.00,50.00');
  assert.strictEqual(Money.tableText(got.table, Calc.style({ decimal: 'comma' }), 'file').split('\r\n')[1], '1;50,00;0,00;50,00;50,00');
  assert.match(Money.asText('loan', { amount: '100', rate: '0', length: '2', unit: 'months' }, got), /^Loan or mortgage\nAmount borrowed: 100\nInterest rate a year \(%\): 0\nLength: 2\nCounted in: Months\n\nMonthly payment: 50\.00/);
});
