'use strict';
// The sums. Every number is held as a fraction of two whole numbers (fraction.js on BigInt), so 0.1 + 0.2 is 0.3 and
// 1 ÷ 3 × 3 is 1. No float is used anywhere in a sum. What can't be a fraction (most roots, logs and angles) is worked
// out to many digits (decimal.js), and the answer is then marked approximate, all the way to the screen. The page loads
// this as a script; the tests load it with require. test/sums.tsv holds the answers it must give.
//
// What a typed sum means:
//   sum     = product (('+' | '−') product)*
//   product = signed (('×' | '÷') signed | value)*        (the second is 2(3 + 4), 2π, 3√2)
//   signed  = ('−' | '+' | '≈') signed | value
//   value   = power ['%' ['of' signed]]
//   power   = postfix ['^' signed]                         (2^3^2 is 2^9, and −2^2 is −4)
//   postfix = primary '!'*
//   primary = number | 'π' | 'e' | '(' sum ')' | name '(' sum ')' | ('√' | '∛') power
// "≈" marks what follows as approximate: an answer that was worked out to many digits keeps the mark when it is put
// back into a sum or into memory.
// Percent, as desk and phone calculators do it:
//   10%            0.1
//   12.5% of 80    10
//   200 + 10%      220    (10% of what's on the left is added)
//   200 − 10%      180
//   200 × 10%      20
//   10% + 5%       15%    (two percents just add)
// A percent takes the left side only when it stands alone: in 50 + 10% × 2 it is the plain number 0.1.
//
// A sum may end in a conversion, “(2 + 3) km in miles” (units.js): the whole sum is worked out, then turned into the
// other unit. A person's own named numbers (`constants`) may be used by name.
//
// How numbers are written is a `style`: { decimal: '.' or ',', group: what goes between thousands, or '' }. Whichever
// mark is not the decimal one may always group thousands in a typed sum (1,000, or 1.000 with a decimal comma), and a
// space may too when the style says so. History is saved in one style, CANONICAL, and rewritten for the screen.
(function (root) {
  const Fraction = typeof require === 'function' ? require('fraction.js') : root.Fraction;
  const Decimal = typeof require === 'function' ? require('decimal.js') : root.Decimal;
  const Units = typeof require === 'function' ? require('./units.js') : root.Units;
  const D = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_EVEN });

  const MAX_LENGTH = 50000;      // characters in a sum: room for any answer put back into one
  const MAX_DIGITS = 20000;      // digits in either half of a fraction
  const MAX_EXPONENT = 10000;    // 1e10000
  const MAX_DEPTH = 200;         // brackets or signs inside each other
  const MAX_EXACT_PLACES = 200;  // a decimal that ends within this many places is shown in full
  const MAX_PERIOD = 60;         // the longest repeating block written out
  const SIG = 40;                // digits kept of a value that had to be worked out
  const MAX_FACTORIAL = 5000;
  const PI = new D('3.14159265358979323846264338327950288419716939937510582097494459230781640628620899');
  const TINY = new D('1e-36');   // an angle's answer closer to nothing than this is nothing

  class SumError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }
  const fail = (code, message) => { throw new SumError(code, message); };
  const tooBig = () => fail('too-big', 'That number is too large to work with.');

  const PLAIN = { decimal: '.', group: '' };
  const CANONICAL = { decimal: '.', group: ',' };
  const SPACE = '\u00a0';                 // written between thousands; any of these three is read
  const SPACES = ' \u00a0\u202f';

  /** The style for the saved choices: decimal 'point' or 'comma'; thousands 'none', 'mark' or 'space'. */
  function style({ decimal, thousands } = {}) {
    const point = decimal === 'comma' ? ',' : '.';
    const mark = point === ',' ? '.' : ',';
    return { decimal: point, group: thousands === 'mark' ? mark : thousands === 'space' ? SPACE : '' };
  }

  /** The patterns for one style. `mark` is the sign that is not the decimal one. */
  function patterns({ decimal, group }) {
    const mark = decimal === ',' ? '.' : ',';
    const point = `\\${decimal}`;
    const between = `\\${mark}${group === SPACE ? SPACES : ''}`;
    // Thousands are grouped in threes by one kind of mark, and never start with a 0: 0,125 is not one hundred and twenty-five.
    const grouped = `[1-9]\\d{0,2}([${between}])\\d{3}(?:\\2\\d{3})*`;
    const whole = `(?:${grouped}|\\d+)(?:${point}\\d*)?|${point}\\d+`;
    return {
      mark,
      number: new RegExp(`^(${whole})(?:[eE]([+\\-−]?\\d+))?`),
      last: `(?:\\d{1,3}(?:[${between}]\\d{3})+|\\d+)(?:${point}\\d*)?|${point}\\d+`,
      ungroup: new RegExp(`[${between}]`, 'g'),
    };
  }

  const group = (digits, between) => (between ? digits.replace(/\B(?=(\d{3})+$)/g, between) : digits);

  /** A plain result ("-1234.5", "0.1(6)", "1000/3") written in a style. */
  const dress = (text, to) => text.replace(/(\d+)(\.[\d()]*)?/g,
    (all, int, rest) => group(int, to.group) + (rest ? to.decimal + rest.slice(1) : ''));

  const SIGNS = { '+': '+', '-': '-', '−': '-', '–': '-', '*': '*', '×': '*', '·': '*', x: '*', X: '*', '/': '/', '÷': '/', '%': '%', '(': '(', ')': ')', '^': '^', '!': '!', '≈': '≈' };
  const FUNCTION = /^(asinh|acosh|atanh|asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|sqrt|cbrt|abs|log|ln)(?![a-z])/i;
  const FUNCTION_X = /^(asinh|acosh|atanh|asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|sqrt|cbrt|abs|log|ln)(?![a-wyz])/i;      // “sinx” is sin of x, unbracketed

  function number(whole, exponent, decimal, ungroup) {
    const [int, frac = ''] = whole.replace(ungroup, '').split(decimal);
    let n = BigInt((int || '0') + frac);
    let d = 10n ** BigInt(frac.length);
    if (exponent !== undefined) {
      const e = Number(exponent.replace('−', '-'));
      if (Math.abs(e) > MAX_EXPONENT) fail('too-big', 'That number is too large or too small to work with.');
      if (e >= 0) n *= 10n ** BigInt(e);
      else d *= 10n ** BigInt(-e);
    }
    return new Fraction(n, d);
  }

  const WORD = /^\p{L}[\p{L}\p{N}_]*/u;

  /** `variable`: the letters that are unknowns (true for x, as graphs have it), so x is that and not a times sign. */
  function tokens(text, how, own = null, variable = false) {
    const { mark, number: NUMBER, ungroup } = patterns(how);
    const grouping = how.decimal === ','
      ? 'Points can only group thousands, as in 1.000. Use a comma for decimals.'
      : 'Commas can only group thousands, as in 1,000. Use a point for decimals.';
    const out = [];
    let i = 0;
    const push = (type, length, more) => { out.push({ type, text: text.slice(i, i + length), at: i, ...more }); i += length; };
    while (i < text.length) {
      const rest = text.slice(i);
      const space = /^\s+/.exec(rest);
      if (space) { i += space[0].length; continue; }
      const found = NUMBER.exec(rest);
      if (found) {
        const next = rest[found[0].length] || '';
        if (next === mark) fail('comma', grouping);
        if (next === how.decimal || /\d/.test(next)) fail('number', `“${/^[\d.,]+/.exec(rest)[0]}” isn’t a number I can read.`);
        push('number', found[0].length, { value: number(found[1], found[3], how.decimal, ungroup) });
        continue;
      }
      if (variable && (variable === true ? 'xX' : variable).includes(rest[0])) { push('var', 1); continue; }
      const word = own && WORD.exec(rest);
      const mine = word && own.get(word[0].toLowerCase());
      if (mine) {
        push('constant', word[0].length, { value: mine.v, approx: mine.approx, percent: mine.percent, own: true });
        if (mine.percent) out.push({ type: '%', text: '%' });
        continue;
      }
      const name = (variable ? FUNCTION_X : FUNCTION).exec(rest);
      if (name) { push('function', name[0].length, { name: name[0].toLowerCase() }); continue; }
      const constant = /^(π|pi(?![a-z])|e(?![a-z]))/i.exec(rest);
      if (constant) { push('constant', constant[0].length, { name: /^e/i.test(constant[0]) ? 'e' : 'π' }); continue; }
      if (rest[0] === '√' || rest[0] === '∛') { push('function', 1, { name: rest[0] === '√' ? 'sqrt' : 'cbrt', root: true }); continue; }
      if (rest[0] === '²' || rest[0] === '³') {
        out.push({ type: '^', text: '^' }, { type: 'number', text: rest[0] === '²' ? '2' : '3', value: new Fraction(rest[0] === '²' ? 2n : 3n, 1n) });
        i += 1;
        continue;
      }
      if (/^of(?![a-z])/i.test(rest)) { push('of', 2); continue; }
      const sign = SIGNS[text[i]];
      if (sign) { push(sign, 1); continue; }
      if (text[i] === '=' && !text.slice(i + 1).trim()) break;      // a pasted “2 + 2 =”
      if (text[i] === ',' || text[i] === '.') fail('comma', grouping);
      const other = /^[^\s\d+\-−*×÷/()%^!]+/.exec(rest);
      const what = (other ? other[0] : text[i]).slice(0, 12);
      if (Units.find(what)) fail('unit', 'A unit goes after the whole sum, one conversion at a time, as in (2 + 3) km in miles.');
      fail('unknown', `I don’t know what “${what}” means here.`);
    }
    return out;
  }

  // ---- Values worked out to many digits

  const size = (f) => Math.max(f.n.toString().length, f.d.toString().length);
  const checked = (f) => (size(f) > MAX_DIGITS ? tooBig() : f);
  const whole = (n) => new Fraction(BigInt(n), 1n);
  const signedN = (f) => (f.s < 0n ? -f.n : f.n);
  const isZero = (f) => f.n === 0n;
  const toD = (f) => new D(signedN(f).toString()).div(new D(f.d.toString()));

  /** A Decimal as a fraction, cut to the digits that can be trusted. */
  function fromD(x) {
    if (x.isNaN()) fail('domain', 'That has no answer.');
    if (!x.isFinite() || x.e > 9000) tooBig();
    if (x.isZero() || x.e < -9000) return whole(0);
    const [int, frac = ''] = x.toSignificantDigits(SIG).toFixed().split('.');
    return new Fraction(BigInt(int + frac), 10n ** BigInt(frac.length));
  }

  const exact = (v) => ({ v: checked(v), approx: false });
  const near = (x) => ({ v: fromD(x), approx: true });
  /** A result of + − × ÷ on values of which one was approximate is itself kept to the trusted digits. */
  const result = (v, approx) => (approx ? near(toD(checked(v))) : exact(v));

  /** The whole number whose k-th power is n, or null when there is none. */
  function iroot(n, k) {
    if (n < 2n) return n;
    const bits = n.toString(2).length;
    if (BigInt(bits) <= k) return null;
    let x = 1n << BigInt(Math.ceil(bits / Number(k)));
    for (;;) {
      const next = ((k - 1n) * x + n / x ** (k - 1n)) / k;
      if (next >= x) break;
      x = next;
    }
    return x ** k === n ? x : null;
  }

  /** The exact k-th root of a fraction (negative only when k is odd), or null. */
  function exactRoot(f, k) {
    if (f.s < 0n && !isZero(f) && k % 2n === 0n) return null;
    const n = iroot(f.n, k);
    const d = iroot(f.d, k);
    return n === null || d === null ? null : new Fraction(f.s < 0n ? -n : n, d);
  }

  function integerPower(base, exponent) {
    const e = exponent < 0n ? -exponent : exponent;
    const unit = base.d === 1n && base.n === 1n;
    if (!unit && e * BigInt(size(base)) > BigInt(MAX_DIGITS) + e) tooBig();
    if (!unit && e > 100000n) tooBig();
    const n = signedN(base) ** e;
    const d = base.d ** e;
    return exponent < 0n ? new Fraction(n < 0n ? -d : d, n < 0n ? -n : n) : new Fraction(n, d);
  }

  function power(a, b) {
    const approx = a.approx || b.approx;
    const x = a.v;
    const y = b.v;
    if (isZero(y)) return result(whole(1), approx);
    if (isZero(x)) return y.s < 0n ? fail('divide-by-zero', 'You can’t divide by zero.') : result(whole(0), approx);
    if (!approx && y.d === 1n) return exact(integerPower(x, signedN(y)));
    if (!approx && y.d <= 1000n) {
      const root = exactRoot(x, y.d);
      if (root) return exact(integerPower(root, signedN(y)));
    }
    const negative = x.s < 0n;
    // A negative number has a real power only for a whole exponent, or a fraction with an odd number underneath.
    if (negative && y.d % 2n === 0n) fail('domain', 'That has no real answer: it is a root of a negative number.');
    if (negative && b.approx && y.d !== 1n) fail('domain', 'That has no real answer: it is a root of a negative number.');
    const base = toD(x).abs();
    const by = toD(y);
    if (base.log(10).times(by).abs().gt(9000)) tooBig();
    const got = D.pow(base, by);
    return near(negative && y.n % 2n === 1n ? got.neg() : got);
  }

  function factorial(a) {
    if (a.approx || a.v.d !== 1n || (a.v.s < 0n && !isZero(a.v)) || a.v.n > BigInt(MAX_FACTORIAL)) {
      fail('domain', `Factorial (!) works on whole numbers from 0 to ${MAX_FACTORIAL}.`);
    }
    let out = 1n;
    for (let i = 2n; i <= a.v.n; i++) out *= i;
    return exact(whole(out));
  }

  // Angles in degrees: the only angles with a fraction for an answer, so those are given exactly.
  const SINES = { 0: [0, 1], 30: [1, 2], 90: [1, 1], 150: [1, 2], 180: [0, 1], 210: [-1, 2], 270: [-1, 1], 330: [-1, 2] };
  const turn = (f, degrees) => {                  // the angle, brought into 0 up to `degrees`
    const m = BigInt(degrees) * f.d;
    return new Fraction(((signedN(f) % m) + m) % m, f.d);
  };
  const noTangent = () => fail('domain', 'The tangent of that angle has no value.');
  const snap = (x) => (x.abs().lt(TINY) ? new D(0) : x);

  function trig(name, a, angle) {
    const x = a.v;
    if (angle === 'deg' && !a.approx) {
      if (name === 'tan') {
        const t = turn(x, 180);
        if (t.d === 1n && (t.n === 0n || t.n === 45n || t.n === 135n)) return exact(whole(t.n === 0n ? 0 : t.n === 45n ? 1 : -1));
        if (t.d === 1n && t.n === 90n) noTangent();
      } else {
        const t = turn(name === 'cos' ? x.add(whole(90)) : x, 360);
        const known = t.d === 1n && SINES[t.n.toString()];
        if (known) return exact(new Fraction(BigInt(known[0]), BigInt(known[1])));
      }
    }
    if (angle !== 'deg' && !a.approx && isZero(x)) return exact(whole(name === 'cos' ? 1 : 0));
    let r = toD(angle === 'deg' ? turn(x, 360) : x);
    if (r.abs().gt('1e15')) fail('too-big', 'That angle is too large to work with.');
    if (angle === 'deg') r = r.times(PI).div(180);
    if (name === 'tan') {
      const c = D.cos(r);
      if (c.abs().lt(TINY)) noTangent();
      return near(snap(D.sin(r).div(c)));
    }
    return near(snap(name === 'sin' ? D.sin(r) : D.cos(r)));
  }

  function inverseTrig(name, a, angle) {
    const x = a.v;
    const d = toD(x);
    if (name !== 'atan' && d.abs().gt(1)) fail('domain', `${name} works on numbers from −1 to 1.`);
    if (!a.approx) {
      const key = `${signedN(x)}/${x.d}`;
      const known = {
        asin: { '0/1': 0, '1/2': 30, '-1/2': -30, '1/1': 90, '-1/1': -90 },
        acos: { '1/1': 0, '1/2': 60, '0/1': 90, '-1/2': 120, '-1/1': 180 },
        atan: { '0/1': 0, '1/1': 45, '-1/1': -45 },
      }[name][key];
      if (known !== undefined && (angle === 'deg' || known === 0)) return exact(whole(known));
    }
    const got = name === 'asin' ? D.asin(d) : name === 'acos' ? D.acos(d) : D.atan(d);
    return near(angle === 'deg' ? got.times(180).div(PI) : got);
  }

  function apply(name, a, angle) {
    if (name === 'sin' || name === 'cos' || name === 'tan') return trig(name, a, angle);
    if (name === 'asin' || name === 'acos' || name === 'atan') return inverseTrig(name, a, angle);
    const x = a.v;
    const negative = x.s < 0n && !isZero(x);
    if (name === 'abs') return { v: negative ? x.neg() : x, approx: a.approx };
    if (name === 'sqrt' || name === 'cbrt') {
      if (name === 'sqrt' && negative) fail('domain', 'There is no square root of a negative number.');
      const root = !a.approx && exactRoot(x, name === 'sqrt' ? 2n : 3n);
      if (root) return exact(root);
      return near(name === 'sqrt' ? toD(x).sqrt() : toD(x).cbrt());
    }
    if (name === 'ln' || name === 'log') {
      if (negative || isZero(x)) fail('domain', 'Only a number above zero has a logarithm.');
      if (!a.approx && x.n === x.d) return exact(whole(0));
      if (name === 'log' && !a.approx && (x.n === 1n || x.d === 1n)) {
        const digits = (x.d === 1n ? x.n : x.d).toString();
        if (/^10*$/.test(digits)) return exact(whole((x.d === 1n ? 1 : -1) * (digits.length - 1)));
      }
      return near(name === 'ln' ? toD(x).ln() : toD(x).log(10));
    }
    // The hyperbolic functions.
    const d = toD(x);
    if (d.abs().gt(20000) && /^(sinh|cosh)$/.test(name)) tooBig();
    if (!a.approx && isZero(x) && name !== 'acosh') return exact(whole(name === 'cosh' ? 1 : 0));
    if (name === 'acosh' && d.lt(1)) fail('domain', 'acosh works on numbers from 1 up.');
    if (name === 'acosh' && !a.approx && x.n === x.d) return exact(whole(0));
    if (name === 'atanh' && d.abs().gte(1)) fail('domain', 'atanh works on numbers between −1 and 1.');
    return near(D[name](d));
  }

  // ---- The grammar

  function parse(list, how, angle) {
    let at = 0;
    let depth = 0;
    const peek = () => list[at]?.type;
    const take = () => list[at++];
    const deeper = (fn) => {
      if (++depth > MAX_DEPTH) fail('too-deep', 'That sum has too many brackets or signs inside each other.');
      const out = fn();
      depth -= 1;
      return out;
    };
    const starts = () => ['(', 'function', 'constant'].includes(peek());

    // Each step returns { v: the value, approx, percent: true when it is a percent standing alone }.
    function sum() {
      let left = product();
      while (peek() === '+' || peek() === '-') {
        const op = take().type;
        const right = product();
        const approx = left.approx || right.approx;
        // 200 + 10% adds a tenth of 200. 10% + 5% just adds, and is still a percent.
        const amount = right.percent && !left.percent ? checked(left.v.mul(right.v)) : right.v;
        let v = checked(op === '+' ? left.v.add(amount) : left.v.sub(amount));
        // What is left of two approximate values that cancel is only their rounding.
        if (approx && !isZero(v)) {
          const scale = D.max(toD(left.v).abs(), toD(amount).abs());
          if (toD(v).abs().lt(scale.times(TINY))) v = whole(0);
        }
        left = { ...result(v, approx), percent: left.percent && right.percent };
      }
      return left;
    }

    function product() {
      let left = signed();
      for (;;) {
        const next = peek();
        if (next === '*') {
          take();
          const right = signed();
          left = { ...result(left.v.mul(right.v), left.approx || right.approx), percent: false };
        } else if (next === '/') {
          take();
          const right = signed();
          // 6 ÷ 2(1 + 2) is read two ways by different people, so it isn't guessed.
          if (starts()) fail('two-ways', `That can be read two ways. Put a × or more brackets before the “${list[at].text}”.`);
          if (isZero(right.v)) fail('divide-by-zero', isZero(left.v) ? 'Zero divided by zero has no answer.' : 'You can’t divide by zero.');
          left = { ...result(left.v.div(right.v), left.approx || right.approx), percent: false };
        } else if (starts() && !left.percent) {
          const right = value();                                                  // 2(3 + 4), 2π
          left = { ...result(left.v.mul(right.v), left.approx || right.approx), percent: false };
        } else {
          return left;
        }
      }
    }

    function signed() {
      if (peek() === '-' || peek() === '+' || peek() === '≈') {
        const op = take().type;
        const inner = deeper(signed);
        if (op === '≈') return { ...inner, approx: true };
        return { ...inner, v: op === '-' ? inner.v.neg() : inner.v };
      }
      return value();
    }

    function value() {
      const base = powered();
      if (peek() !== '%') return { ...base, percent: false };
      take();
      const tenth = result(base.v.div(whole(100)), base.approx);
      if (peek() === '%') fail('percent', 'Only one % can follow a number.');
      if (peek() !== 'of') return { ...tenth, percent: true };
      take();
      const of = deeper(signed);
      return { ...result(tenth.v.mul(of.v), tenth.approx || of.approx), percent: false };
    }

    function powered() {
      let base = primary();
      while (peek() === '!') { take(); base = factorial(base); }
      if (peek() !== '^') return base;
      take();
      const exponent = deeper(signed);
      return power(base, exponent);
    }

    function bracketed(mayStayOpen) {
      const inner = deeper(sum);
      if (peek() === ')') take();
      else if (!(mayStayOpen && peek() === undefined)) fail('bracket', 'A closing bracket “)” is missing.');
      return { v: inner.v, approx: inner.approx };
    }

    function primary() {
      const token = take();
      if (!token) fail('unfinished', 'The sum isn’t finished.');
      if (token.type === 'number') return exact(token.value);
      if (token.type === 'constant') {
        if (token.value) return { v: token.value, approx: token.approx };
        return near(token.name === 'π' ? PI : new D(1).exp());
      }
      if (token.type === '(') return bracketed(false);
      if (token.type === 'function') {
        if (token.root && peek() !== '(') return apply(token.name, deeper(powered), angle);
        if (peek() !== '(') fail('bracket', `Put “(” after ${token.name}, as in ${token.name}(2).`);
        take();
        return apply(token.name, bracketed(true), angle);          // sin(30 and √(9 are read without the last bracket
      }
      if (token.type === ')') fail('bracket', 'There is a “)” with nothing before it to close.');
      return fail('unfinished', `A number is missing before “${token.text}”.`);
    }

    if (!list.length) fail('empty', 'Type a sum first.');
    const got = sum();
    if (at < list.length) {
      const extra = list[at];
      if (extra.type === ')') fail('bracket', 'There is a “)” too many.');
      if (extra.type === 'of') fail('of', `“of” follows a percent, as in ${dress('12.5', how)}% of 80.`);
      fail('missing-sign', `A sign such as + or × is missing before “${extra.text}”.`);
    }
    return got;
  }

  /** (value + offset of the first) × its factor ÷ the second's factor − the second's offset, all in fractions. */
  const ratio = (text) => {
    const [a, b] = text.split('/');
    return b ? new Fraction(a).div(new Fraction(b)) : new Fraction(a);
  };
  const convert = (v, from, to) => v.add(ratio(from.offset)).mul(ratio(from.factor)).div(ratio(to.factor)).sub(ratio(to.offset));

  /**
   * Work out a typed sum: { ok: true, value, approx } with the fraction, or { ok: false, code, error } in words. A
   * conversion also says its units, { unit, from }. `angle` is how the trigonometry reads an angle: 'deg' or 'rad'.
   * `constants` is what readConstants gives.
   */
  function evaluate(text, how = PLAIN, { angle = 'deg', constants = null } = {}) {
    try {
      if (String(text).length > MAX_LENGTH) fail('too-long', 'That sum is too long.');
      const units = Units.conversion(text);
      if (units) {
        if (units.error) fail('unit', units.error);
        const { from, to } = units;
        if (!units.amount) fail('unit', `Put a number in front, as in 5 ${from.sym} in ${to ? to.sym : '…'}.`);
        if (!to) fail('unit', `To convert, add “in” and another unit after ${from.sym}, as in 5 km in miles.`);
        const kind = (unit) => Units.CATEGORIES.find((c) => c.id === unit.cat).a;
        if (from.cat !== to.cat) fail('unit', `${from.sym} is ${kind(from)} and ${to.sym} is ${kind(to)}, so one can’t be turned into the other.`);
        const { v, approx } = parse(tokens(units.amount, how, constants), how, angle);
        const got = result(checked(convert(v, from, to)), approx);
        return { ok: true, value: got.v, approx: got.approx, unit: to, from };
      }
      const { v, approx } = parse(tokens(String(text), how, constants), how, angle);
      return { ok: true, value: v, approx };
    } catch (err) {
      if (err instanceof SumError) return { ok: false, code: err.code, error: err.message };
      if (/DecimalError/.test(err.message)) return { ok: false, code: 'too-big', error: 'That number is too large to work with.' };
      throw err;
    }
  }

  // ---- A person's own named numbers

  const MAX_CONSTANTS = 100;
  const RESERVED = /^(asinh|acosh|atanh|asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|sqrt|cbrt|abs|log|ln|pi|π|e|of|in|to|as|x\d*)$/i;

  /** Why a name can't be used, or '' when it can. */
  function nameError(name) {
    if (!/^\p{L}[\p{L}\p{N}_]{0,29}$/u.test(name)) return 'A name starts with a letter and holds only letters, numbers and _, up to 30 of them, with no spaces.';
    if (RESERVED.test(name)) return `“${name}” already means something in a sum. Choose another name.`;
    if (Units.find(name)) return `“${name}” is a unit. Choose another name.`;
    return '';
  }

  /**
   * The saved list, [[name, value]] with each value a sum written the CANONICAL way, as the map evaluate takes. A value
   * ending in % stays a percent, so that 200 + vat adds it. One that can't be worked out is left out.
   */
  function readConstants(list = []) {
    const map = new Map();
    for (const [name, text] of list.slice(0, MAX_CONSTANTS)) {
      const percent = /%\s*$/.test(text);
      const got = evaluate(percent ? text.replace(/%\s*$/, '') : text, CANONICAL);
      if (got.ok && !got.unit && !nameError(name)) map.set(name.toLowerCase(), { v: got.value, approx: got.approx, percent });
    }
    return map;
  }

  /** The sum with each named number written out, so that history stays true when a name's value changes. */
  function expand(text, how, constants) {
    const units = Units.conversion(text);
    const sum = units && units.to ? units.amount : text;
    let out = sum;
    let used;
    try { used = tokens(sum, how, constants).filter((t) => t.own); } catch { return text; }
    for (const t of used.reverse()) {
      const before = out.slice(0, t.at);
      const times = /[\p{L}\p{N})!%.,]$/u.test(before) ? ' × ' : '';
      out = `${before}${times}${literal(t.value, how, t.approx)}${t.percent ? '%' : ''}${out.slice(t.at + t.text.length)}`;
    }
    return units && units.to ? `${out} ${units.from.sym} in ${units.to.sym}` : out;
  }

  /** How many places after the point a fraction with this denominator needs, or null when it never ends. */
  function places(d) {
    let rest = d;
    let twos = 0;
    let fives = 0;
    while (rest % 2n === 0n) { rest /= 2n; twos += 1; }
    while (rest % 5n === 0n) { rest /= 5n; fives += 1; }
    return { ends: rest === 1n, places: Math.max(twos, fives) };
  }

  /** The whole number `scaled` written with `after` digits after the point. */
  function point(scaled, after) {
    const text = scaled.toString().padStart(after + 1, '0');
    return after ? `${text.slice(0, -after)}.${text.slice(-after)}` : text;
  }

  /** The repeating decimal written as 0.1(6), or null when the block that repeats is too long to write. */
  function repeating(n, d, lead) {
    let rest = n % d;
    let before = '';
    for (let i = 0; i < lead; i++) { rest *= 10n; before += (rest / d).toString(); rest %= d; }
    const start = rest;
    let block = '';
    do {
      rest *= 10n;
      block += (rest / d).toString();
      rest %= d;
    } while (rest !== start && block.length < MAX_PERIOD);
    return rest === start ? `${n / d}.${before}(${block})` : null;
  }

  const trim = (text) => (text.includes('.') ? text.replace(/\.?0+$/, '') : text);

  /** An approximate value: rounded to `digits` places, and written as 1.5e+30 when it is very large or very small. */
  function rounded(value, digits, how) {
    const x = toD(value);
    let text;
    if (x.isZero()) text = '0';
    else if (x.e >= 21 || x.e < -15) {
      const [m, e] = x.toExponential(Math.min(digits, SIG - 1)).split('e');
      return { text: `${dress(trim(m), how)}e${e}`, exact: false, repeating: null, fraction: null };
    } else {
      // Below 1 the places are counted from the first digit that isn't zero; no more digits than can be trusted.
      const after = x.e < 0 ? digits - x.e - 1 : Math.min(digits, SIG - 1 - x.e);
      text = trim(x.toFixed(after));
    }
    return { text: dress(text, how), exact: false, repeating: null, fraction: null };
  }

  /**
   * A value as it is shown. A decimal that ends is written in full. One that never ends is rounded (half away from zero) to
   * `digits` places; below 1 the places are counted from the first digit that isn't zero, so a tiny answer never shows as 0.
   * An approximate value is rounded the same way and never called exact.
   * Returns { text, exact, repeating, fraction }.
   */
  function format(value, digits = 10, how = PLAIN, approx = false) {
    if (approx) return rounded(value, digits, how);
    const { n, d } = value;
    const minus = value.s < 0n && n !== 0n ? '-' : '';
    const { ends, places: needed } = places(d);
    const fraction = d === 1n ? null : dress(`${minus}${n}/${d}`, how);
    if (ends && needed <= MAX_EXACT_PLACES) {
      return { text: dress(minus + point((n * 10n ** BigInt(needed)) / d, needed), how), exact: true, repeating: null, fraction };
    }
    let after = digits;
    if (n < d) {                       // count from the first digit that isn't zero
      let scaled = n * 10n;
      while (scaled < d) { scaled *= 10n; after += 1; }
    }
    const half = (n * 10n ** BigInt(after) * 2n + d) / (d * 2n);
    const written = ends || needed > MAX_PERIOD ? null : repeating(n, d, needed);
    return { text: dress(minus + point(half, after), how), exact: false, repeating: written && dress(minus + written, how), fraction };
  }

  /** A value written so that it can go back into a sum and mean the same: 0.3, (-5), (1÷3) or ≈1.414…. */
  function literal(value, how = PLAIN, approx = false) {
    const mark = approx ? '≈' : '';
    const { n, d } = value;
    const minus = value.s < 0n && n !== 0n ? '-' : '';
    const { ends, places: needed } = places(d);
    if (!ends || needed > 1000) return `${mark}(${minus}${n}÷${d})`;
    const text = minus + point((n * 10n ** BigInt(needed)) / d, needed).replace('.', how.decimal);
    return minus ? `${mark}(${text})` : `${mark}${text}`;
  }

  /**
   * The plus-or-minus key: change the sign of the number, constant or bracket the sum ends with (with the function in
   * front of the bracket). After + it is bracketed, 5 + (−3); a percent is not, since 200 + (−10%) would no longer take a
   * tenth of 200.
   */
  function toggleSign(text, how = PLAIN) {
    const { last } = patterns(how);
    const sum = text.replace(/\s+$/, '');
    if (!sum) return '−';
    const percent = sum.endsWith('%');
    const body = percent ? sum.slice(0, -1) : sum;
    let start;
    if (body.endsWith(')')) {
      let depth = 0;
      for (start = body.length - 1; start >= 0; start--) {
        if (body[start] === ')') depth += 1;
        if (body[start] === '(' && --depth === 0) break;
      }
      if (start < 0) return text;
      const bracketed = new RegExp(`^\\([-−](${last})\\)$`).exec(body.slice(start));
      const name = /(?:asinh|acosh|atanh|asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|sqrt|cbrt|abs|log|ln|√|∛)$/.exec(body.slice(0, start));
      if (bracketed && !name) return body.slice(0, start) + bracketed[1] + (percent ? '%' : '');
      if (name) start -= name[0].length;
    } else {
      const found = new RegExp(`(?:${last})(?:[eE][+\\-−]?\\d+)?$|π$|(?<![a-z])e$`).exec(body);
      if (!found) return text;
      start = found.index;
    }
    if (body[start - 1] === '≈') start -= 1;
    const before = sum.slice(0, start);
    const operand = sum.slice(start);
    if (/(^|[(+\-−–*×·/÷xX^]|\bof)\s*[-−]$/.test(before)) return before.slice(0, -1) + operand;
    if (percent || /(^|\()\s*$/.test(before)) return `${before}−${operand}`;
    return `${before}(−${operand})`;
  }

  /**
   * A typed sum with its numbers rewritten from one style into another; everything else is left as typed. A number that
   * was grouped stays grouped when the new style groups. Something that is not a number in the old style is not touched.
   */
  function restyle(text, from, to) {
    const { number: NUMBER, ungroup } = patterns(from);
    let out = '';
    let i = 0;
    while (i < text.length) {
      const rest = text.slice(i);
      const found = NUMBER.exec(rest);
      const broken = /^[\d.,]+/.exec(rest);
      if (found && !/^[\d.,]/.test(rest.slice(found[0].length))) {
        const [int, frac] = found[1].split(from.decimal);
        const digits = int.replace(ungroup, '');
        out += (found[2] ? group(digits, to.group) : digits) + (frac === undefined ? '' : to.decimal + frac) + found[0].slice(found[1].length);
        i += found[0].length;
      } else {
        const keep = broken ? broken[0] : rest[0];
        out += keep;
        i += keep.length;
      }
    }
    return out;
  }

  /** Does the sum use an angle, so that degrees or radians changes what it means? */
  const usesAngle = (text) => /(sin|cos|tan)(?![a-z])/i.test(text.replace(/(sin|cos|tan)h/gi, '').replace(/a(sinh|cosh|tanh)/gi, ''));

  const api = { evaluate, format, literal, toggleSign, restyle, style, usesAngle, nameError, readConstants, expand, MAX_CONSTANTS, CANONICAL, tokens, SumError };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Calc = api;
}(this));
