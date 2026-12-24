'use strict';
// Show the work: sums one operation at a time, long division, linear and quadratic equations, and two equations in two
// unknowns. Every step is a rule with a name, done on exact fractions; there is no algebra library. The answer is then
// checked a second way (put back into what was typed, or worked out again by the calculator), and when the two disagree
// no answer is given. Anything outside these rules is said to be outside them. The page loads this as a script; the
// tests load it with require.
//
// A line of maths is a list of pieces: a string, { frac: [top, bottom] }, { sup: pieces } or { root: pieces }. The
// screen draws them, and toText writes them in one line.
(function (root) {
  const Calc = typeof require === 'function' ? require('./engine.js') : root.Calc;
  const Fraction = typeof require === 'function' ? require('fraction.js') : root.Fraction;

  const MINUS = '−';
  const fail = (message) => { throw new Calc.SumError('steps', message); };
  const BEYOND = 'I can’t show steps for this. Steps cover sums, straight-line and quadratic equations in x, and two equations in x and y.';

  // ---- Fractions

  const F = (n, d = 1n) => new Fraction(n, d);
  const ZERO = F(0n);
  const ONE = F(1n);
  const sign = (f) => (f.n === 0n ? 0 : f.s < 0n ? -1 : 1);
  const top = (f) => (f.s < 0n ? -f.n : f.n);
  const isInt = (f) => f.d === 1n;
  const same = (a, b) => top(a) === top(b) && a.d === b.d;
  const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
  const lcm = (a, b) => (a / gcd(a, b)) * b;
  const small = (f) => { if (f.n.toString().length > 40 || f.d.toString().length > 40) fail('Those numbers are too large to show the working for. Scientific gives the answer.'); return f; };

  /** The whole square root of n, or null. */
  function isqrt(n) {
    if (n < 0n) return null;
    if (n < 2n) return n;
    let x = BigInt(Math.floor(Math.sqrt(Number(n))));
    while (x * x > n) x -= 1n;
    while ((x + 1n) * (x + 1n) <= n) x += 1n;
    return x * x === n ? x : null;
  }

  // ---- Writing

  /** How numbers are written for one problem: decimals when it was typed with decimals, fractions otherwise. */
  function writer(how, decimals) {
    const mark = (text) => (how.decimal === ',' ? text.replace('.', ',') : text);
    /** A value that is not below zero. */
    const plain = (f) => {
      const n = top(f) < 0n ? -top(f) : top(f);
      if (f.d === 1n) return [String(n)];
      if (decimals) {
        let d = f.d;
        let twos = 0;
        let fives = 0;
        while (d % 2n === 0n) { d /= 2n; twos += 1; }
        while (d % 5n === 0n) { d /= 5n; fives += 1; }
        const places = Math.max(twos, fives);
        if (d === 1n && places <= 6) {
          const text = ((n * 10n ** BigInt(places)) / f.d).toString().padStart(places + 1, '0');
          return [mark(`${text.slice(0, -places)}.${text.slice(-places)}`)];
        }
      }
      return [{ frac: [[String(n)], [String(f.d)]] }];
    };
    const num = (f) => (sign(f) < 0 ? [MINUS, ...plain(f)] : plain(f));
    /** In the middle of a line, a negative number goes in brackets. */
    const inside = (f) => (sign(f) < 0 ? ['(', ...num(f), ')'] : num(f));
    /** Terms such as [[2, 'x²'], [−3, 'x'], [1, '']] as “2x² − 3x + 1”. */
    const terms = (list) => {
      const out = [];
      for (const [c, name] of list) {
        if (sign(c) === 0) continue;
        const size = sign(c) < 0 ? c.neg() : c;
        if (out.length) out.push(sign(c) < 0 ? ` ${MINUS} ` : ' + ');
        else if (sign(c) < 0) out.push(MINUS);
        if (!name) out.push(...plain(size));
        else {
          if (!same(size, ONE)) out.push(...plain(size));
          out.push(...(name.endsWith('²') ? [name.slice(0, -1), { sup: ['2'] }] : [name]));
        }
      }
      return out.length ? out : ['0'];
    };
    return { num, inside, terms, plain };
  }

  function toText(pieces) {
    return pieces.map((p) => {
      if (typeof p === 'string') return p;
      const wrap = (list) => { const text = toText(list); return /^[\d.,]+$|^\w$/.test(text) ? text : `(${text})`; };
      if (p.frac) return `${wrap(p.frac[0])}/${wrap(p.frac[1])}`;
      if (p.sup) { const text = toText(p.sup); return text === '2' ? '²' : `^${wrap(p.sup)}`; }
      return `√${wrap(p.root)}`;
    }).join('');
  }

  // ---- Reading what was typed

  /** The tokens of one side as a tree. */
  function tree(list) {
    let at = 0;
    let depth = 0;
    const peek = () => list[at]?.type;
    const take = () => list[at++];
    const deeper = (fn) => { if (++depth > 60) fail('That has too many brackets inside each other.'); const out = fn(); depth -= 1; return out; };
    const starts = () => ['(', 'function', 'constant', 'var'].includes(peek());
    // As the calculator has it: a percent standing alone takes its share of what is on the left, unless that is a percent too.
    const isPercent = (n) => n.op === 'pct' || (n.op === 'neg' && isPercent(n.a)) || n.percent === true;
    function sum() {
      let a = product();
      while (peek() === '+' || peek() === '-') {
        const op = take().type;
        const b = product();
        a = { op, a, b, takes: isPercent(b) && !isPercent(a), percent: isPercent(a) && isPercent(b) };
      }
      return a;
    }
    function product() {
      let a = signed();
      for (;;) {
        if (peek() === '*') { take(); a = { op: '*', a, b: signed() }; } else if (peek() === '/') {
          take();
          const b = signed();
          if (starts()) fail(`That can be read two ways. Put a × or more brackets before the “${list[at].text}”.`);
          a = { op: '/', a, b };
        } else if (starts() && a.op !== 'pct') a = { op: '*', a, b: value(), unwritten: true };
        else return a;
      }
    }
    function signed() {
      if (peek() === '-') {
        take();
        const a = deeper(signed);
        return a.op === 'pct' ? { op: 'pct', a: { op: 'neg', a: a.a } } : { op: 'neg', a };
      }
      if (peek() === '+' || peek() === '≈') { take(); return deeper(signed); }
      return value();
    }
    function value() {
      const base = powered();
      if (peek() !== '%') return base;
      take();
      if (peek() !== 'of') return { op: 'pct', a: base };
      take();
      return { op: 'of', a: { op: 'pct', a: base }, b: deeper(signed) };
    }
    function powered() {
      let a = primary();
      while (peek() === '!') { take(); a = { op: 'fact', a }; }
      if (peek() !== '^') return a;
      take();
      return { op: '^', a, b: deeper(signed) };
    }
    function bracketed() {
      const inner = deeper(sum);
      if (peek() === ')') take();
      else if (peek() !== undefined) fail('A closing bracket “)” is missing.');
      return inner;
    }
    function primary() {
      const token = take();
      if (!token) fail('It isn’t finished.');
      if (token.type === 'var') return { op: 'var', name: token.text.toLowerCase() };
      if (token.type === 'number') return { op: 'num', v: token.value };
      if (token.type === 'constant') { if (!token.value || token.percent) fail(BEYOND); return { op: 'num', v: token.value }; }
      if (token.type === '(') return { op: 'paren', a: bracketed() };
      if (token.type === 'function') {
        if (token.name !== 'sqrt') fail(BEYOND);
        if (token.root && peek() !== '(') return { op: 'sqrt', a: deeper(powered) };
        if (take()?.type !== '(') fail('Put “(” after sqrt.');
        return { op: 'sqrt', a: bracketed() };
      }
      if (token.type === ')') fail('There is a “)” with nothing before it to close.');
      return fail(`A number is missing before “${token.text}”.`);
    }
    const got = sum();
    if (at < list.length) fail(list[at].type === ')' ? 'There is a “)” too many.' : `A sign such as + or × is missing before “${list[at].text}”.`);
    return got;
  }

  // ---- Sums, one operation at a time

  const RANK = { fact: 4, '^': 4, sqrt: 4, pct: 4, neg: 3, of: 2, '*': 2, '/': 2, '+': 1, '-': 1 };

  /** A tree back into a line, with the brackets that were typed. */
  function write(node, w) {
    const join = (sym) => [...write(node.a, w), sym, ...write(node.b, w)];
    switch (node.op) {
      case 'num': return w.num(node.v);
      case 'var': return [node.name];
      case 'paren': return ['(', ...write(node.a, w), ')'];
      case 'neg': return [MINUS, ...write(node.a, w)];
      case 'pct': return [...write(node.a, w), '%'];
      case 'of': return [...write(node.a, w), ' of ', ...write(node.b, w)];
      case 'fact': return [...write(node.a, w), '!'];
      case 'sqrt': return [{ root: write(node.a, w) }];
      case '^': return [...write(node.a, w), { sup: write(node.b, w) }];
      case '*': {
        // “2x” and “2(x + 1)” stay as typed; once a number stands where the letter was, the × is written.
        const right = write(node.b, w);
        return node.unwritten && !/^[\d−]/.test(toText(right)) ? [...write(node.a, w), ...right] : join(' × ');
      }
      case '/': return join(' ÷ ');
      case '+': return join(' + ');
      default: return join(` ${MINUS} `);
    }
  }

  /** The number a part has come to, through any brackets left round it (a negative number keeps its brackets). */
  const value = (node) => (node.op === 'num' ? node.v : node.op === 'paren' ? value(node.a) : null);

  /** The next operation that can be done: inside the most brackets, then the strongest, then the leftmost. */
  function next(node, depth = 0, order = { n: 0 }) {
    if (node.op === 'num' || node.op === 'var') return null;
    const inner = depth + (node.op === 'paren' || node.op === 'sqrt' ? 1 : 0);
    let best = null;
    const consider = (found) => { if (found && (!best || found.depth > best.depth || (found.depth === best.depth && found.rank > best.rank))) best = found; };
    // 200 + 10% takes the percent of the left side, so that percent is not done on its own.
    const taking = node.takes === true && node.b.op === 'pct';
    if (node.a) consider(next(node.a, inner, order));
    if (node.b) consider(next(taking ? node.b.a : node.b, inner, order));
    if (taking && value(node.a) !== null && value(node.b.a) !== null) consider({ node, depth, rank: RANK[node.op] });
    if (node.op !== 'paren' && value(node.a) !== null && (!node.b || value(node.b) !== null)) consider({ node, depth, rank: RANK[node.op] });
    return best;
  }

  /** Brackets around a lone number say nothing more. */
  function unwrap(node) {
    if (node.a) node.a = unwrap(node.a);
    if (node.b) node.b = unwrap(node.b);
    return node.op === 'paren' && node.a.op === 'num' && sign(node.a.v) >= 0 ? node.a : node;
  }

  /** One operation: its value, what it is called and why. */
  function operate(node, w) {
    const a = value(node.a) ?? value(node.a.a);
    const b = node.b ? value(node.b) ?? value(node.b.a) : undefined;
    const line = (l, r) => [...l, ' = ', ...r];
    const out = (v, title, why, detail = []) => ({ v: small(v), title, why, detail });
    const taking = node.takes === true && node.b.op === 'pct';
    if (taking) {
      const part = a.mul(b).div(F(100n));
      const v = node.op === '+' ? a.add(part) : a.sub(part);
      return out(v, `${node.op === '+' ? 'Add' : 'Take off'} the percent`, `${toText(w.num(b))}% of ${toText(w.num(a))} is ${toText(w.num(part))}.`,
        [line([...w.inside(a), ' × ', ...w.num(b), ' ÷ 100'], w.num(part)), line([...w.inside(a), node.op === '+' ? ' + ' : ` ${MINUS} `, ...w.inside(part)], w.num(v))]);
    }
    const done = (v, l) => [line(l, w.num(v))];
    if (node.op === 'neg') return out(a.neg(), 'Change the sign', 'A minus in front of a number makes it its opposite.', done(a.neg(), [MINUS, ...w.inside(a)]));
    if (node.op === 'pct') { const v = a.div(F(100n)); return out(v, 'Percent', '% means hundredths, so divide by 100.', done(v, [...w.num(a), '%'])); }
    if (node.op === 'of' || node.op === '*') {
      const v = a.mul(b);
      if (!isInt(a) && !isInt(b)) return out(v, 'Multiply the fractions', 'Multiply the tops together and the bottoms together, then cancel.', done(v, [...w.inside(a), ' × ', ...w.inside(b)]));
      return out(v, node.op === 'of' ? 'Take the percent of it' : 'Multiply', node.op === 'of' ? '“Of” means multiply.' : 'Multiplying and dividing come before adding and taking away, from left to right.', done(v, [...w.inside(a), ' × ', ...w.inside(b)]));
    }
    if (node.op === '/') {
      if (sign(b) === 0) fail(sign(a) === 0 ? 'Zero divided by zero has no answer.' : 'You can’t divide by zero.');
      const v = a.div(b);
      if (!isInt(b)) return out(v, 'Divide by a fraction', 'Turn the second fraction upside down and multiply.',
        [line([...w.inside(a), ' ÷ ', ...w.inside(b)], [...w.inside(a), ' × ', ...w.inside(ONE.div(b))]), line([...w.inside(a), ' × ', ...w.inside(ONE.div(b))], w.num(v))]);
      return out(v, 'Divide', 'Multiplying and dividing come before adding and taking away, from left to right.', done(v, [...w.inside(a), ' ÷ ', ...w.inside(b)]));
    }
    if (node.op === '+' || node.op === '-') {
      const v = node.op === '+' ? a.add(b) : a.sub(b);
      const sym = node.op === '+' ? ' + ' : ` ${MINUS} `;
      const word = node.op === '+' ? 'Add' : 'Take away';
      const written = w.num(a).concat(w.num(b)).some((p) => p.frac);
      if (written && a.d !== b.d) {
        const bottom = lcm(a.d, b.d);
        const over = (f) => [{ frac: [[`${top(f) < 0n ? MINUS : ''}${((top(f) < 0n ? -top(f) : top(f)) * (bottom / f.d))}`], [String(bottom)]] }];
        return out(v, `${word} the fractions`, `Give both the same bottom number, ${bottom}, then ${word.toLowerCase()} the tops${v.d === bottom ? '' : ' and cancel'}.`,
          [line([...w.num(a), sym, ...w.num(b)], [...over(a), sym, ...over(b)]), line([...over(a), sym, ...over(b)], w.num(v))]);
      }
      return out(v, word, 'Adding and taking away are done last, from left to right.', done(v, [...w.num(a), sym, ...w.inside(b)]));
    }
    if (node.op === '^') {
      if (!isInt(b) || b.n > 64n) fail(BEYOND);
      if (sign(a) === 0 && sign(b) < 0) fail('You can’t divide by zero.');
      const n = b.n;
      let v = F(top(a) ** n, a.d ** n);
      if (sign(b) < 0) v = ONE.div(v);
      const spread = n >= 2n && n <= 6n && sign(b) > 0 ? [...Array(Number(n))].flatMap((_, i) => (i ? [' × ', ...w.inside(a)] : w.inside(a))) : null;
      return out(v, 'Work out the power', sign(b) < 0 ? 'A negative power is one divided by the positive power.' : 'A power says how many times the number is multiplied by itself.',
        [line([...w.inside(a), { sup: w.num(b) }], spread ? [...spread, ' = ', ...w.num(v)] : w.num(v))]);
    }
    if (node.op === 'sqrt') {
      const n = sign(a) >= 0 ? isqrt(top(a)) : null;
      const d = isqrt(a.d);
      if (sign(a) < 0) fail('There is no square root of a negative number.');
      if (n === null || d === null) fail('That square root does not come out even, so there are no exact steps. Scientific gives it to many digits.');
      return out(F(n, d), 'Take the square root', 'The square root is the number that gives this when multiplied by itself.', done(F(n, d), [{ root: w.num(a) }]));
    }
    if (!isInt(a) || sign(a) < 0 || a.n > 20n) fail(BEYOND);
    let v = 1n;
    for (let i = 2n; i <= a.n; i++) v *= i;
    return out(F(v), 'Factorial', 'n! is every whole number from 1 to n multiplied together.', done(F(v), [...w.num(a), '!']));
  }

  /** The long division of two positive numbers that end, as rows of words. */
  function longDivision(a, b, w, how) {
    // Both are multiplied by the same power of ten until the divisor is whole.
    let scale = 1n;
    while ((b.n * scale) % b.d !== 0n && scale < 10n ** 12n) scale *= 10n;
    const divisor = (b.n * scale) / b.d;
    let t = 1n;
    while ((a.n * scale * t) % a.d !== 0n && t < 10n ** 12n) t *= 10n;
    const dividend = (a.n * scale * t) / a.d;
    const places = t.toString().length - 1;
    const digits = dividend.toString().padStart(places + 1, '0').split('');
    const whole = digits.length - places;
    if (digits.length > 24 || divisor.toString().length > 12) return null;
    const rows = [];
    const seen = new Map();
    let rest = 0n;
    let quotient = '';
    let repeats = false;
    for (let i = 0; i < whole + 12; i++) {
      if (i >= digits.length && rest === 0n) break;
      if (i >= digits.length) {
        if (seen.has(rest)) { repeats = true; break; }
        seen.set(rest, i);
      }
      if (i === whole) quotient += how.decimal;
      const digit = BigInt(digits[i] ?? '0');
      const now = rest * 10n + digit;
      const q = now / divisor;
      rest = now - q * divisor;
      quotient += String(q);
      if (q || rows.length) rows.push(`${divisor} goes into ${now} ${q} time${q === 1n ? '' : 's'}: ${q} × ${divisor} = ${q * divisor}, leaving ${rest}.`);
    }
    if (!rows.length) return null;
    const trimmed = quotient.replace(/^0+(?=\d)/, '');
    return {
      title: 'Long division',
      why: scale > 1n ? `Multiply both numbers by ${scale} so that you divide by a whole number: ${dividend / t}${places ? '…' : ''} ÷ ${divisor}.` : `Divide ${toText(w.num(a))} by ${divisor}, one digit at a time.`,
      detail: [],
      rows,
      result: `The digits give ${trimmed}${repeats ? '…, and from here they repeat' : rest ? '…, and they go on' : ''}.`,
    };
  }

  function sums(text, how, options, w) {
    let node = tree(Calc.tokens(text, how, options.constants));
    const steps = [];
    const first = write(node, w);
    const division = node.op === '/' && node.a.op === 'num' && node.b.op === 'num' && sign(node.a.v) > 0 && sign(node.b.v) > 0 && node.a.v.n % node.a.v.d === node.a.v.n % node.a.v.d;
    if (division) {
      const long = longDivision(node.a.v, node.b.v, w, how);
      if (long) steps.push(long);
    }
    for (let count = 0; node.op !== 'num'; count++) {
      node = unwrap(node);
      while (node.op === 'paren' && value(node) !== null) node = node.a;      // nothing left to be inside brackets with
      if (node.op === 'num') break;
      const found = next(node);
      if (!found || count > 60) fail(count > 60 ? 'That sum is too long to show step by step.' : BEYOND);
      const got = operate(found.node, w);
      for (const key of Object.keys(found.node)) delete found.node[key];
      Object.assign(found.node, { op: 'num', v: got.v });
      node = unwrap(node);
      const line = write(node, w);
      steps.push({ title: got.title, why: got.why, detail: got.detail, line: node.op === 'num' && !got.detail.length ? [...line] : line });
    }
    const answer = node.v;
    // The second way: the calculator works the whole sum out on its own.
    const again = Calc.evaluate(text, how, { constants: options.constants });
    if (!again.ok || again.approx || !same(again.value, answer)) fail('The two ways of working this out disagree, so no answer is given. Please report this sum.');
    const near = isInt(answer) ? '' : Calc.format(answer, 10, how).text;
    return {
      kind: 'sum',
      title: 'A sum, one operation at a time',
      problem: first,
      steps: steps.length ? steps : [{ title: 'Nothing to work out', why: 'It is a single number already.', detail: [], line: w.num(answer) }],
      answer: [w.num(answer)],
      note: near && toText(w.num(answer)).includes('/') ? `As a decimal: ${near}` : '',
      check: 'The calculator worked the whole sum out on its own and got the same answer.',
    };
  }

  // ---- Polynomials in x and y: a Map from "i,j" to the coefficient of x^i y^j

  const poly = (v, key = '0,0') => new Map(sign(v) === 0 ? [] : [[key, v]]);
  const coefficient = (p, key) => p.get(key) || ZERO;
  function add(p, q, factor = ONE) {
    const out = new Map(p);
    for (const [key, v] of q) {
      const sum = small(coefficient(out, key).add(v.mul(factor)));
      if (sign(sum) === 0) out.delete(key);
      else out.set(key, sum);
    }
    return out;
  }
  function times(p, q) {
    let out = new Map();
    for (const [k, v] of p) {
      for (const [m, u] of q) {
        const [i, j] = k.split(',').map(Number);
        const [s, t] = m.split(',').map(Number);
        if (i + s + j + t > 6) fail(BEYOND);
        out = add(out, poly(small(v.mul(u)), `${i + s},${j + t}`));
      }
    }
    return out;
  }
  const constantOf = (p) => ([...p.keys()].every((k) => k === '0,0') ? coefficient(p, '0,0') : null);

  function expand(node) {
    switch (node.op) {
      case 'num': return poly(node.v);
      case 'var': return poly(ONE, node.name === 'x' ? '1,0' : '0,1');
      case 'paren': return expand(node.a);
      case 'neg': return add(new Map(), expand(node.a), ONE.neg());
      case 'pct': return times(expand(node.a), poly(F(1n, 100n)));
      case 'of': case '*': return times(expand(node.a), expand(node.b));
      case '+': return add(expand(node.a), expand(node.b));
      case '-': return add(expand(node.a), expand(node.b), ONE.neg());
      case '/': {
        const by = constantOf(expand(node.b));
        if (by === null) fail('I can’t show steps for x or y underneath a division.');
        if (sign(by) === 0) fail('You can’t divide by zero.');
        return times(expand(node.a), poly(ONE.div(by)));
      }
      case '^': {
        const n = constantOf(expand(node.b));
        if (n === null || !isInt(n) || sign(n) < 0 || n.n > 6n) fail(BEYOND);
        let out = poly(ONE);
        const base = expand(node.a);
        for (let i = 0n; i < n.n; i++) out = times(out, base);
        return out;
      }
      case 'sqrt': {
        const c = constantOf(expand(node.a));
        const n = c && sign(c) >= 0 ? isqrt(top(c)) : null;
        const d = c && isqrt(c.d);
        if (c === null || n === null || d === null) fail(BEYOND);
        return poly(F(n, d));
      }
      default: return fail(BEYOND);
    }
  }

  const ORDER = [['2,0', 'x²'], ['1,1', 'xy'], ['0,2', 'y²'], ['1,0', 'x'], ['0,1', 'y'], ['0,0', '']];
  const writePoly = (p, w) => {
    const higher = [...p.keys()].filter((k) => !ORDER.some(([key]) => key === k));
    if (higher.length) fail(BEYOND);
    return w.terms(ORDER.map(([key, name]) => [coefficient(p, key), name]));
  };
  const equation = (l, r, w) => [...writePoly(l, w), ' = ', ...writePoly(r, w)];

  // ---- One equation in x

  /** What is moved across: “Subtract 3x from both sides”. */
  function moved(value, name, w) {
    const size = sign(value) < 0 ? value.neg() : value;
    const what = toText(w.terms([[size, name]]));
    return `${sign(value) < 0 ? 'Add' : 'Subtract'} ${what} ${sign(value) < 0 ? 'to' : 'from'} both sides`;
  }

  /** Brackets multiplied out, like terms collected, fractions cleared: the steps both kinds of equation start with. */
  function tidy(sides, w, steps) {
    let [l, r] = sides.map(expand);
    const before = [...write(sides[0], w), ' = ', ...write(sides[1], w)];
    const after = equation(l, r, w);
    if (toText(before).replace(/[ ×]/g, '') !== toText(after).replace(/[ ×]/g, '')) {
      const brackets = toText(before).includes('(');
      steps.push({ title: brackets ? 'Multiply out the brackets and collect like terms' : 'Collect like terms', why: 'Each side is written with one term of each kind.', detail: [], line: after });
    }
    const bottoms = [...l.values(), ...r.values()].reduce((m, v) => lcm(m, v.d), 1n);
    const fractions = [...l.values(), ...r.values()].some((v) => w.plain(v).some((p) => p.frac));
    if (bottoms > 1n && fractions) {
      l = times(l, poly(F(bottoms)));
      r = times(r, poly(F(bottoms)));
      steps.push({ title: `Multiply both sides by ${bottoms}`, why: 'This clears the fractions. Doing the same to both sides keeps them equal.', detail: [], line: equation(l, r, w) });
    }
    return [l, r];
  }

  /** Put the value into one side as typed. */
  function at(node, values) {
    const p = expand(node);
    let out = ZERO;
    for (const [key, c] of p) {
      const [i, j] = key.split(',').map(Number);
      let v = c;
      for (let k = 0; k < i; k++) v = v.mul(values.x);
      for (let k = 0; k < j; k++) v = v.mul(values.y);
      out = out.add(v);
    }
    return out;
  }
  /** The typed side with a number written in place of each letter. */
  const put = (node, values, w) => {
    const swap = (n) => {
      if (n.op === 'var') { const v = { op: 'num', v: values[n.name] }; return sign(v.v) < 0 ? { op: 'paren', a: v } : v; }
      const out = { ...n };
      if (out.a) out.a = swap(out.a);
      if (out.b) out.b = swap(out.b);
      // A letter written against its number, as in 2x, needs its × once it is a number.
      return out;
    };
    return write(swap(node), w);
  };

  function linear(sides, l, r, w, steps) {
    let a = coefficient(l, '1,0');
    const c = coefficient(r, '1,0');
    let b = coefficient(l, '0,0');
    let d = coefficient(r, '0,0');
    if (sign(c) !== 0) {
      a = a.sub(c);
      steps.push({ title: moved(c, 'x', w), why: 'This gathers every x on the left.', detail: [], line: [...w.terms([[a, 'x'], [b, '']]), ' = ', ...w.num(d)] });
    }
    if (sign(a) === 0) {
      const always = same(b, d);
      return {
        answer: [[always ? 'Every value of x is a solution' : 'There is no solution']],
        note: always ? 'Both sides are the same whatever x is.' : 'The x’s cancel and what is left is not true, so no x can make the two sides equal.',
        check: '',
      };
    }
    if (sign(b) !== 0) {
      d = d.sub(b);
      steps.push({ title: moved(b, '', w), why: 'This leaves the x term on its own.', detail: [], line: [...w.terms([[a, 'x']]), ' = ', ...w.num(d)] });
    }
    const x = small(d.div(a));
    if (!same(a, ONE)) steps.push({ title: `Divide both sides by ${toText(w.inside(a))}`, why: 'This leaves x alone.', detail: [], line: ['x = ', ...w.num(x)] });
    const left = at(sides[0], { x });
    const right = at(sides[1], { x });
    if (!same(left, right)) fail('The answer does not fit the equation as typed, so it is not given. Please report this.');
    return {
      answer: [['x = ', ...w.num(x)]],
      note: '',
      check: 'Put back into the equation as typed, both sides come to the same number.',
      checkLines: [['Left: ', ...put(sides[0], { x }, w), ' = ', ...w.num(left)], ['Right: ', ...put(sides[1], { x }, w), ' = ', ...w.num(right)]],
    };
  }

  // A root is p + q√r, all three fractions or whole numbers, with r not a square.

  /** √n as [outside, inside]: √12 is [2, 3]. */
  function surd(n) {
    let out = 1n;
    let rest = n;
    for (let f = 2n; f * f <= rest && f < 100000n; f++) {
      while (rest % (f * f) === 0n) { rest /= f * f; out *= f; }
    }
    return [out, rest];
  }
  /** p ± q√r written out, over one bottom number: (−1 + √3)/2. */
  function writeRoot(p, q, r, plus, w) {
    if (r === 1n) return w.num(plus ? p.add(q) : p.sub(q));
    const bottom = lcm(p.d, q.d);
    const whole = top(p) * (bottom / p.d);
    const times_ = top(q) * (bottom / q.d);
    const root = [...(times_ === 1n ? [] : [String(times_)]), { root: [String(r)] }];
    const over = whole === 0n ? (plus ? root : [MINUS, ...root]) : [...w.num(F(whole)), plus ? ' + ' : ` ${MINUS} `, ...root];
    return bottom === 1n ? over : [{ frac: [over, [String(bottom)]] }];
  }
  const approximate = (p, q, r, plus, how) => {
    const n = (f) => Number(top(f)) / Number(f.d);
    const v = n(p) + (plus ? 1 : -1) * n(q) * Math.sqrt(Number(r));
    const text = String(Number(v.toPrecision(10))).replace('-', MINUS);
    return how.decimal === ',' ? text.replace('.', ',') : text;
  };

  function quadratic(sides, l, r, w, steps, how, method) {
    let p = add(l, r, ONE.neg());
    if (r.size) steps.push({ title: 'Bring everything to the left', why: 'A quadratic is solved in the form ax² + bx + c = 0.', detail: [], line: [...writePoly(p, w), ' = 0'] });
    const bottoms = [...p.values()].reduce((m, v) => lcm(m, v.d), 1n);
    let factor = F(bottoms);
    if (sign(coefficient(p, '2,0')) < 0) factor = factor.neg();
    const whole = times(p, poly(factor));
    const common = [...whole.values()].reduce((m, v) => gcd(m, v.n), 0n);
    if (common > 1n) factor = factor.div(F(common));
    if (!same(factor, ONE)) {
      p = times(p, poly(factor));
      const how2 = same(factor, ONE.neg()) ? 'Multiply both sides by −1' : top(factor) === 1n || top(factor) === -1n ? `Divide both sides by ${toText(w.inside(ONE.div(factor)))}` : `Multiply both sides by ${toText(w.inside(factor))}`;
      steps.push({ title: how2, why: 'Smaller whole numbers, with x² positive, are easier to work with. The solutions stay the same.', detail: [], line: [...writePoly(p, w), ' = 0'] });
    }
    const a = coefficient(p, '2,0');
    const b = coefficient(p, '1,0');
    const c = coefficient(p, '0,0');
    const D = top(b) * top(b) - 4n * top(a) * top(c);      // whole numbers by now
    const root = D >= 0n ? isqrt(D) : null;
    const twoA = F(2n).mul(a);
    let use = method;
    if (use === 'factor' && root === null) {
      steps.push({ title: 'It does not factor with whole numbers', why: D < 0n ? 'There are no real solutions to factor.' : `b² − 4ac = ${D} is not a square, so the formula is used instead.`, detail: [], line: null });
      use = 'formula';
    }
    if (!['factor', 'formula', 'square'].includes(use)) use = root !== null ? 'factor' : 'formula';

    const solutions = [];        // { p, q, r, plus }
    const x = ['x', { sup: ['2'] }];
    if (use === 'formula') {
      steps.push({ title: 'Read off a, b and c', why: 'They are the numbers in ax² + bx + c = 0.', detail: [], line: [`a = ${toText(w.num(a))},  b = ${toText(w.num(b))},  c = ${toText(w.num(c))}`] });
      steps.push({ title: 'Work out b² − 4ac', why: 'It says how many solutions there are: two if it is above zero, one if it is zero, none if it is below.', detail: [[...w.inside(b), { sup: ['2'] }, ` ${MINUS} 4 × `, ...w.inside(a), ' × ', ...w.inside(c), ` = ${D < 0n ? MINUS : ''}${D < 0n ? -D : D}`]], line: null });
      if (D >= 0n) steps.push({ title: 'Use the quadratic formula', why: 'x = (−b ± √(b² − 4ac)) ÷ 2a solves every quadratic.', detail: [], line: ['x = ', { frac: [[...w.num(b.neg()), ' ± ', { root: [String(D)] }], w.num(twoA)] }] });
      if (D > 0n && root === null) {
        const [outer, rest] = surd(D);
        if (outer > 1n) steps.push({ title: 'Simplify the square root', why: `${D} is ${outer * outer} × ${rest}, and the square root of ${outer * outer} is ${outer}.`, detail: [], line: [{ root: [String(D)] }, ' = ', String(outer), { root: [String(rest)] }] });
      }
    }
    if (use === 'square') {
      const half = b.div(twoA);
      const k = half.mul(half).sub(c.div(a));
      if (!same(a, ONE)) steps.push({ title: `Divide both sides by ${toText(w.num(a))}`, why: 'Completing the square needs x² on its own.', detail: [], line: [...w.terms([[ONE, 'x²'], [b.div(a), 'x'], [c.div(a), '']]), ' = 0'] });
      if (sign(c) !== 0) steps.push({ title: moved(c.div(a), '', w), why: 'The x terms stay on the left.', detail: [], line: [...w.terms([[ONE, 'x²'], [b.div(a), 'x']]), ' = ', ...w.num(c.div(a).neg())] });
      if (sign(half) !== 0) {
        steps.push({ title: `Add ${toText(w.num(half.mul(half)))} to both sides`, why: `It is half of ${toText(w.num(b.div(a)))}, squared, and it makes the left side a perfect square.`, detail: [], line: [...w.terms([[ONE, 'x²'], [b.div(a), 'x'], [half.mul(half), '']]), ' = ', ...w.num(k)] });
        steps.push({ title: 'Write the left side as a square', why: 'x² + 2hx + h² is (x + h)².', detail: [], line: ['(', ...w.terms([[ONE, 'x'], [half, '']]), ')', { sup: ['2'] }, ' = ', ...w.num(k)] });
      }
      if (sign(k) >= 0) steps.push({ title: 'Take the square root of both sides', why: 'A square root can be plus or minus.', detail: [], line: [...w.terms([[ONE, 'x'], [half, '']]), ' = ±', { root: w.num(k) }] });
    }

    if (D < 0n) {
      return { answer: [['No real solutions']], note: `b² − 4ac is below zero (${MINUS}${-D}), and no real number squared is negative. The curve y = the left side never crosses zero.`, check: '' };
    }

    const P = b.neg().div(twoA);
    let out = 1n;
    let inside = 1n;
    if (root === null) [out, inside] = surd(D);
    const Q = root !== null ? F(root).div(twoA) : F(out).div(twoA);
    const qAbs = sign(Q) < 0 ? Q.neg() : Q;
    solutions.push({ p: P, q: qAbs, r: inside, plus: false });
    if (D !== 0n) solutions.push({ p: P, q: qAbs, r: inside, plus: true });

    if (use === 'factor') {
      const r1 = P.sub(root !== null ? qAbs : ZERO);
      const r2 = P.add(qAbs);
      const bracket = (v) => w.terms([[F(v.d), 'x'], [F(-top(v)), '']]);
      const lead = a.div(F(r1.d * r2.d));
      const lines = [...(same(lead, ONE) ? [] : w.num(lead)), '(', ...bracket(r1), ')(', ...bracket(r2), ') = 0'];
      const ac = a.mul(c);
      const m = a.neg().mul(r1);
      const n = a.neg().mul(r2);
      steps.push({
        title: 'Factor',
        why: same(a, ONE) ? `Two numbers that multiply to ${toText(w.num(c))} and add to ${toText(w.num(b))} are ${toText(w.num(m))} and ${toText(w.num(n))}.`
          : `Two numbers that multiply to a × c = ${toText(w.num(ac))} and add to b = ${toText(w.num(b))} are ${toText(w.num(m))} and ${toText(w.num(n))}; splitting bx with them lets the terms be grouped.`,
        detail: same(a, ONE) ? [] : [[...w.terms([[a, 'x²'], [m, 'x'], [n, 'x'], [c, '']]), ' = 0']],
        line: lines,
      });
      steps.push({ title: 'One of the factors is zero', why: 'A product is zero only when one of its parts is zero.', detail: [], line: D === 0n ? [...bracket(r1), ' = 0'] : [...bracket(r1), ' = 0   or   ', ...bracket(r2), ' = 0'] });
    }

    const written = solutions.map((s) => writeRoot(s.p, s.q, s.r, s.plus, w));
    if (use === 'square' && sign(P) !== 0) steps.push({ title: moved(P.neg(), '', w), why: 'This leaves x alone.', detail: [], line: joined(written) });
    else steps.push({ title: D === 0n ? 'One solution' : 'The two solutions', why: D === 0n ? 'b² − 4ac is zero, so both factors are the same.' : 'Each sign gives one.', detail: [], line: joined(written) });

    // Put each back into the equation as typed: (x = p ± q√r) must give a part without the root and a part with it, both equal on the two sides.
    const full = add(expand(sides[0]), expand(sides[1]), ONE.neg());
    const A = coefficient(full, '2,0');
    const B = coefficient(full, '1,0');
    const C = coefficient(full, '0,0');
    for (const s of solutions) {
      const q = s.plus ? s.q : s.q.neg();
      const plain = A.mul(s.p.mul(s.p).add(q.mul(q).mul(F(s.r)))).add(B.mul(s.p)).add(C);
      const rooted = F(2n).mul(A).mul(s.p).mul(q).add(B.mul(q));
      const fine = s.r === 1n ? sign(plain.add(rooted)) === 0 : sign(plain) === 0 && sign(rooted) === 0;
      if (!fine) fail('An answer does not fit the equation as typed, so it is not given. Please report this.');
    }
    const near = solutions.filter((s) => s.r !== 1n || toText(writeRoot(s.p, s.q, s.r, s.plus, w)).includes('/')).map((s) => `x ≈ ${approximate(s.p, s.q, s.r, s.plus, how)}`);
    return {
      answer: written.map((line) => ['x = ', ...line]),
      note: near.length ? `As decimals: ${near.join(',  ')}` : '',
      check: `Put back into the equation as typed, ${solutions.length > 1 ? 'each answer makes' : 'the answer makes'} the two sides equal, exactly.`,
    };
  }
  const joined = (list) => list.flatMap((line, i) => (i ? ['   or   x = ', ...line] : ['x = ', ...line]));

  // ---- Two equations in x and y

  function pair(equations, w, how, method) {
    const steps = [];
    const std = equations.map((sides, i) => {
      const [l, r] = sides.map(expand);
      for (const p of [l, r]) if ([...p.keys()].some((k) => !['1,0', '0,1', '0,0'].includes(k))) fail('Two equations are shown step by step when both are straight lines: no x², xy or y².');
      let A = coefficient(l, '1,0').sub(coefficient(r, '1,0'));
      let B = coefficient(l, '0,1').sub(coefficient(r, '0,1'));
      let C = coefficient(r, '0,0').sub(coefficient(l, '0,0'));
      const bottoms = lcm(lcm(A.d, B.d), C.d);
      let why = 'Every x and y on the left, the plain number on the right.';
      if (bottoms > 1n) { A = A.mul(F(bottoms)); B = B.mul(F(bottoms)); C = C.mul(F(bottoms)); why += ` Both sides are multiplied by ${bottoms} to clear the fractions.`; }
      const line = [...w.terms([[A, 'x'], [B, 'y']]), ' = ', ...w.num(C)];
      steps.push({ title: `Tidy equation ${i + 1}`, why, detail: [], line });
      return { A, B, C };
    });
    const [e, f] = std;
    const det = e.A.mul(f.B).sub(f.A.mul(e.B));
    if (sign(det) === 0) {
      const alike = sign(e.A.mul(f.C).sub(f.A.mul(e.C))) === 0 && sign(e.B.mul(f.C).sub(f.B.mul(e.C))) === 0;
      const empty = [e, f].some((q) => sign(q.A) === 0 && sign(q.B) === 0 && sign(q.C) !== 0);
      return {
        steps,
        answer: [[alike && !empty ? 'There are endlessly many solutions' : 'There is no solution']],
        note: alike && !empty ? 'The two equations say the same thing, so every point that fits one fits both.' : 'The two equations contradict each other: as lines they are parallel and never meet.',
        check: '',
      };
    }
    const unit = (v) => same(v, ONE) || same(v, ONE.neg());
    const singles = std.flatMap((q, i) => [['x', q.A, i], ['y', q.B, i]]).filter(([, v]) => unit(v));
    let use = method === 'substitute' || method === 'eliminate' ? method : singles.length ? 'substitute' : 'eliminate';
    let x;
    let y;
    if (use === 'substitute') {
      const [name, , from] = singles[0] || [sign(e.A) !== 0 ? 'x' : 'y', null, 0];
      let one = std[from];
      let other = std[1 - from];
      const other_ = name === 'x' ? 'y' : 'x';
      const own = name === 'x' ? one.A : one.B;
      const rest = name === 'x' ? one.B : one.A;
      const m = rest.neg().div(own);      // name = m × other + k
      const k = one.C.div(own);
      if (sign(own) === 0) use = 'eliminate';
      else {
        const expr = w.terms([[m, other_], [k, '']]);
        steps.push({ title: `Make ${name} the subject of equation ${from + 1}`, why: 'Then it can be put into the other equation.', detail: [], line: [`${name} = `, ...expr] });
        const p = name === 'x' ? other.A : other.B;
        const q = name === 'x' ? other.B : other.A;
        const lead = p.mul(m).add(q);
        const constant = p.mul(k);
        steps.push({ title: `Put that into equation ${2 - from}`, why: `Now there is only ${other_}.`, detail: [[...(same(p, ONE) ? [] : w.inside(p)), '(', ...expr, ')', ...(sign(q) === 0 ? [] : [sign(q) < 0 ? ` ${MINUS} ` : ' + ', ...w.terms([[sign(q) < 0 ? q.neg() : q, other_]])]), ' = ', ...w.num(other.C)]], line: [...w.terms([[lead, other_], [constant, '']]), ' = ', ...w.num(other.C)] });
        const value2 = small(other.C.sub(constant).div(lead));
        steps.push({ title: `Solve for ${other_}`, why: 'Take the plain number across, then divide.', detail: sign(constant) === 0 ? [] : [[...w.terms([[lead, other_]]), ' = ', ...w.num(other.C.sub(constant))]], line: [`${other_} = `, ...w.num(value2)] });
        const value1 = small(m.mul(value2).add(k));
        steps.push({ title: `Find ${name}`, why: `Put ${other_} back.`, detail: [], line: [`${name} = `, ...w.num(value1)] });
        x = name === 'x' ? value1 : value2;
        y = name === 'x' ? value2 : value1;
        one = other = null;
      }
    }
    if (use === 'eliminate') {
      // Multiply so that the x (or y) terms match, subtract, solve, and put back.
      const name = sign(e.A) !== 0 && sign(f.A) !== 0 ? 'x' : 'y';
      const key = name === 'x' ? 'A' : 'B';
      const other_ = name === 'x' ? 'y' : 'x';
      const okey = name === 'x' ? 'B' : 'A';
      if (sign(e[key]) === 0 || sign(f[key]) === 0) {
        // One equation has only one letter already.
        const [only, both] = sign(e[okey]) !== 0 && sign(e[key]) === 0 ? [e, f] : [f, e];
        const v2 = small(only.C.div(only[okey]));
        steps.push({ title: `One equation gives ${other_} at once`, why: `It has no ${name}.`, detail: [], line: [`${other_} = `, ...w.num(v2)] });
        const v1 = small(both.C.sub(both[okey].mul(v2)).div(both[key]));
        steps.push({ title: `Put it into the other to find ${name}`, why: 'Take the number across, then divide.', detail: [[...w.terms([[both[key], name]]), ' + ', ...w.inside(both[okey].mul(v2)), ' = ', ...w.num(both.C)]], line: [`${name} = `, ...w.num(v1)] });
        x = name === 'x' ? v1 : v2;
        y = name === 'x' ? v2 : v1;
      } else {
        const whole = isInt(e[key]) && isInt(f[key]);
        const l = whole ? F(lcm(e[key].n, f[key].n)) : e[key].mul(f[key]);
        let me = l.div(e[key]);
        let mf = l.div(f[key]);
        if (sign(me) < 0) { me = me.neg(); mf = mf.neg(); }
        const scaled = (q, m) => ({ A: q.A.mul(m), B: q.B.mul(m), C: q.C.mul(m) });
        const g = scaled(e, me);
        const h = scaled(f, mf);
        const show = (q) => [...w.terms([[q.A, 'x'], [q.B, 'y']]), ' = ', ...w.num(q.C)];
        steps.push({ title: `Make the ${name} terms match`, why: `Multiply equation 1 by ${toText(w.inside(me))} and equation 2 by ${toText(w.inside(mf))}.`, detail: [show(g)], line: show(h) });
        const takeAway = same(g[key], h[key]);
        const lead = takeAway ? g[okey].sub(h[okey]) : g[okey].add(h[okey]);
        const C = takeAway ? g.C.sub(h.C) : g.C.add(h.C);
        steps.push({ title: takeAway ? 'Subtract one from the other' : 'Add the two', why: `The ${name} terms cancel, leaving only ${other_}.`, detail: [], line: [...w.terms([[lead, other_]]), ' = ', ...w.num(C)] });
        const v2 = small(C.div(lead));
        steps.push({ title: `Solve for ${other_}`, why: `Divide both sides by ${toText(w.inside(lead))}.`, detail: [], line: [`${other_} = `, ...w.num(v2)] });
        const v1 = small(e.C.sub(e[okey].mul(v2)).div(e[key]));
        steps.push({ title: `Find ${name}`, why: `Put ${other_} into equation 1.`, detail: [[...w.terms([[e[key], name]]), ' + ', ...w.inside(e[okey].mul(v2)), ' = ', ...w.num(e.C)]], line: [`${name} = `, ...w.num(v1)] });
        x = name === 'x' ? v1 : v2;
        y = name === 'x' ? v2 : v1;
      }
    }
    const checkLines = equations.map((sides, i) => {
      const left = at(sides[0], { x, y });
      const right = at(sides[1], { x, y });
      if (!same(left, right)) fail('The answer does not fit both equations as typed, so it is not given. Please report this.');
      return [`Equation ${i + 1}: `, ...put(sides[0], { x, y }, w), ' = ', ...w.num(left), ...(toText(put(sides[1], { x, y }, w)) === toText(w.num(right)) ? [] : [', and the right side is ', ...w.num(right)])];
    });
    return { steps, answer: [['x = ', ...w.num(x)], ['y = ', ...w.num(y)]], note: '', check: 'Put back into both equations as typed, each side matches.', checkLines };
  }

  // ---- The way in

  /**
   * The working for what was typed: a sum, one equation in x, or two equations in x and y (on two lines, or with “;”
   * between them). Returns { ok: true, kind, title, problem, steps: [{ title, why, detail, line, rows }], answer, note,
   * check, checkLines } or { ok: false, error }.
   */
  function solve(text, how, { constants = null, method = 'auto' } = {}) {
    try {
      const typed = String(text).trim();
      if (!typed) fail('Type a sum or an equation.');
      if (typed.length > 500) fail('That is too long to show step by step.');
      const lines = typed.split(/[\n;]+/).map((l) => l.trim()).filter(Boolean);
      const w = writer(how, typed.includes('%') || new RegExp(`\\d\\${how.decimal}\\d|(^|[^\\d])\\${how.decimal}\\d`).test(typed));
      const sum = lines.length === 1 && !/=\s*\S/.test(lines[0]);
      if (sum) return { ok: true, ...sums(lines[0].replace(/\s*=\s*$/, ''), how, { constants }, w) };
      if (lines.length > 2) fail('Steps are shown for one equation, or two together.');
      const equations = lines.map((line) => {
        const sides = line.split('=');
        if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) fail(lines.length > 1 ? 'Write each equation with one “=”, one equation on each line.' : 'An equation has one “=”, with something on each side.');
        return sides.map((side) => tree(Calc.tokens(side, how, constants, 'xXyY')));
      });
      const names = new Set(equations.flatMap((sides) => sides.flatMap((side) => [...expand(side).keys()])).flatMap((key) => key.split(',').map((n, i) => (n === '0' ? null : 'xy'[i])).filter(Boolean)));
      const problem = equations.map((sides) => [...write(sides[0], w), ' = ', ...write(sides[1], w)]);
      if (equations.length === 2) {
        const got = pair(equations, w, how, method);
        return { ok: true, kind: 'pair', title: 'Two equations, two unknowns', problem: joinedLines(problem), ...got };
      }
      if (names.has('y')) fail('One equation with y needs a second one: put it on the next line.');
      const sides = equations[0];
      const steps = [];
      const full = add(expand(sides[0]), expand(sides[1]), ONE.neg());
      if ([...full.keys()].some((key) => !['2,0', '1,0', '0,0'].includes(key))) fail(BEYOND);
      const square = full.has('2,0');
      const [l, r] = tidy(sides, w, steps);
      const got = square ? quadratic(sides, l, r, w, steps, how, method) : linear(sides, l, r, w, steps);
      return { ok: true, kind: square ? 'quadratic' : 'linear', title: square ? 'A quadratic equation' : 'A linear equation', problem: problem[0], steps, ...got };
    } catch (err) {
      if (err instanceof Calc.SumError) return { ok: false, error: err.message };
      if (/DecimalError|RangeError/.test(err.name + err.message)) return { ok: false, error: 'Those numbers are too large to show the working for.' };
      throw err;
    }
  }
  const joinedLines = (list) => list.flatMap((line, i) => (i ? ['   and   ', ...line] : line));

  /** Everything, as plain text for the clipboard. */
  function asText(got) {
    const out = [got.title, toText(got.problem), ''];
    for (const [i, step] of got.steps.entries()) {
      out.push(`${i + 1}. ${step.title}. ${step.why}`);
      for (const line of step.detail) out.push(`   ${toText(line)}`);
      for (const row of step.rows || []) out.push(`   ${row}`);
      if (step.result) out.push(`   ${step.result}`);
      if (step.line) out.push(`   ${toText(step.line)}`);
    }
    out.push('', `Answer: ${got.answer.map(toText).join(',  ')}`);
    if (got.note) out.push(got.note);
    if (got.check) out.push(`Check: ${got.check}`);
    for (const line of got.checkLines || []) out.push(`   ${toText(line)}`);
    return out.join('\n');
  }

  const api = { solve, toText, asText };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Steps = api;
}(this));
