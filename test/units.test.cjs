'use strict';
// Unit conversion, named numbers and What's new. The expected answers are written from the definitions themselves
// (NIST SP 811 and Handbook 44), worked by hand, not read from the table being tested.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Calc = require('../src/renderer/engine.js');
const Units = require('../src/renderer/units.js');
const whatsNew = require('../src/main/whats-new.js');

const answer = (sum, options) => {
  const got = Calc.evaluate(sum, Calc.style(), options);
  if (!got.ok) return got.error;
  const f = Calc.format(got.value, 10, Calc.style(), got.approx);
  return `${f.text}${got.unit ? ` ${got.unit.sym}` : ''}`;
};

test('conversions are exact from the official definitions', () => {
  const expected = {
    '1 in in cm': '2.54 cm',
    '1 ft in in': '12 in',
    '1 yd in ft': '3 ft',
    '1 mi in ft': '5280 ft',
    '1 mi in km': '1.609344 km',
    '1 nmi in m': '1852 m',
    '5 km in miles': '3.1068559612 mi',
    '1 lb in g': '453.59237 g',
    '1 lb in oz': '16 oz',
    '1 st in lb': '14 lb',
    '1 US ton in lb': '2000 lb',
    '1 long ton in lb': '2240 lb',
    '1 gal in in³': '231 in³',
    '1 gal in qt': '4 qt',
    '1 qt in cup': '4 cup',
    '1 cup in tbsp': '16 tbsp',
    '1 tbsp in tsp': '3 tsp',
    '1 fl oz in tbsp': '2 tbsp',
    '1 imp gal in imp fl oz': '160 imp fl oz',
    '1 m³ in L': '1000 L',
    '100 °C in °F': '212 °F',
    '32 °F in °C': '0 °C',
    '-40 C to F': '-40 °F',
    '0 K in °C': '-273.15 °C',
    '1 ac in ft²': '43560 ft²',
    '1 mi² in ac': '640 ac',
    '1 ha in m2': '10000 m²',
    '36 km/h in m/s': '10 m/s',
    '1 kn in km/h': '1.852 km/h',
    '60 mph in ft/s': '88 ft/s',
    '1 weeks in h': '168 h',
    '1 year in days': '365.25 days',
    '1 GB in MB': '1000 MB',
    '1 GiB in MiB': '1024 MiB',
    '8 Mb in MB': '1 MB',
    '1 kWh in MJ': '3.6 MJ',
    '1 kcal in J': '4184 J',
    '1 Cal in cal': '1000 cal',
    '1 atm in kPa': '101.325 kPa',
    '760 torr in atm': '1 atm',
    '1 inHg in mmHg': '25.4 mmHg',
    '1 bar in hPa': '1000 hPa',
  };
  for (const [sum, result] of Object.entries(expected)) assert.equal(answer(sum), result, sum);
});

test('every unit converts to its category’s first unit and back to what it was', () => {
  for (const unit of Units.UNITS) {
    const first = Units.UNITS.find((u) => u.cat === unit.cat);
    const there = Calc.evaluate(`7 ${unit.sym} in ${first.sym}`);
    assert.ok(there.ok, `${unit.sym}: ${there.error}`);
    const back = Calc.evaluate(`${Calc.literal(there.value)} ${first.sym} in ${unit.sym}`);
    assert.ok(back.ok, `${unit.sym}: ${back.error}`);
    assert.equal(back.value.toString(), '7', unit.sym);
    assert.equal(Units.find(unit.plural), unit, unit.plural);
  }
});

test('the sum before the unit is worked out first, in any accepted spelling', () => {
  assert.equal(answer('(2 + 3) ft to m'), '1.524 m');
  assert.equal(answer('2 + 3 ft to m'), '1.524 m');
  assert.equal(answer('50% of 80 kg in grams'), '40000 g');
  assert.equal(answer('5km in mi'), '3.1068559612 mi');
  assert.equal(answer('5 mi → km'), '8.04672 km');
  assert.equal(answer('100C to F'), '212 °F');
  assert.equal(answer('5 cm in in'), '1.9685039370 in');
  assert.equal(answer('3 sq m in cm^2 ='), '30000 cm²');
  assert.equal(answer('5 KM in M'), '5000 m');
});

