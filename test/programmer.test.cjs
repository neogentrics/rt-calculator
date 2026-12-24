// Programmer mode, checked against JavaScript's own BigInt arithmetic where it can be.
const test = require('node:test');
const assert = require('node:assert/strict');
const Programmer = require('../src/renderer/programmer.js');

const lines = (text, opts) => { const got = Programmer.run(text, opts); assert.ok(got.ok, `${text}: ${got.error}`); return Object.fromEntries(got.lines); };

test('a number in four ways, and the bases it can be typed in', () => {
  assert.deepEqual(lines('255', { width: 16 }), { Decimal: '255', Hex: '0x 00FF', Octal: '0o 377', Binary: '0000 0000 1111 1111' });
  for (const typed of ['0xFF', '0b1111_1111', '0o377', '255']) assert.equal(lines(typed).Decimal, '255');
  assert.equal(lines('65')['As a character'], 'A');
});

test('operations bind as they do in C', () => {
  assert.equal(lines('1 + 2 * 3').Decimal, '7');
  assert.equal(lines('1 << 2 + 1').Decimal, '8');
  assert.equal(lines('6 & 3 | 8').Decimal, '10');
  assert.equal(lines('12 xor 10').Decimal, '6');
  assert.equal(lines('not 0').Decimal, '-1');
  assert.equal(lines('~5 and 0xF').Decimal, '10');
  assert.equal(lines('(7 − 10) ÷ 2').Decimal, '-1');
  assert.equal(lines('17 mod 5').Decimal, '2');
  assert.equal(lines('6 x 7').Decimal, '42');
  assert.match(Programmer.run('7 / 2').notes.join(' '), /whole part/);
});

test('a word of 8 to 64 bits, signed or not, says when the answer does not fit', () => {
  const over = Programmer.run('127 + 1', { width: 8 });
  assert.equal(over.copy, '-128');
  assert.match(over.notes[0], /does not fit/);
  assert.equal(Programmer.run('127 + 1', { width: 8, signed: false }).copy, '128');
  assert.match(Programmer.run('0xFF', { width: 8 }).notes[0], /negative/);
  assert.equal(Programmer.run('-1', { width: 64, signed: false }).copy, '18446744073709551615');
  assert.equal(lines('-1', { width: 32 }).Hex, '0x FFFF FFFF');
  let a = 0x123456789n;
  for (let i = 0; i < 200; i += 1) {
    const b = BigInt(i * 7919 + 1);
    a = BigInt.asUintN(60, a * 31n + b);
    assert.equal(Programmer.run(`(${a} * ${b} + ${a}) xor (${a} >> 3)`, { width: 64, signed: false }).copy, String(BigInt.asUintN(64, (a * b + a) ^ (a >> 3n))));
  }
});

test('what cannot be done is said in words', () => {
  for (const [typed, why] of [['1.5', /Whole numbers/], ['2 ^ 3', /write xor/], ['1 / 0', /divide by zero/], ['(1', /not closed/], ['1)', /no “\(”/], ['1 2', /between/],
    ['nand 1', /isn’t something/], ['1 << 99999', /0 to 4096/], ['1 << 4096', /too large/], [`${'('.repeat(200)}1`, /too many/], ['1 +', /missing/], ['& 1', /before/]]) {
    const got = Programmer.run(typed);
    assert.equal(got.ok, false, typed);
    assert.match(got.error, why, typed);
  }
  assert.equal(Programmer.run('').empty, true);
});
