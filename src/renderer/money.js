'use strict';
// The money screens' arithmetic: loans, savings and everyday money. No floats: each box is worked out by the sum engine
// (so it takes a sum or a named number), the rest is decimal.js, and money is rounded to the cent by the rule the person
// chose, at the points where a bank or a till would round it. The screens only draw what `run` returns.
// The page loads this after engine.js; the tests load it with require.
(function (root) {
  const Decimal = typeof require === 'function' ? require('decimal.js') : root.Decimal;
  const Calc = typeof require === 'function' ? require('./engine.js') : root.Calc;
  const Tax = typeof require === 'function' ? require('./tax.js') : root.Tax;
  const D = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_EVEN });

  const RULES = {
    'half-up': { mode: Decimal.ROUND_HALF_UP, label: 'Half a cent goes up', said: 'Money is rounded to the cent; half a cent goes up.' },
    'half-even': { mode: Decimal.ROUND_HALF_EVEN, label: 'Bank rounding (to the even cent)', said: 'Money is rounded to the cent by bank rounding: half a cent goes to the even cent.' },
  };
  const MOST = new D('1e12');       // the largest amount these screens take
  const MAX_MONTHS = 1200;
  const MAX_PEOPLE = 1000;
  const MAX_TEXT = 200;             // characters in one box

  // What each box is: 'money' an amount, 'percent' a rate, 'quantity' how much of something, 'months' a length of time
  // (with the box's own years or months), 'people' a count, 'signed' an amount that may be below nothing. A box with
  // `choices` is a list. `optional` boxes may be left empty.
  const box = (id, label, type, more = {}) => ({ id, label, type, ...more });
  const length = [box('length', 'Length', 'months'), box('unit', 'Counted in', 'choice', { choices: [['years', 'Years'], ['months', 'Months']] })];

  // Money without cents. The list of rates says which currencies there are.
  const WHOLE = new Set(['JPY', 'KRW', 'ISK']);
  const currency = (id, label, first) => box(id, label, 'choice', { list: 'currencies', first, choices: [[first, first]] });

  // ---- The tax estimates' boxes (the arithmetic is tax.js, the figures tax-2026.js)

  const YEAR = Tax.year.year;
  const NOT_TAX_ADVICE = `An estimate from what you type, with the United States federal figures for tax year ${YEAR}. It is not tax advice and not a tax return, and RT Calculator is not the IRS. State and local taxes are not worked out.`;
  const statusBox = box('status', 'Filing status', 'choice', { choices: [['single', 'Single'], ['mfj', 'Married, filing together'], ['mfs', 'Married, filing separately'], ['hoh', 'Head of household']] });
  const count = (id, label) => box(id, label, 'choice', { choices: [['0', 'Nobody'], ['1', 'One person'], ['2', 'Both of us']] });
  const incomeBoxes = () => [
    statusBox,
    box('wages', 'Wages from a job, for the year', 'money', { optional: true }),
    box('profit', 'Self-employment profit (after expenses)', 'signed', { optional: true }),
    box('other', 'Other income taxed like wages (interest, say)', 'money', { optional: true }),
    box('adjustments', 'Adjustments to income (retirement, health insurance)', 'money', { optional: true }),
    box('itemized', 'Itemized deductions, to use if more than the standard', 'money', { optional: true }),
    box('deductions', 'Other deductions (tips, overtime, car loan interest)', 'money', { optional: true }),
    count('older', 'Age 65 or over'), count('blind', 'Blind'),
    box('credits', 'Tax credits you know (child tax credit, say)', 'money', { optional: true }),
    box('withheld', 'Federal tax withheld from pay', 'money', { optional: true }),
  ];
  const PAY = [['52', 'Every week'], ['26', 'Every two weeks'], ['24', 'Twice a month'], ['12', 'Every month']];

  const TOOLS = [
    { id: 'loan', label: 'Loan or mortgage', fields: [
      box('amount', 'Amount borrowed', 'money'), box('rate', 'Interest rate a year (%)', 'percent'), ...length,
      box('extra', 'Extra paid each month', 'money', { optional: true }),
      box('lump', 'One extra payment', 'money', { optional: true }), box('lumpMonth', 'Paid in month number', 'quantity', { optional: true }),
    ] },
    { id: 'savings', label: 'Savings and interest', fields: [
      box('start', 'Starting amount', 'money', { optional: true }), box('deposit', 'Added each month', 'money', { optional: true }),
      box('rate', 'Interest rate a year (%)', 'percent'), ...length,
      box('every', 'Interest is added', 'choice', { choices: [['month', 'Each month'], ['year', 'Each year']] }),
    ] },
    { id: 'change', label: 'Percent change', fields: [box('from', 'From', 'signed'), box('to', 'To', 'signed')] },
    { id: 'discount', label: 'Discount', fields: [box('price', 'Price', 'money'), box('percent', 'Discount (%)', 'percent')] },
    { id: 'tip', label: 'Tip', fields: [box('bill', 'Bill', 'money'), box('percent', 'Tip (%)', 'percent')] },
    { id: 'tax', label: 'Sales tax', fields: [
      box('price', 'Price', 'money'), box('rate', 'Tax rate (%)', 'percent'),
      box('way', 'The price', 'choice', { choices: [['add', 'Does not include the tax'], ['included', 'Includes the tax']] }),
    ] },
    { id: 'split', label: 'Split a bill', fields: [box('total', 'Bill', 'money'), box('percent', 'Tip (%)', 'percent', { optional: true }), box('people', 'People', 'people')] },
    { id: 'unitprice', label: 'Unit price', fields: [
      box('price', 'Price', 'money'), box('amount', 'How much you get', 'quantity'),
      box('price2', 'Second price', 'money', { optional: true }), box('amount2', 'How much you get for it', 'quantity', { optional: true }),
    ] },
    { id: 'currency', label: 'Currency', fields: [box('amount', 'Amount', 'money'), currency('from', 'From', 'USD'), currency('to', 'To', 'EUR')] },
    { id: 'incometax', label: `Income tax ${YEAR} (estimate)`, about: NOT_TAX_ADVICE, saves: true, fields: incomeBoxes() },
    { id: 'quarterly', label: `Quarterly tax ${YEAR} (self-employed)`, about: NOT_TAX_ADVICE, saves: true, fields: [
      ...incomeBoxes(),
      box('priorTax', 'Total tax on your 2025 return', 'money', { optional: true }),
      box('priorIncome', 'Adjusted gross income on your 2025 return', 'money', { optional: true }),
    ] },
    { id: 'paycheck', label: `Paycheck ${YEAR} (take-home estimate)`, about: NOT_TAX_ADVICE, saves: true, fields: [
      statusBox,
      box('gross', 'Pay before anything is taken, each paycheck', 'money'),
      box('periods', 'Paid', 'choice', { choices: PAY }),
      box('retirement', 'Retirement, taken before income tax', 'money', { optional: true }),
      box('cafeteria', 'Health plan and the like, taken before all taxes', 'money', { optional: true }),
    ] },
  ];

  const tool = (id) => TOOLS.find((t) => t.id === id) || TOOLS[0];
  const ruleOf = (id) => RULES[id] || RULES['half-up'];

  // ---- Reading a box

  class BoxError extends Error {
    constructor(field, message) { super(message); this.field = field; }
  }

  /** The number in a box, as a decimal: a number, a sum, or a named number. A rate may end in % or not. */
  function number(field, text, { how, constants }) {
    const fail = (why) => { throw new BoxError(field.id, `${field.label}: ${why}`); };
    if (text.length > MAX_TEXT) fail('that is too long.');
    const got = Calc.evaluate(text, how, { constants });
    if (!got.ok) fail(got.error);
    if (got.unit) fail('a number without a unit goes here.');
    const written = Calc.expand(text, how, constants);      // a named percent shows itself as a % here
    const percent = written.includes('%');
    if (percent && field.type !== 'percent') fail('a % doesn’t go here.');
    const { n, d } = got.value;
    let value = new D(String(n)).div(new D(String(d)));
    if (got.value.s < 0n) value = value.neg();
    if (percent) value = value.times(100);
    return value;
  }

  const CHECKS = {
    money: (v) => (v.isNeg() && !v.isZero() ? 'it can’t be below nothing.' : v.gt(MOST) ? 'that is more than these screens take.' : ''),
    signed: (v) => (v.abs().gt(MOST) ? 'that is more than these screens take.' : ''),
    percent: (v) => (v.isNeg() && !v.isZero() ? 'it can’t be below nothing.' : v.gt(1000) ? 'the largest rate is 1000%.' : ''),
    quantity: (v) => (v.lte(0) ? 'it has to be more than nothing.' : v.gt(MOST) ? 'that is more than these screens take.' : ''),
    people: (v) => (!v.isInteger() || v.lt(1) || v.gt(MAX_PEOPLE) ? `a whole number of people, from 1 to ${MAX_PEOPLE}.` : ''),
  };

  /** The boxes of a tool as values. An empty box that may be empty is null; a needed one is listed as missing. */
  function read(t, texts, how, constants, rates) {
    const values = {};
    const missing = [];
    for (const field of t.fields) {
      const text = String(texts?.[field.id] ?? '').trim();
      if (field.type === 'choice') {
        if (field.list) { values[field.id] = rates?.rates[text] ? text : field.first; continue; }
        values[field.id] = field.choices.some(([id]) => id === text) ? text : field.choices[0][0];
        continue;
      }
      if (!text) {
        values[field.id] = null;
        if (!field.optional) missing.push(field.label);
        continue;
      }
      let value = number(field, text, { how, constants });
      if (field.type === 'months') {
        value = value.times(texts.unit === 'months' ? 1 : 12);
        if (!value.isInteger() || value.lt(1) || value.gt(MAX_MONTHS)) throw new BoxError(field.id, `${field.label}: from 1 month to ${MAX_MONTHS / 12} years, in whole months.`);
      } else {
        const why = CHECKS[field.type](value);
        if (why) throw new BoxError(field.id, `${field.label}: ${why}`);
      }
      values[field.id] = value;
    }
    return { values, missing };
  }

  // ---- Writing numbers

  /** A plain decimal string ("-1234.50") in the person's style. */
  function dress(plain, how) {
    const [int, frac] = plain.replace(/^-/, '').split('.');
    const grouped = how.group ? int.replace(/\B(?=(\d{3})+$)/g, how.group) : int;
    return `${plain.startsWith('-') ? '−' : ''}${grouped}${frac === undefined ? '' : how.decimal + frac}`;
  }
  const cents = (v) => (v.isZero() ? '0.00' : v.toFixed(2));
  /** Up to `places` decimals with no trailing zeros, and whether anything was left off. */
  function trimmed(v, places) {
    const short = v.toDecimalPlaces(places, Decimal.ROUND_HALF_UP);
    return { text: short.isZero() ? '0' : short.toFixed(), exact: short.eq(v) };
  }

  // ---- What the two tax tools share

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const longDate = (date) => { const [y, m, d] = date.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
  const sourceNote = () => `Figures: IRS documents for tax year ${Tax.year.year}, read ${longDate(Tax.year.checked)}. Help lists them.`;

  function yearOf(v, { round }) {
    if (v.wages === null && v.profit === null && v.other === null) return { missing: ['wages, profit or other income'] };
    const zero = new D(0);
    const or = (x) => x || zero;
    const year = Tax.yearTax({
      status: v.status, wages: or(v.wages), profit: or(v.profit), other: or(v.other), adjustments: or(v.adjustments),
      itemized: or(v.itemized), deductions: or(v.deductions), credits: or(v.credits), older: Number(v.older), blind: Number(v.blind),
    }, round);
    return { year, withheld: or(v.withheld) };
  }

  /** How the figure was made, in the order a return works it out. */
  function workingLines(year, money) {
    const some = (label, value) => (value.isZero() ? [] : [[label, money(value)]]);
    return [
      ['Total income', money(year.income)],
      ...some('less half the self-employment tax', year.se.half),
      ['Adjusted gross income', money(year.agi)],
      [year.itemizes ? 'less itemized deductions' : 'less the standard deduction', money(year.deduction)],
      ...some('less the senior deduction', year.senior),
      ...some('less the business income deduction', year.qualified),
      ['Taxable income', money(year.taxable)],
      ['Income tax by the brackets', money(year.brackets.tax)],
      ...some('less credits', year.credits),
      ...some('Self-employment tax', year.se.tax),
      ...some('Additional Medicare tax', year.se.additional),
    ];
  }

  const bracketTable = (year) => (year.brackets.rows.length ? {
    name: 'brackets', head: ['Rate', 'Income taxed at it', 'Tax'],
    rows: year.brackets.rows.map((r) => [`${r.rate.times(100).toFixed()}%`, cents(r.income), cents(r.tax)]),
  } : undefined);

  function taxNotes(v, year) {
    const notes = [];
    if (year.aboveThreshold) notes.push('Above this income the qualified business income deduction depends on wages paid and the kind of business, so it is left out. If you know it, add it under Other deductions.');
    else if (!year.qualified.isZero()) notes.push('The business income deduction is worked from the profit less half the self-employment tax. Retirement or health insurance taken as a business adjustment would lower it a little.');
    if (year.se.tax.gt(0) && v.status === 'mfj') notes.push('The Social Security limit treats the wages and the profit here as one person’s. If they are two people’s and add up to more than $184,500, the self-employment tax here is too low.');
    notes.push('Not worked out: the lower rates for long-term gains and qualified dividends, the alternative minimum tax, the net investment income tax, refundable credits, and the limits on itemized deductions.', sourceNote());
    return notes;
  }

  // ---- The arithmetic

  /** A loan paid monthly, interest each month at a twelfth of the yearly rate. The last payment clears what is left. */
  function schedule({ amount, rate, months, extra, lump, lumpMonth }, round) {
    const r = rate.div(1200);
    const payment = round(r.isZero() ? amount.div(months) : amount.times(r).div(new D(1).minus(r.plus(1).pow(-months))));
    let balance = amount;
    let interestTotal = new D(0);
    let paid = new D(0);
    const rows = [];
    for (let n = 1; n <= months && balance.gt(0); n++) {
      const interest = round(balance.times(r));
      let due = payment.plus(extra);
      if (lump && lumpMonth === n) due = due.plus(lump);
      const owed = balance.plus(interest);
      if (n === months || due.gte(owed)) due = owed;
      balance = owed.minus(due);
      interestTotal = interestTotal.plus(interest);
      paid = paid.plus(due);
      rows.push({ n, payment: due, interest, principal: due.minus(interest), balance });
    }
    return { payment, rows, interest: interestTotal, paid };
  }

  /** Savings: the month's deposit goes in at its end; interest is a twelfth of the yearly rate on what was there before it. */
  function growth({ start, deposit, rate, months, every }, round) {
    const r = rate.div(1200);
    let balance = start;
    let waiting = new D(0);                  // interest earned and not yet added, when it is added each year
    let interestTotal = new D(0);
    const rows = [];
    for (let n = 1; n <= months; n++) {
      waiting = waiting.plus(balance.times(r));
      let interest = new D(0);
      if (every === 'month' || n % 12 === 0 || n === months) {
        interest = round(waiting);
        waiting = new D(0);
      }
      balance = balance.plus(interest).plus(deposit);
      interestTotal = interestTotal.plus(interest);
      rows.push({ n, deposit, interest, balance });
    }
    return { rows, balance, interest: interestTotal };
  }

  const span = (months) => {
    const years = Math.floor(months / 12);
    const rest = months % 12;
    const part = (n, word) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : '');
    return [part(years, 'year'), part(rest, 'month')].filter(Boolean).join(' and ') || '0 months';
  };

  // Each gives { lines: [[label, shown]], copy: the main figure as written, notes: [], table? }.
  const WORK = {
    loan(v, { round, money }) {
      const months = v.length.toNumber();
      let lumpMonth = 0;
      if (v.lump && !v.lump.isZero()) {
        if (!v.lumpMonth) throw new BoxError('lumpMonth', 'Say in which month the extra payment is made.');
        if (!v.lumpMonth.isInteger() || v.lumpMonth.gt(months)) throw new BoxError('lumpMonth', `Paid in month number: a whole month from 1 to ${months}.`);
        lumpMonth = v.lumpMonth.toNumber();
      }
      const terms = { amount: round(v.amount), rate: v.rate, months, extra: round(v.extra || new D(0)), lump: v.lump ? round(v.lump) : null, lumpMonth };
      if (terms.amount.isZero()) throw new BoxError('amount', 'Amount borrowed: it has to be more than nothing.');
      const got = schedule(terms, round);
      const extra = terms.extra.gt(0) || (terms.lump && terms.lump.gt(0));
      const lines = [
        ['Monthly payment', money(got.payment)],
        ['Total interest', money(got.interest)],
        ['Total paid', money(got.paid)],
        ['Paid off in', span(got.rows.length)],
      ];
      if (terms.extra.gt(0)) lines.splice(1, 0, ['Each month with the extra', money(got.payment.plus(terms.extra))]);
      const notes = ['Interest is worked out each month at one twelfth of the yearly rate.'];
      if (extra) {
        const plain = schedule({ ...terms, extra: new D(0), lump: null }, round);
        lines.push(['Interest saved by paying extra', money(plain.interest.minus(got.interest))]);
        const sooner = plain.rows.length - got.rows.length;
        lines.push(['Sooner by', span(sooner)]);
      }
      const last = got.rows[got.rows.length - 1];
      if (got.rows.length === months && last.payment.gt(got.payment.times('1.5').plus(1))) {
        notes.push(`The last payment is ${money(last.payment)}: the monthly payment barely covers the interest.`);
      }
      return {
        lines, notes, main: got.payment,
        table: { name: 'loan-schedule', head: ['Month', 'Payment', 'Interest', 'Principal', 'Balance'], rows: got.rows.map((r) => [String(r.n), cents(r.payment), cents(r.interest), cents(r.principal), cents(r.balance)]) },
      };
    },
    savings(v, { round, money }) {
      const start = round(v.start || new D(0));
      const deposit = round(v.deposit || new D(0));
      if (start.isZero() && deposit.isZero()) return { missing: ['a starting amount or a monthly amount'] };
      const months = v.length.toNumber();
      const got = growth({ start, deposit, rate: v.rate, months, every: v.every }, round);
      return {
        lines: [['At the end', money(got.balance)], ['You put in', money(start.plus(deposit.times(months)))], ['Interest earned', money(got.interest)]],
        main: got.balance,
        notes: [`Each monthly amount goes in at the end of its month. Interest is worked out monthly at one twelfth of the yearly rate and added ${v.every === 'year' ? 'each year' : 'each month'}.`],
        table: { name: 'savings', head: ['Month', 'Paid in', 'Interest', 'Balance'], rows: got.rows.map((r) => [String(r.n), cents(r.deposit), cents(r.interest), cents(r.balance)]) },
      };
    },
    change(v, { percent, fine }) {
      if (v.from.isZero()) throw new BoxError('from', 'There is no percent change from nothing.');
      const difference = v.to.minus(v.from);
      const rate = difference.div(v.from.abs()).times(100);
      const word = difference.isZero() ? 'No change' : difference.isPos() ? 'Increase' : 'Decrease';
      return { lines: [[word, percent(rate.abs())], ['Difference', fine(difference.abs())]], main: rate, mainText: percent(rate) };
    },
    discount(v, { round, money }) {
      const price = round(v.price);
      const saved = round(price.times(v.percent).div(100));
      if (saved.gt(price)) throw new BoxError('percent', 'Discount (%): no more than 100.');
      return { lines: [['You pay', money(price.minus(saved))], ['You save', money(saved)]], main: price.minus(saved) };
    },
    tip(v, { round, money }) {
      const bill = round(v.bill);
      const tip = round(bill.times(v.percent).div(100));
      return { lines: [['Total with tip', money(bill.plus(tip))], ['Tip', money(tip)]], main: bill.plus(tip) };
    },
    tax(v, { round, money }) {
      const price = round(v.price);
      if (v.way === 'included') {
        const before = round(price.div(v.rate.div(100).plus(1)));
        return { lines: [['Before tax', money(before)], ['Tax', money(price.minus(before))]], main: before };
      }
      const tax = round(price.times(v.rate).div(100));
      return { lines: [['Total with tax', money(price.plus(tax))], ['Tax', money(tax)]], main: price.plus(tax) };
    },
    split(v, { round, money }) {
      const bill = round(v.total);
      const tip = v.percent ? round(bill.times(v.percent).div(100)) : new D(0);
      const all = bill.plus(tip);
      const people = v.people.toNumber();
      const each = all.times(100).div(people).floor();
      const more = all.times(100).minus(each.times(people)).toNumber();      // this many pay one cent more
      const low = each.div(100);
      const high = each.plus(1).div(100);
      const lines = more
        ? [[`${more} ${more === 1 ? 'person pays' : 'people pay'}`, money(high)], [`${people - more} ${people - more === 1 ? 'person pays' : 'people pay'}`, money(low)]]
        : [['Each pays', money(low)]];
      lines.push(['Total', money(all)]);
      if (!tip.isZero()) lines.push(['of which tip', money(tip)]);
      return { lines, main: more ? high : low };
    },
    incometax(v, help) {
      const got = yearOf(v, help);
      if (got.missing) return got;
      const { money, percent } = help;
      const { year, withheld } = got;
      const balance = year.total.minus(withheld);
      const lines = [
        ['Federal tax for the year', money(year.total)],
        [balance.isNeg() ? 'Refund expected' : 'Still to pay', money(balance.abs())],
        ...workingLines(year, money),
      ];
      if (year.income.gt(0)) lines.push(['Tax as a share of income', percent(year.total.div(year.income).times(100))]);
      if (year.brackets.rows.length) lines.push(['Highest bracket reached', percent(year.brackets.top.times(100))]);
      return { lines, notes: taxNotes(v, year), main: year.total, table: bracketTable(year) };
    },
    quarterly(v, help) {
      const got = yearOf(v, help);
      if (got.missing) return got;
      const { money, round, today } = help;
      const { year, withheld } = got;
      if ((v.priorTax === null) !== (v.priorIncome === null)) {
        const field = v.priorTax === null ? 'priorTax' : 'priorIncome';
        throw new BoxError(field, 'Fill in both 2025 boxes, or neither.');
      }
      const prior = v.priorTax === null ? null : { tax: v.priorTax, agi: v.priorIncome };
      const plan = Tax.quarterly(v.status, year.total, withheld, prior, round);
      const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const lines = [];
      if (!plan.needed) lines.push(['Estimated payments', 'None needed']);
      else for (const [i, { date, amount }] of plan.payments.entries()) lines.push([`Payment ${i + 1}, due ${longDate(date)}${date < day ? ' (date passed)' : ''}`, money(amount)]);
      lines.push(
        ['Federal tax for the year', money(year.total)],
        ['of which self-employment tax', money(year.se.tax)],
        ['90% of this year’s tax', money(plan.current)],
        ...(plan.priorShare === null ? [] : [[`${plan.higher ? '110%' : '100%'} of last year’s tax`, money(plan.priorShare)]]),
        ['To be paid during the year', money(plan.required)],
        ['Withheld from pay', money(withheld)],
      );
      const why = !plan.needed
        ? (plan.owed.lt(Tax.year.estimated.least) ? 'No estimated payments are asked for when less than $1,000 will be owed after withholding.' : 'What is withheld already covers what has to be paid during the year.')
        : `The payments are the smaller of 90% of this year’s tax${plan.priorShare === null ? '' : ' and last year’s share'}, less what is withheld, in four parts.${prior ? '' : ' Fill in the two 2025 boxes: last year’s tax is often the smaller amount.'}`;
      return {
        lines, main: plan.needed ? plan.payments[0].amount : new D(0),
        notes: [why, 'Paying this much on time is meant to avoid the underpayment penalty; anything still owed is due with the return. Income that arrives unevenly has another method, not worked out here.', ...taxNotes(v, year)],
      };
    },
    paycheck(v, { money, round }) {
      const zero = new D(0);
      const gross = v.gross;
      const got = Tax.paycheck({ status: v.status, gross, periods: Number(v.periods), retirement: v.retirement || zero, cafeteria: v.cafeteria || zero }, round);
      if (got.home.isNeg()) throw new BoxError('retirement', 'More is being taken than the pay.');
      const lines = [
        ['Take-home pay, each paycheck', money(got.home)],
        ['Federal income tax', money(got.federal)],
        ['Social Security', money(got.socialSecurity)],
        ['Medicare', money(got.medicare)],
        ['Take-home pay in a year', money(got.home.times(v.periods))],
      ];
      return {
        lines, main: got.home,
        notes: [
          'An employer works out withholding from the IRS tables and your Form W-4; this takes the standard deduction for your status and nothing else, so your pay slip can differ.',
          ...(got.capped ? ['Social Security stops for the rest of the year once pay reaches its limit; the figure here is the year’s amount spread evenly.'] : []),
          sourceNote(),
        ],
      };
    },
    currency(v, { rates, rule, how }) {
      const { from, to } = v;
      const per = (code) => new D(rates.rates[code]);
      const exact = v.amount.times(per(to)).div(per(from));
      const places = WHOLE.has(to) ? 0 : 2;
      const got = exact.toDecimalPlaces(places, rule.mode);
      const one = per(to).div(per(from)).toSignificantDigits(6);
      const notes = [
        `European Central Bank euro reference rates of ${rates.date}, free at ecb.europa.eu. For information only: a bank or a card uses its own rate.`,
        ...(from !== 'EUR' && to !== 'EUR' && from !== to ? [`The rate from ${from} to ${to} is worked out from the bank’s two rates against the euro.`] : []),
        places ? rule.said : `${to} has no cents, so the result is a whole number.`,
      ];
      const shown = dress(got.toFixed(places), how);
      return { lines: [[`In ${to}`, `${shown} ${to}`], [`1 ${from}`, `${dress(one.toFixed(), how)} ${to}`]], notes, main: got, mainText: shown };
    },
    unitprice(v, { percent, fine }) {
      const first = v.price.div(v.amount);
      const lines = [['Price for one', fine(first)]];
      const notes = ['“One” is one of whatever you counted the amount in, so count both the same way.'];
      if (v.price2 !== null || v.amount2 !== null) {
        if (v.price2 === null) throw new BoxError('price2', 'Type the second price.');
        if (v.amount2 === null) throw new BoxError('amount2', 'Type how much you get for the second price.');
        const second = v.price2.div(v.amount2);
        lines[0][0] = 'First, for one';
        lines.push(['Second, for one', fine(second)]);
        const dear = D.max(first, second);
        const verdict = first.eq(second) ? 'Both the same'
          : `${first.lt(second) ? 'The first' : 'The second'}, by ${percent(dear.minus(D.min(first, second)).div(dear).times(100))}`;
        lines.push(['Cheaper', verdict]);
      }
      return { lines, notes, main: first, mainText: fine(first) };
    },
  };

  /**
   * Work out one tool from the text in its boxes. Gives { ok: true, lines, notes, copy, said, table? },
   * or { ok: false, missing: [labels] } while boxes are still empty, or { ok: false, field, error } in words.
   */
  function run(toolId, texts, { how, constants = null, rounding = 'half-up', rates = null, today = new Date() } = {}) {
    const t = tool(toolId);
    const rule = ruleOf(rounding);
    const round = (x) => x.toDecimalPlaces(2, rule.mode);
    const money = (x) => dress(cents(round(x)), how);
    const percent = (x) => { const got = trimmed(x, 2); return `${got.exact ? '' : '≈ '}${dress(got.text, how)}%`; };
    const fine = (x) => { const got = trimmed(x, 4); return `${got.exact ? '' : '≈ '}${dress(got.text, how)}`; };
    try {
      if (t.id === 'currency' && !rates) return { ok: false, error: '' };      // the screen says why there is no list
      const { values, missing } = read(t, texts, how, constants, rates);
      if (missing.length) return { ok: false, missing };
      const got = WORK[t.id](values, { round, money, percent, fine, rates, rule, how, today });
      if (got.missing) return { ok: false, missing: got.missing };
      const copy = got.mainText ?? money(got.main);
      return {
        ok: true, lines: got.lines, copy: copy.replace(/^≈ /, ''),
        notes: [...(got.notes || []), ...(t.id === 'unitprice' || t.id === 'change' || t.id === 'currency' ? [] : [rule.said])],
        table: got.table,
      };
    } catch (err) {
      if (err instanceof BoxError) return { ok: false, field: err.field, error: err.message };
      if (/DecimalError/.test(err.message)) return { ok: false, error: 'Those numbers are too large to work with.' };
      throw err;
    }
  }

  /** The boxes and the results as plain text, for Copy all. */
  function asText(toolId, texts, result) {
    const t = tool(toolId);
    const filled = t.fields.map((f) => {
      const text = String(texts?.[f.id] ?? '').trim();
      if (f.type === 'choice') return `${f.label}: ${(f.choices.find(([id]) => id === text) || f.choices[0])[1]}`;
      return text ? `${f.label}: ${text}` : '';
    }).filter(Boolean);
    return [t.label, ...filled, '', ...result.lines.map(([label, value]) => `${label}: ${value}`)].join('\n');
  }

  /**
   * A schedule as text: `for` 'paste' is tab-separated; 'file' is CSV as spreadsheets expect it, with ";" between columns
   * when the decimal mark is a comma. No thousands separators either way, so every cell stays a number.
   */
  function tableText(table, how, use = 'paste') {
    const separator = use === 'paste' ? '\t' : how.decimal === ',' ? ';' : ',';
    const rows = [table.head, ...table.rows.map((row) => row.map((cell) => cell.replace('.', how.decimal)))];
    return `${rows.map((row) => row.join(separator)).join('\r\n')}\r\n`;
  }

  const api = { TOOLS, RULES, run, asText, tableText, dress };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Money = api;
}(this));
