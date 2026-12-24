// Tax estimates. The figures pinned here are the ones the IRS prints, or were worked out apart from the app's code.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Decimal = require('decimal.js');
const Tax = require('../src/renderer/tax.js');
const Money = require('../src/renderer/money.js');
const Calc = require('../src/renderer/engine.js');
const { store } = require('../src/main/store.js');

const how = Calc.style();
const cent = (x) => x.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
const run = (tool, texts, opts = {}) => Money.run(tool, texts, { how, ...opts });
const lines = (got) => { assert.ok(got.ok, got.error || String(got.missing)); return Object.fromEntries(got.lines); };

test('the rate tables give the tax the IRS prints at the start of every bracket (Rev. Proc. 2025-32)', () => {
  const printed = {
    single: ['1240', '5800', '17966', '41024', '58448', '192979.25'],
    mfj: ['2480', '11600', '35932', '82048', '116896', '206583.50'],
    hoh: ['1770', '7740', '16155', '39207', '56631', '191171'],
    mfs: ['1240', '5800', '17966', '41024', '58448', '103291.75'],
  };
  for (const [status, taxes] of Object.entries(printed)) {
    Tax.year.brackets[status].slice(0, 6).forEach(([top], i) => {
      assert.ok(Tax.bracketTax(status, new Decimal(top), cent).tax.eq(taxes[i]), `${status} at ${top}: ${Tax.bracketTax(status, new Decimal(top), cent).tax}`);
    });
  }
});

test('a single person with wages: standard deduction, brackets, refund', () => {
  // 75,000 - 16,100 = 58,900. Tax: 1,240 + 38,000 × 12% + 8,500 × 22% = 7,670.
  const got = run('incometax', { status: 'single', wages: '75000', withheld: '8000' });
  const l = lines(got);
  assert.equal(l['Taxable income'], '58900.00');
  assert.equal(l['Federal tax for the year'], '7670.00');
  assert.equal(l['Refund expected'], '330.00');
  assert.equal(l['Highest bracket reached'], '22%');
  assert.deepEqual(got.table.rows, [['10%', '12400.00', '1240.00'], ['12%', '38000.00', '4560.00'], ['22%', '8500.00', '1870.00']]);
  assert.ok(got.notes.some((n) => /Not worked out/.test(n)));
});

test('self-employment: the tax, half of it back, and the business income deduction', () => {
  // 60,000 × 0.9235 = 55,410. Social Security 6,870.84, Medicare 1,606.89, together 8,477.73; half 4,238.87 (half a cent up).
  // AGI 55,761.13. Less 16,100 = 39,661.13. Deduction: 20% of the smaller of 55,761.13 and 39,661.13 = 7,932.23.
  // Taxable 31,728.90. Tax 1,240 + 19,328.90 × 12% = 3,559.47. Total 12,037.20.
  const l = lines(run('incometax', { status: 'single', profit: '60000' }));
  assert.equal(l['Self-employment tax'], '8477.73');
  assert.equal(l['less half the self-employment tax'], '4238.87');
  assert.equal(l['Adjusted gross income'], '55761.13');
  assert.equal(l['less the business income deduction'], '7932.23');
  assert.equal(l['Taxable income'], '31728.90');
  assert.equal(l['Income tax by the brackets'], '3559.47');
  assert.equal(l['Federal tax for the year'], '12037.20');
  // Under $400 of net earnings there is no self-employment tax; the wage base stops Social Security.
  assert.equal(lines(run('incometax', { status: 'single', profit: '433' }))['Self-employment tax'], undefined);
  const high = Tax.selfEmployment('single', new Decimal(184500), new Decimal(10000), cent);
  assert.ok(high.socialSecurity.isZero());
  assert.equal(high.medicare.toFixed(2), '267.82');
  // Additional Medicare: wages under the threshold, self-employment taking it over. 0.9% × (92,350 - 50,000).
  assert.equal(Tax.selfEmployment('single', new Decimal(150000), new Decimal(100000), cent).additional.toFixed(2), '381.15');
});

