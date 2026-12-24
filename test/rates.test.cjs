// Currency: reading the bank's list, keeping it, turning it off, and the conversion. A server on this computer stands in
// for the bank; nothing here reaches the internet.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { rates, parse, ADDRESS } = require('../src/main/rates.js');
const Money = require('../src/renderer/money.js');
const Calc = require('../src/renderer/engine.js');

const codes = { USD: '1.2000', GBP: '0.80000', JPY: '150.00', CHF: '0.9000', CAD: '1.5000', AUD: '1.6000', SEK: '11.0000', NOK: '10.0000', PLN: '4.0000', CZK: '25.000' };
const XML = `<?xml version="1.0" encoding="UTF-8"?><gesmes:Envelope><Cube><Cube time='2026-12-23'>${Object.entries(codes).map(([c, r]) => `<Cube currency='${c}' rate='${r}'/>`).join('')}</Cube></Cube></gesmes:Envelope>`;

test('the list is read from the bank’s file, and anything else is refused', () => {
  const got = parse(XML);
  assert.equal(got.date, '2026-12-23');
  assert.equal(got.rates.USD, '1.2000');
  assert.equal(got.rates.EUR, '1');
  for (const bad of ['', '<html>sorry</html>', XML.replace(/time='[^']*'/, ''), "<Cube time='2026-12-23'><Cube currency='USD' rate='1.1'/></Cube>"]) assert.throws(() => parse(bad), /not the list/);
  assert.match(ADDRESS, /^https:\/\/www\.ecb\.europa\.eu\//);
});

test('fetched only while turned on, kept for offline use, and deleted on request', async () => {
  let hits = 0;
  let answer = XML;
  const server = http.createServer((req, res) => { hits += 1; assert.equal(req.method, 'GET'); assert.equal(req.headers.cookie, undefined); res.writeHead(answer ? 200 : 302, answer ? {} : { location: 'http://127.0.0.1:9/' }); res.end(answer || ''); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'rtcalc-rates-'));
  let on = false;
  const money = rates({ folder, allowed: () => on, address: `http://127.0.0.1:${server.address().port}/daily.xml` });
  try {
    assert.match((await money.update()).problem, /turned off/);
    assert.equal(hits, 0);
    on = true;
    const first = await money.update();
    assert.equal(first.list.date, '2026-12-23');
    assert.equal(money.saved().rates.GBP, '0.80000');
    answer = '';      // a redirect is not followed
    const second = await money.update();
    assert.match(second.problem, /answered 302/);
    assert.equal(second.list.date, '2026-12-23', 'the old list is still there');
    assert.equal(hits, 2);
    fs.writeFileSync(path.join(folder, 'rates.json'), '{"date":"2026-12-23","fetched":"x","rates":{"EUR":"1","USD":"-4"}}');
    assert.equal(money.saved(), null, 'a spoiled file is not used');
    money.forget();
    assert.equal(fs.existsSync(path.join(folder, 'rates.json')), false);
  } finally {
    server.close();
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('conversion through the euro, rounded as each currency is', () => {
  const how = Calc.style();
  const list = parse(XML);
  const run = (texts, opts = {}) => Money.run('currency', texts, { how, rates: list, ...opts });
  const one = run({ amount: '100', from: 'USD', to: 'EUR' });
  assert.deepEqual(one.lines, [['In EUR', '83.33 EUR'], ['1 USD', '0.833333 EUR']]);
  assert.equal(one.copy, '83.33');
  assert.deepEqual(run({ amount: '100', from: 'GBP', to: 'USD' }).lines[0], ['In USD', '150.00 USD']);
  assert.ok(run({ amount: '100', from: 'GBP', to: 'USD' }).notes.some((n) => /worked out from/.test(n)));
  assert.deepEqual(run({ amount: '10.01', from: 'EUR', to: 'JPY' }).lines[0], ['In JPY', '1502 JPY']);
  assert.match(run({ amount: '1', from: 'XXX', to: 'ZZZ' }).lines[0][1], /EUR$/, 'an unknown code falls back to USD to EUR');
  assert.equal(Money.run('currency', { amount: '1' }, { how }).ok, false);
  assert.deepEqual(run({ amount: '' }).missing, ['Amount']);
});
