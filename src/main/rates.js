'use strict';
// Currency rates: the one thing this app fetches besides its own updates, and only while the person has turned it on. It
// asks one address, the European Central Bank's daily euro reference rates, sends nothing with the request beyond what
// any request carries, follows no redirect, and keeps the last list in the app's own folder so it works offline.
// This is Node's own request, not the window's: the page still cannot reach the network at all.
const fs = require('node:fs');
const path = require('node:path');

const ADDRESS = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const MOST_BYTES = 100000;
const WAIT = 15000;

/** The list in the ECB's file: { date: 'YYYY-MM-DD', rates: { EUR: '1', USD: '1.0678', … } }. Throws on anything else. */
function parse(xml) {
  const date = /time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  const rates = { EUR: '1' };
  for (const [, code, rate] of String(xml).matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"](\d{1,9}(?:\.\d{1,8})?)['"]/g)) {
    if (Number(rate) > 0) rates[code] = rate;
  }
  if (!date || Object.keys(rates).length < 11 || !rates.USD) throw new Error('what came back is not the list of rates');
  return { date, rates };
}

/** A saved list, checked again as it is read. */
function valid(list) {
  const fine = list && typeof list === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(list.date) && typeof list.fetched === 'string'
    && list.rates && typeof list.rates === 'object' && list.rates.EUR === '1'
    && Object.entries(list.rates).every(([code, rate]) => /^[A-Z]{3}$/.test(code) && /^\d{1,9}(\.\d{1,8})?$/.test(rate) && Number(rate) > 0);
  return fine ? { date: list.date, fetched: list.fetched.slice(0, 30), rates: list.rates } : null;
}

function get(address) {
  const url = new URL(address);
  const client = require(url.protocol === 'https:' ? 'node:https' : 'node:http');
  return new Promise((done, fail) => {
    const request = client.get(url, { headers: { 'User-Agent': 'RTCalculator' }, timeout: WAIT }, (response) => {
      if (response.statusCode !== 200) { response.resume(); fail(new Error(`the bank’s site answered ${response.statusCode}`)); return; }
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; if (body.length > MOST_BYTES) request.destroy(new Error('the answer was far too large')); });
      response.on('end', () => done(body));
      response.on('error', fail);
    });
    request.on('timeout', () => request.destroy(new Error('the bank’s site did not answer in time')));
    request.on('error', fail);
  });
}

/** `allowed` says whether the person has the rates turned on; `address` is the ECB's unless a test stands in for it. */
function rates({ folder, allowed, address = ADDRESS, now = () => new Date() }) {
  const file = path.join(folder, 'rates.json');
  const saved = () => {
    try { return fs.statSync(file).size > MOST_BYTES ? null : valid(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return null; }
  };
  return {
    saved,
    /** Ask for today's list. Returns { list } or { list: the old one or null, problem }. */
    async update() {
      if (!allowed()) return { list: saved(), problem: 'Currency rates are turned off.' };
      try {
        const list = { ...parse(await get(address)), fetched: now().toISOString() };
        if (!allowed()) return { list: saved(), problem: 'Currency rates are turned off.' };
        fs.writeFileSync(`${file}.tmp`, JSON.stringify(list));
        fs.renameSync(`${file}.tmp`, file);
        return { list };
      } catch (err) {
        return { list: saved(), problem: `The rates could not be fetched: ${err.message}.` };
      }
    },
    /** Delete the saved list. */
    forget() {
      fs.rmSync(file, { force: true });
      fs.rmSync(`${file}.tmp`, { force: true });
    },
  };
}

module.exports = { rates, parse, ADDRESS };