test('the senior deduction shrinks by 6 percent, is per person, and needs a joint return for the married', () => {
  // Joint, both over 65, AGI 170,000: each 6,000 - 6% × 20,000 = 4,800. Standard 32,200 + 2 × 1,650.
  const joint = lines(run('incometax', { status: 'mfj', wages: '170000', older: '2' }));
  assert.equal(joint['less the senior deduction'], '9600.00');
  assert.equal(joint['less the standard deduction'], '35500.00');
  assert.equal(lines(run('incometax', { status: 'mfs', wages: '50000', older: '1' }))['less the senior deduction'], undefined);
  assert.equal(lines(run('incometax', { status: 'single', wages: '175000', older: '2' }))['less the senior deduction'], undefined, 'all gone at 175,000, and one person counts once');
  assert.equal(lines(run('incometax', { status: 'single', wages: '50000', older: '1', blind: '1' }))['less the standard deduction'], '20200.00');
});

test('quarterly payments: the smaller of this year’s 90% and last year’s share, with the four dates', () => {
  const day = new Date(2026, 8, 1);       // 1 September 2026
  // Total 12,037.20 (above): 90% is 10,833.48; last year 8,000 is smaller. Quarters of 2,000.
  const got = run('quarterly', { status: 'single', profit: '60000', priorTax: '8000', priorIncome: '50000' }, { today: day });
  assert.deepEqual(got.lines.slice(0, 4), [
    ['Payment 1, due 15 April 2026 (date passed)', '2000.00'], ['Payment 2, due 15 June 2026 (date passed)', '2000.00'],
    ['Payment 3, due 15 September 2026', '2000.00'], ['Payment 4, due 15 January 2027', '2000.00'],
  ]);
  const l = lines(got);
  assert.equal(l['To be paid during the year'], '8000.00');
  assert.equal(l['100% of last year’s tax'], '8000.00');
  // Over $150,000 last year: 110%.
  assert.equal(lines(run('quarterly', { status: 'single', profit: '60000', priorTax: '8000', priorIncome: '150001' }))['110% of last year’s tax'], '8800.00');
  // Without last year: 90%, and the last payment takes the odd cents.
  const plain = run('quarterly', { status: 'single', profit: '60000' }, { today: day });
  assert.deepEqual(plain.lines.slice(0, 4).map((l2) => l2[1]), ['2708.37', '2708.37', '2708.37', '2708.37']);
  assert.equal(lines(run('quarterly', { status: 'single', wages: '75000', withheld: '7000' }))['Estimated payments'], 'None needed', 'less than $1,000 owed');
  assert.equal(run('quarterly', { status: 'single', profit: '1', priorTax: '5' }).field, 'priorIncome');
});

test('a paycheck: withholding, Social Security, Medicare, and what comes home', () => {
  // 3,000 every two weeks, 150 retirement, 100 health. FICA pay 2,900; taxed 2,750 → 71,500 a year - 16,100 = 55,400.
  // Tax 1,240 + 4,560 + 5,000 × 22% = 6,900 → 265.38. Social Security 179.80, Medicare 42.05.
  const l = lines(run('paycheck', { status: 'single', gross: '3000', periods: '26', retirement: '150', cafeteria: '100' }));
  assert.equal(l['Federal income tax'], '265.38');
  assert.equal(l['Social Security'], '179.80');
  assert.equal(l['Medicare'], '42.05');
  assert.equal(l['Take-home pay, each paycheck'], '2262.77');
  assert.deepEqual(run('paycheck', { status: 'single' }).missing, ['Pay before anything is taken, each paycheck']);
});

test('nothing typed asks for income; saved figures are kept by name and deleted all at once', () => {
  assert.deepEqual(run('incometax', {}).missing, ['wages, profit or other income']);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-tax-'));
  try {
    const files = store(folder);
    assert.deepEqual(files.scenarios(), []);
    files.saveScenarios([{ name: 'Mine', tool: 'incometax', values: { wages: '5', odd: 3 } }, { name: '', tool: 'x', values: {} }, 'junk']);
    assert.deepEqual(files.scenarios(), [{ name: 'Mine', tool: 'incometax', values: { wages: '5' } }]);
    files.saveScenarios([]);
    assert.equal(fs.existsSync(path.join(folder, 'scenarios.json')), false);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
