// Date sums, checked against the calendar and against counting one day at a time.
const test = require('node:test');
const assert = require('node:assert/strict');
const Dates = require('../src/renderer/dates.js');

const lines = (given, today) => { const got = Dates.run(given, today); assert.ok(got.ok, got.error); return Object.fromEntries(got.lines); };

test('between two dates: days, the calendar way, weeks and working days', () => {
  const l = lines({ from: '2026-12-23', to: '2027-12-31' });
  assert.equal(l.Days, '373');
  assert.equal(l['Years, months and days'], '1 year, 8 days');
  assert.equal(l['Weeks and days'], '53 weeks, 2 days');
  assert.equal(l.From, 'Wednesday, 23 December 2026');
  assert.equal(lines({ from: '2028-02-01', to: '2028-03-01' }).Days, '29');
  // 31 January to 1 March: a month takes it to 28 February, and one day more.
  assert.equal(lines({ from: '2027-01-31', to: '2027-03-01' })['Years, months and days'], '1 month, 1 day');
  assert.equal(lines({ from: '2026-12-23', to: '2026-12-23' }).Days, '0');
  assert.equal(lines({ from: '2026-12-23', to: '2026-12-23', count: 'yes' }).Days, '1');
  assert.match(Dates.run({ from: '2027-01-01', to: '2026-01-01' }).notes[0], /earlier/);
});

test('working days match counting them one at a time', () => {
  const start = Date.UTC(2026, 11, 21);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  for (let shift = 0; shift < 7; shift += 1) {
    for (let length = 0; length < 30; length += 1) {
      const a = start + shift * 86400000;
      let expected = 0;
      for (let i = 0; i < length; i += 1) if (![0, 6].includes(new Date(a + i * 86400000).getUTCDay())) expected += 1;
      assert.equal(lines({ from: iso(a), to: iso(a + length * 86400000) })['Working days (Monday to Friday)'], String(expected), `${iso(a)} + ${length}`);
    }
  }
});

test('adding and taking away', () => {
  assert.equal(lines({ kind: 'add', from: '2027-01-31', months: '1' })['As numbers'], '2027-02-28');
  assert.equal(lines({ kind: 'add', from: '2028-02-29', years: '1' })['As numbers'], '2029-02-28');
  assert.equal(lines({ kind: 'add', from: '2026-12-23', days: '90' }).Date, 'Tuesday, 23 March 2027');
  assert.equal(lines({ kind: 'add', way: 'subtract', from: '2026-03-01', days: '1' })['As numbers'], '2026-02-28');
  assert.equal(lines({ kind: 'add', weeks: '2' }, '2026-12-23')['As numbers'], '2027-01-06');
  assert.equal(lines({ kind: 'add', from: '0099-12-31', days: '1' })['As numbers'], '0100-01-01');
});

test('what cannot be done is said in words', () => {
  assert.equal(Dates.run({ from: '2026-12-23' }).empty, true);
  assert.equal(Dates.run({ kind: 'add' }).empty, true);
  assert.match(Dates.run({ from: '2026-02-30', to: '2026-03-01' }).error, /not a date/);
  assert.match(Dates.run({ kind: 'add', from: '2026-01-01', days: '1.5' }).error, /whole number/);
  assert.match(Dates.run({ kind: 'add', from: '9999-12-31', days: '1' }).error, /past the years/);
  assert.match(Dates.run({ kind: 'add', from: '2026-01-01', years: '100000' }).error, /past the years/);
});