test('a conversion that can’t be done says why, in words', () => {
  const says = (sum, words) => assert.match(answer(sum), words, sum);
  says('5 km in kg', /length.*weight/);
  says('5 km', /add “in” and another unit/);
  says('km in mi', /Put a number in front/);
  says('5 km in xyz', /don’t know the unit “xyz”/);
  says('5 in m', /what unit the number is in/);
  says('1 mb in kb', /megabits.*megabytes/);
  says('5 km + 3 m in mi', /one conversion at a time/);
  says('1 ÷ 0 km in mi', /divide by zero/);
  // Ordinary sums are untouched.
  assert.equal(answer('2 + 2'), '4');
  assert.equal(answer('200 + 10%'), '220');
  assert.equal(Calc.toggleSign('5 mile'), '5 mile');
});

test('named numbers: used by name, kept as percents, written out for history', () => {
  const constants = Calc.readConstants([['vat', '20%'], ['rent', '1,200'], ['third', '(1÷3)'], ['bad', '1 ÷ 0'], ['m', '3']]);
  assert.deepEqual([...constants.keys()], ['vat', 'rent', 'third']);
  const is = (sum, result) => assert.equal(answer(sum, { constants }), result, sum);
  is('200 + vat', '240');
  is('vat of 50', '10');
  is('rent × 12', '14400');
  is('2rent', '2400');
  is('VAT of 100', '20');
  is('third × 3', '1');
  is('rent km in mi', '745.6454306848 mi');
  for (const [sum, written] of [['2rent + vat', '2 × 1200 + 20%'], ['third × 3', '(1÷3) × 3'], ['rent km in mi', '1200 km in mi'], ['1,500*2', '1,500*2'], ['1,000 + vat', '1,000 + 20%']]) {
    assert.equal(Calc.expand(sum, Calc.style(), constants), written, sum);
    assert.equal(answer(written), answer(sum, { constants }), written);
  }
});

test('a name that already means something is refused', () => {
  for (const name of ['pi', 'e', 'sin', 'of', 'in', 'x', 'x3', 'm', 'kg', 'mile', 'π', '2a', 'a b', '']) assert.notEqual(Calc.nameError(name), '', name);
  for (const name of ['vat', 'rent', 'tax2', 'my_rate', 'ärger']) assert.equal(Calc.nameError(name), '', name);
});

const LOG = `# Changelog

## Unreleased

- not a version

### 1.3.0 (today)

#### In short

- **Units.** They convert.

#### Every change

- Added: **units** ([#1](https://x.example/1)).

### 1.2.0 (before)

- Added: history.
`;

test('What’s new reads the versions and their points from the changelog', () => {
  const [newest, before] = whatsNew.parse(LOG);
  assert.deepEqual(newest, { version: '1.3.0', points: [{ title: 'Units.', text: 'They convert.' }], changes: ['Added: units.'] });
  assert.deepEqual(before, { version: '1.2.0', points: [], changes: ['Added: history.'] });
  assert.deepEqual(whatsNew.notesSince(LOG, '1.1.0', '1.3.0').map((e) => e.version), ['1.3.0', '1.2.0']);
  assert.deepEqual(whatsNew.notesSince(LOG, '', '1.3.0-rc.1').map((e) => e.version), ['1.3.0']);
  // The app's own changelog has this version, with its points.
  const own = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  const [mine] = whatsNew.notesSince(own, '', require('../package.json').version);
  assert.ok(mine && mine.points.length > 0 && mine.changes.length > 0, 'no notes for this version');
});

test('What’s new shows once after an update, and never on a first run or an older copy', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-notes-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'CHANGELOG.md'), LOG);
  const profile = (name, files = {}) => {
    const folder = path.join(root, name);
    fs.mkdirSync(folder);
    for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(folder, file), text);
    return folder;
  };
  const run = (folder, version) => whatsNew.create({ folder, root, version }).since(false);

  const first = profile('first');
  assert.equal(run(first, '1.3.0'), null);
  assert.equal(run(first, '1.3.0'), null);

  // Someone who used 1.2.0, which kept no record.
  const upgraded = profile('upgraded', { 'settings.json': '{}' });
  assert.deepEqual(run(upgraded, '1.3.0').entries.map((e) => e.version), ['1.3.0']);
  assert.equal(run(upgraded, '1.3.0'), null);
  assert.equal(run(upgraded, '1.2.0'), null);                          // gone back: nothing, and nothing forgotten
  assert.equal(run(upgraded, '1.3.0'), null);

  // Asked for by name, this version's notes, as often as wanted.
  assert.deepEqual(whatsNew.create({ folder: first, root, version: '1.3.0' }).since(true).entries.map((e) => e.version), ['1.3.0']);
});
