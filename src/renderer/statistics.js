'use strict';
// Statistics from a pasted list, or a straight line through pairs. Decimals, not floats: what is added up is what was
// typed. A result that had to be rounded for the screen is marked ≈.
(function (root) {
  const Decimal = typeof require === 'function' ? require('decimal.js') : root.Decimal;
  const D = Decimal.clone({ precision: 50, rounding: Decimal.ROUND_HALF_EVEN });
  const MOST = 20000;              // numbers in one list
  const MAX_TEXT = 200000;         // characters
  const BIG = new D('1e15');
  const SHOWN = 10;                // significant digits on screen

  class Wrong extends Error {}
  const fail = (why) => { throw new Wrong(why); };

  /** A whole number written with thousands marks, as the sums on the other screens read it: 1,250 or 12,000.5. */
  const groupedBy = (how) => {
    const mark = how.decimal === ',' ? '.' : ',';
    return { mark, pattern: new RegExp(`^[-−]?[1-9]\\d{0,2}(\\${mark}\\d{3})+(\\${how.decimal}\\d*)?$`) };
  };

  /** One number as written with the person's marks, or an error naming it. */
  function number(token, how) {
    let text = token.replace(/^−/, '-');
    const { mark, pattern } = groupedBy(how);
    if (text.includes(mark)) {
      if (!pattern.test(text)) fail(`“${token}” can’t be read as one number.`);
      text = text.split(mark).join('');
    }
    if (how.decimal === ',') text = text.replace(',', '.');
    if (!/^-?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d{1,3})?$/.test(text) || text.length > 40) fail(`“${token.slice(0, 30)}” is not a number.`);
    const value = new D(text);
    if (value.abs().gt(BIG) || (!value.isZero() && value.abs().lt('1e-15'))) fail(`“${token}” is outside what this screen takes.`);
    return value;
  }

  /**
   * The numbers in a piece of text. A comma separates them unless it is the decimal mark or the thousands mark. A
   * piece such as 1,250 standing among others (a column from a spreadsheet) is one number; `seen.joined` keeps one
   * of those so the screen can say how it was read.
   */
  function numbers(text, how, seen) {
    const comma = how.decimal === ',' || how.group === ',';          // the comma is part of a number
    // Thousands written with a thin space, as the app itself writes them, are one number.
    const whole = /\s/.test(how.group) ? text.replace(/(?<=\d)[\u00a0\u2009\u202f](?=\d{3}(?!\d))/g, '') : text;
    const pieces = whole.split(/[\s;]+/).map((t) => t.replace(/,$/, '')).filter(Boolean);
    const { pattern } = groupedBy(how);
    const tokens = comma ? pieces : pieces.flatMap((piece) => {
      if (pieces.length > 1 && pattern.test(piece)) { seen.joined ||= piece; return [piece]; }
      return piece.split(',').filter(Boolean);
    });
    return tokens.map((t) => number(t, how));
  }

  function show(value, how) {
    const short = value.toSignificantDigits(SHOWN, Decimal.ROUND_HALF_UP);
    const exact = short.eq(value);
    let text = short.isZero() ? '0' : (short.e >= 21 || short.e < -9 ? short.toExponential() : short.toFixed());
    if (!text.includes('e')) {
      const [int, frac] = text.replace(/^-/, '').split('.');
      const whole = how.group ? int.replace(/\B(?=(\d{3})+$)/g, how.group) : int;
      text = `${short.isNeg() && !short.isZero() ? '−' : ''}${whole}${frac === undefined ? '' : how.decimal + frac}`;
    } else text = text.replace('-', '−').replace('.', how.decimal);
    return `${exact ? '' : '≈ '}${text}`;
  }

  const sum = (list) => list.reduce((a, b) => a.plus(b), new D(0));
  /** The value a share `p` of the way up a sorted list, between neighbours when it falls between them (as QUARTILE.INC does). */
  function quantile(sorted, p) {
    const at = (sorted.length - 1) * p;
    const low = Math.floor(at);
    const high = Math.ceil(at);
    return sorted[low].plus(sorted[high].minus(sorted[low]).times(at - low));
  }

  function list(values, how) {
    const n = values.length;
    const sorted = [...values].sort((a, b) => a.cmp(b));
    const total = sum(values);
    const mean = total.div(n);
    const squares = sum(values.map((v) => v.minus(mean).pow(2)));
    const counts = new Map();
    for (const v of sorted) counts.set(v.toString(), (counts.get(v.toString()) || 0) + 1);
    const most = Math.max(...counts.values());
    const modes = [...counts].filter(([, c]) => c === most).map(([v]) => new D(v));
    const lines = [
      ['Mean', show(mean, how)], ['Median', show(quantile(sorted, 0.5), how)], ['Count', String(n)], ['Sum', show(total, how)],
      ['Smallest', show(sorted[0], how)], ['Largest', show(sorted[n - 1], how)], ['Range', show(sorted[n - 1].minus(sorted[0]), how)],
      ['Mode', most === 1 ? 'No number repeats' : `${modes.slice(0, 5).map((v) => show(v, how)).join('; ')}${modes.length > 5 ? ' and more' : ''} (${most} times)`],
      ['First quartile', show(quantile(sorted, 0.25), how)], ['Third quartile', show(quantile(sorted, 0.75), how)],
    ];
    if (n > 1) lines.push(['Standard deviation (sample)', show(squares.div(n - 1).sqrt(), how)], ['Variance (sample)', show(squares.div(n - 1), how)]);
    lines.push(['Standard deviation (whole population)', show(squares.div(n).sqrt(), how)], ['Variance (whole population)', show(squares.div(n), how)]);
    if (sorted[0].gt(0)) lines.push(['Geometric mean', show(sum(values.map((v) => v.ln())).div(n).exp().toSignificantDigits(30), how)]);
    return { lines, copy: lines[0][1], notes: ['Quartiles are read between neighbouring numbers, as a spreadsheet’s QUARTILE does.'] };
  }

  function pairs(rows, at, how) {
    const n = rows.length;
    if (n < 2) fail('A line needs at least two pairs.');
    const meanX = sum(rows.map((r) => r[0])).div(n);
    const meanY = sum(rows.map((r) => r[1])).div(n);
    const xx = sum(rows.map(([x]) => x.minus(meanX).pow(2)));
    const yy = sum(rows.map(([, y]) => y.minus(meanY).pow(2)));
    const xy = sum(rows.map(([x, y]) => x.minus(meanX).times(y.minus(meanY))));
    if (xx.isZero()) fail('Every x is the same, so no line of the form y = a + bx fits.');
    const slope = xy.div(xx);
    const start = meanY.minus(slope.times(meanX));
    // Rounded to 30 digits first, so a value that is exact is not marked rounded for the last of 50 being off.
    const tidy = (v) => show(v.toSignificantDigits(30), how);
    const sign = slope.isNeg() ? '−' : '+';
    const lines = [
      ['Line of best fit', `y = ${tidy(start)} ${sign} ${tidy(slope.abs())} x`], ['Slope', tidy(slope)], ['Where it crosses x = 0', tidy(start)],
      ['Pairs', String(n)], ['Mean of x', tidy(meanX)], ['Mean of y', tidy(meanY)],
    ];
    if (!yy.isZero()) {
      const r = xy.div(xx.times(yy).sqrt());
      lines.push(['Correlation r', tidy(r)], ['r²', tidy(xy.pow(2).div(xx.times(yy)))]);
    }
    if (at !== null) lines.splice(1, 0, [`y when x = ${tidy(at)}`, tidy(start.plus(slope.times(at)))]);
    return { lines, copy: lines[at === null ? 0 : 1][1], notes: ['The line is the least-squares one. A close fit does not show that x causes y.'] };
  }

  /** `kind` is 'list' or 'pairs'; `at` is an x to read the line at, or ''. */
  function run(text, { how, kind = 'list', at = '' } = {}) {
    const typed = String(text ?? '').trim();
    if (!typed) return { ok: false, empty: true };
    if (typed.length > MAX_TEXT) return { ok: false, error: 'That list is too long for this screen.' };
    const seen = {};
    const said = (got) => (seen.joined ? { ...got, notes: [`“${seen.joined}” was read as one number. To keep numbers apart, put a space after each comma.`, ...got.notes] } : got);
    try {
      if (kind === 'pairs') {
        const rows = [];
        for (const [i, line] of typed.split(/\r?\n/).entries()) {
          if (!line.trim()) continue;
          const row = numbers(line, how, seen);
          if (row.length !== 2) fail(`Line ${i + 1} needs two numbers, x then y.`);
          rows.push(row);
          if (rows.length > MOST) fail('That list is too long for this screen.');
        }
        const want = String(at).trim();
        return said({ ok: true, count: rows.length, ...pairs(rows, want ? number(want, how) : null, how) });
      }
      const values = numbers(typed, how, seen);
      if (!values.length) return { ok: false, empty: true };
      if (values.length > MOST) fail('That list is too long for this screen.');
      return said({ ok: true, count: values.length, ...list(values, how) });
    } catch (err) {
      if (err instanceof Wrong) return { ok: false, error: err.message };
      throw err;
    }
  }

  const api = { run };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Statistics = api;
}(this));
