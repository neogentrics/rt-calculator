'use strict';
// Date sums: the time between two dates, and the date some time before or after another. Days are counted on the
// calendar (in UTC, so a clock change never adds or loses one).
(function (root) {
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAY = 86400000;
  const MOST = 100000;          // of any one unit added

  class Wrong extends Error {}
  const fail = (why) => { throw new Wrong(why); };

  function stamp(y, m, d) {
    const date = new Date(0);
    date.setUTCFullYear(y, m - 1, d);       // (Date.UTC would read the year 99 as 1999)
    return date;
  }
  const day = (y, m, d) => Math.round(stamp(y, m, d).getTime() / DAY);
  const parts = (n) => { const d = new Date(n * DAY); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
  const monthLength = (y, m) => stamp(y, m + 1, 0).getUTCDate();
  const weekday = (n) => new Date(n * DAY).getUTCDay();
  const iso = (n) => { const [y, m, d] = parts(n); return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
  const written = (n) => { const [y, m, d] = parts(n); return `${WEEKDAYS[weekday(n)]}, ${d} ${MONTHS[m - 1]} ${y}`; };

  /** The day number of 'YYYY-MM-DD', which must be a date that exists. */
  function read(text, what) {
    const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text));
    const [y, m, d] = found ? found.slice(1).map(Number) : [];
    if (!found || y < 1 || m < 1 || m > 12 || d < 1 || d > monthLength(y, m)) fail(`The ${what} date is not a date.`);
    return day(y, m, d);
  }

  /** `n` months on, on the same day of the month, or its last day when the month is shorter (31 January + 1 = 28 February). */
  function addMonths(start, n) {
    const [y, m, d] = parts(start);
    const total = y * 12 + (m - 1) + n;
    const year = Math.floor(total / 12);
    const month = total - year * 12 + 1;
    if (year < 1 || year > 9999) fail('That goes past the years this screen handles (1 to 9999).');
    return day(year, month, Math.min(d, monthLength(year, month)));
  }

  /** Mondays to Fridays from `a` up to, not including, `b`. */
  function workingDays(a, b) {
    const weeks = Math.floor((b - a) / 7);
    let count = weeks * 5;
    for (let n = a + weeks * 7; n < b; n += 1) if (weekday(n) % 6 !== 0) count += 1;
    return count;
  }

  const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
  const listed = (pairs) => pairs.filter(([n]) => n).map(([n, word]) => plural(n, word)).join(', ') || '0 days';

  function between(from, to, countLast) {
    let a = read(from, 'first');
    let b = read(to, 'second');
    const notes = [];
    if (b < a) { [a, b] = [b, a]; notes.push('The second date is earlier, so this counts from it to the first.'); }
    const first = a;
    const last = b;
    if (countLast) b += 1;
    const [y1, m1] = parts(a);
    const [y2, m2] = parts(b);
    let months = (y2 - y1) * 12 + (m2 - m1);
    if (addMonths(a, months) > b) months -= 1;
    const days = b - a;
    const calendar = listed([[Math.floor(months / 12), 'year'], [months % 12, 'month'], [b - addMonths(a, months), 'day']]);
    notes.push(countLast ? 'Both the first and the last day are counted.' : 'The last day is not counted.', 'Holidays are not taken off the working days.');
    return {
      lines: [
        ['Days', days.toLocaleString('en-US')],
        ['Years, months and days', calendar],
        ['Weeks and days', listed([[Math.floor(days / 7), 'week'], [days % 7, 'day']])],
        ['Working days (Monday to Friday)', workingDays(a, b).toLocaleString('en-US')],
        ['From', written(first)],
        ['To', written(last)],
      ],
      notes,
      copy: String(days),
    };
  }

  function add(from, way, amounts) {
    const start = read(from, 'starting');
    const [years, months, weeks, days] = ['years', 'months', 'weeks', 'days'].map((unit) => {
      const text = String(amounts[unit] ?? '').trim();
      if (!/^\d{0,6}$/.test(text) || Number(text) > MOST) fail(`Give ${unit} as a whole number from 0 to ${MOST.toLocaleString('en-US')}.`);
      return Number(text);
    });
    const sign = way === 'subtract' ? -1 : 1;
    // Years and months first, on the calendar; then weeks and days.
    const end = addMonths(start, sign * (years * 12 + months)) + sign * (weeks * 7 + days);
    if (end < day(1, 1, 1) || end > day(9999, 12, 31)) fail('That goes past the years this screen handles (1 to 9999).');
    return {
      lines: [
        ['Date', written(end)],
        ['As numbers', iso(end)],
        ['Starting from', written(start)],
        ['Days apart', Math.abs(end - start).toLocaleString('en-US')],
      ],
      notes: years || months ? ['Years and months are added first; a day past the end of a shorter month becomes its last day.'] : [],
      copy: written(end),
    };
  }

  /** `today` ('YYYY-MM-DD') is used when the first date is left empty. */
  function run({ kind = 'between', from = '', to = '', count = 'no', way = 'add', years, months, weeks, days } = {}, today) {
    const first = from || today;
    if (!first || (kind !== 'add' && !to)) return { ok: false, empty: true };
    try {
      return { ok: true, ...(kind === 'add' ? add(first, way, { years, months, weeks, days }) : between(first, to, count === 'yes')) };
    } catch (err) {
      if (err instanceof Wrong) return { ok: false, error: err.message };
      throw err;
    }
  }

  const api = { run };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Dates = api;
}(this));
