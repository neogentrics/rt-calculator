'use strict';
// Show the work, part two: simplify, expand and factor; derivatives, integrals and limits, all in x. The rules are the
// app's own and each step names the one used; there is no algebra library. Every answer is checked a second way before
// it is shown (an integral by taking the slope of the answer, a factoring by multiplying it back), and when there is no
// rule for something, or the check does not agree, no answer is given. Angles here are in radians.
//
// An expression is a tree: { t: 'n', v } a number, { t: 'x' }, { t: 'c', name } for e and π, { t: '+', a: [] },
// { t: '*', a: [] }, { t: '^', b, e } and { t: 'f', name, a }. Lines of maths come out as the pieces steps.js writes.
(function (root) {
  const Calc = typeof require === 'function' ? require('./engine.js') : root.Calc;
  const Fraction = typeof require === 'function' ? require('fraction.js') : root.Fraction;
  const Steps = typeof require === 'function' ? require('./steps.js') : root.Steps;

  const MINUS = '−';
  const fail = (message) => { throw new Calc.SumError('steps', message); };
  const TOO_BIG = 'That is too large to work through step by step.';

  // ---- Numbers

  const F = (n, d = 1n) => new Fraction(n, d);
  const ZERO = F(0n);
  const ONE = F(1n);
  const sign = (f) => (f.n === 0n ? 0 : f.s < 0n ? -1 : 1);
  const top = (f) => (f.s < 0n ? -f.n : f.n);
  const isInt = (f) => f.d === 1n;
  const same = (a, b) => top(a) === top(b) && a.d === b.d;
  const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
  const lcm = (a, b) => (a / gcd(a, b)) * b;
  const small = (f) => { if (f.n.toString().length > 40 || f.d.toString().length > 40) fail(TOO_BIG); return f; };
  const toNumber = (f) => Number(top(f)) / Number(f.d);
  function isqrt(n) {
    if (n < 0n) return null;
    if (n < 2n) return n;
    let x = BigInt(Math.floor(Math.sqrt(Number(n))));
    while (x * x > n) x -= 1n;
    while ((x + 1n) * (x + 1n) <= n) x += 1n;
    return x * x === n ? x : null;
  }

  // ---- Building, and keeping in one shape

  const num = (v) => ({ t: 'n', v: typeof v === 'number' ? F(BigInt(v)) : v });
  const X = { t: 'x' };
  const E = { t: 'c', name: 'e' };
  const isNum = (u) => u.t === 'n';
  const isZero = (u) => isNum(u) && sign(u.v) === 0;
  const isOne = (u) => isNum(u) && same(u.v, ONE);
  const hasX = (u) => u.t === 'x' || (u.a ? (Array.isArray(u.a) ? u.a.some(hasX) : hasX(u.a)) : false) || (u.t === '^' && (hasX(u.b) || hasX(u.e)));

  function key(u) {
    switch (u.t) {
      case 'n': return `${top(u.v)}/${u.v.d}`;
      case 'x': return 'x';
      case 'c': return u.name;
      case '+': return `+(${u.a.map(key).join(',')})`;
      case '*': return `*(${u.a.map(key).join(',')})`;
      case '^': return `^(${key(u.b)},${key(u.e)})`;
      default: return `${u.name}(${key(u.a)})`;
    }
  }

  /** How high a power of x a term carries, for writing the highest first. */
  function degree(u) {
    if (u.t === 'x') return 1;
    if (u.t === '^' && isNum(u.e)) return degree(u.b) * toNumber(u.e.v);
    if (u.t === '*') return u.a.reduce((s, k) => s + degree(k), 0);
    if (u.t === '+') return Math.max(...u.a.map(degree));
    return 0;
  }

  const split = (term) => {
    if (isNum(term)) return [term.v, null];
    if (term.t === '*' && isNum(term.a[0])) return [term.a[0].v, term.a.length === 2 ? term.a[1] : { t: '*', a: term.a.slice(1) }];
    return [ONE, term];
  };

  let work = 0;
  const spend = () => { if (++work > 40000) fail(TOO_BIG); };

  function add(list) {
    spend();
    const found = new Map();
    let plain = ZERO;
    const take = (term) => {
      if (term.t === '+') { term.a.forEach(take); return; }
      const [c, rest] = split(term);
      if (!rest) { plain = small(plain.add(c)); return; }
      const k = key(rest);
      const had = found.get(k);
      found.set(k, { c: had ? small(had.c.add(c)) : c, rest });
    };
    list.forEach(take);
    const out = [];
    for (const { c, rest } of found.values()) if (sign(c) !== 0) out.push(same(c, ONE) ? rest : mul([num(c), rest]));
    out.sort((a, b) => degree(b) - degree(a) || (key(a) < key(b) ? -1 : 1));
    if (sign(plain) !== 0) out.push(num(plain));
    return out.length === 0 ? num(0) : out.length === 1 ? out[0] : { t: '+', a: out };
  }

  const rank = (u) => (u.t === 'c' || (u.t === '^' && u.b.t === 'c' && !hasX(u.e)) ? 0 : u.t === 'x' || (u.t === '^' && u.b.t === 'x') ? 1 : u.t === '+' || (u.t === '^' && u.b.t === '+') ? 2 : 3);

  function mul(list) {
    spend();
    let c = ONE;
    const found = new Map();
    const take = (u) => {
      if (u.t === '*') { u.a.forEach(take); return; }
      if (isNum(u)) { c = small(c.mul(u.v)); return; }
      const [b, e] = u.t === '^' ? [u.b, u.e] : [u, num(1)];
      const k = key(b);
      const had = found.get(k);
      found.set(k, { b, e: had ? add([had.e, e]) : e });
    };
    list.forEach(take);
    if (sign(c) === 0) return num(0);
    const out = [];
    for (const { b, e } of found.values()) {
      const u = pow(b, e);
      if (isNum(u)) c = small(c.mul(u.v));
      else if (u.t === '*') for (const k of u.a) { if (isNum(k)) c = small(c.mul(k.v)); else out.push(k); } else out.push(u);
    }
    out.sort((a, b) => rank(a) - rank(b) || (key(a) < key(b) ? -1 : 1));
    if (!out.length) return num(c);
    // A number times one bracket is multiplied in: −(x + 1) is −x − 1.
    if (out.length === 1 && out[0].t === '+' && !same(c, ONE)) return add(out[0].a.map((k) => mul([num(c), k])));
    if (same(c, ONE)) return out.length === 1 ? out[0] : { t: '*', a: out };
    return { t: '*', a: [num(c), ...out] };
  }

  function pow(b, e) {
    spend();
    if (isNum(e)) {
      if (sign(e.v) === 0) return num(1);
      if (same(e.v, ONE)) return b;
      if (isNum(b)) {
        if (sign(b.v) === 0) { if (sign(e.v) < 0) fail('You can’t divide by zero.'); return b; }
        if (isInt(e.v) && e.v.n <= 64n) {
          const v = F(top(b.v) ** e.v.n, b.v.d ** e.v.n);
          return num(small(sign(e.v) < 0 ? ONE.div(v) : v));
        }
        if (e.v.d === 2n && sign(b.v) > 0) {
          const n = isqrt(top(b.v));
          const d = isqrt(b.v.d);
          if (n !== null && d !== null) return pow(num(F(n, d)), num(F(top(e.v))));
        }
      }
      if (b.t === '^' && isInt(e.v)) return pow(b.b, mul([b.e, e]));
      if (b.t === '*' && isInt(e.v)) return mul(b.a.map((k) => pow(k, e)));
    }
    if (isOne(b)) return b;
    if (b.t === 'c' && b.name === 'e' && e.t === 'f' && e.name === 'ln') return e.a;
    return { t: '^', b, e };
  }

  function fn(name, a) {
    spend();
    if (name === 'sqrt') return pow(a, num(F(1n, 2n)));
    if (name === 'cbrt') return pow(a, num(F(1n, 3n)));
    if ((name === 'ln' || name === 'log') && isNum(a) && sign(a.v) <= 0) fail(`There is no ${name} of zero or of a number below zero.`);
    if ((name === 'ln' || name === 'log') && isOne(a)) return num(0);
    if (name === 'ln' && a.t === 'c' && a.name === 'e') return num(1);
    if (name === 'ln' && a.t === '^' && a.b.t === 'c' && a.b.name === 'e') return a.e;
    if (isZero(a) && ['sin', 'tan', 'sinh', 'tanh', 'asin', 'atan'].includes(name)) return num(0);
    if (isZero(a) && (name === 'cos' || name === 'cosh')) return num(1);
    if (name === 'abs' && isNum(a)) return num(sign(a.v) < 0 ? a.v.neg() : a.v);
    return { t: 'f', name, a };
  }

  const sub = (a, b) => add([a, mul([num(-1), b])]);
  const div = (a, b) => { if (isZero(b)) fail('You can’t divide by zero.'); return mul([a, pow(b, num(-1))]); };

  // ---- Reading what was typed

  function parse(text, how, constants) {
    const list = Calc.tokens(String(text).replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=/i, ''), how, constants, true);
    if (list.length > 200) fail(TOO_BIG);
    let at = 0;
    let depth = 0;
    const peek = () => list[at]?.type;
    const take = () => list[at++];
    const deeper = (f) => { if (++depth > 40) fail('That has too many brackets inside each other.'); const out = f(); depth -= 1; return out; };
    const starts = () => ['(', 'function', 'constant', 'var'].includes(peek());
    function sum() {
      const terms = [product()];
      while (peek() === '+' || peek() === '-') { const op = take().type; const t = product(); terms.push(op === '+' ? t : mul([num(-1), t])); }
      return add(terms);
    }
    function product() {
      let a = signed();
      for (;;) {
        if (peek() === '*') { take(); a = mul([a, signed()]); } else if (peek() === '/') {
          take();
          const b = signed();
          if (starts()) fail(`That can be read two ways. Put a × or more brackets before the “${list[at].text}”.`);
          a = div(a, b);
        } else if (starts()) a = mul([a, powered()]);
        else return a;
      }
    }
    function signed() {
      if (peek() === '-') { take(); return mul([num(-1), deeper(signed)]); }
      if (peek() === '+') { take(); return deeper(signed); }
      return powered();
    }
    function powered() {
      const a = primary();
      if (peek() === '!' || peek() === '%') fail('There are no steps for % or ! here.');
      if (peek() !== '^') return a;
      take();
      return pow(a, deeper(signed));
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
      if (token.type === 'var') return X;
      if (token.type === 'number') return num(token.value);
      if (token.type === 'constant') {
        if (token.name) return { t: 'c', name: token.name };
        if (token.approx || token.percent || !token.value) fail('Your named number there is not exact, so there are no exact steps with it.');
        return num(token.value);
      }
      if (token.type === '(') return bracketed();
      if (token.type === 'function') {
        if (token.root && peek() !== '(') return fn(token.name, deeper(powered));
        if (take()?.type !== '(') fail(`Put “(” after ${token.name}.`);
        return fn(token.name, bracketed());
      }
      if (token.type === ')') fail('There is a “)” with nothing before it to close.');
      return fail(`A number or x is missing before “${token.text}”.`);
    }
    if (!list.length) fail('Type something with x in it, such as x² − 4.');
    const got = sum();
    if (at < list.length) fail(list[at].type === ')' ? 'There is a “)” too many.' : `A sign such as + or × is missing before “${list[at].text}”.`);
    return got;
  }

  // ---- Writing

  function writer(how) {
    const mark = (text) => (how.decimal === ',' ? text.replace('.', ',') : text);
    const value = (v) => (v.d === 1n ? [String(top(v) < 0n ? -top(v) : top(v))] : [{ frac: [[String(top(v) < 0n ? -top(v) : top(v))], [String(v.d)]] }]);
    function negative(term) {
      const [c, rest] = split(term);
      if (sign(c) >= 0) return null;
      const size = c.neg();
      if (!rest) return num(size);
      return same(size, ONE) ? rest : { t: '*', a: [num(size), ...(rest.t === '*' ? rest.a : [rest])] };
    }
    const bracket = (u) => ['(', ...print(u), ')'];
    function print(u) {
      switch (u.t) {
        case 'n': return sign(u.v) < 0 ? [MINUS, ...value(u.v)] : value(u.v);
        case 'x': return ['x'];
        case 'c': return [mark(u.name)];
        case '+': return u.a.flatMap((term, i) => {
          const flipped = negative(term);
          if (flipped) return [i ? ` ${MINUS} ` : MINUS, ...print(flipped)];
          return [...(i ? [' + '] : []), ...print(term)];
        });
        case '*': return product(u);
        case '^': {
          if (isNum(u.e) && sign(u.e.v) < 0) return product({ t: '*', a: [u] });
          if (isNum(u.e) && u.e.v.d === 2n && top(u.e.v) === 1n) return [{ root: print(u.b) }];
          const wrap = u.b.t === '+' || u.b.t === '*' || u.b.t === '^' || (isNum(u.b) && (sign(u.b.v) < 0 || u.b.v.d !== 1n));
          return [...(wrap ? bracket(u.b) : print(u.b)), { sup: print(u.e) }];
        }
        default: {
          if (u.name === 'abs') return ['|', ...print(u.a), '|'];
          if (u.a.t === 'f' && u.a.name === 'abs') return [u.name, ...print(u.a)];
          return [u.name, '(', ...print(u.a), ')'];
        }
      }
    }
    function product(u) {
      let c = ONE;
      const over = [];
      const under = [];
      for (const k of u.a) {
        if (isNum(k)) c = c.mul(k.v);
        else if (k.t === '^' && isNum(k.e) && sign(k.e.v) < 0) under.push(pow(k.b, num(k.e.v.neg())));
        else over.push(k);
      }
      const minus = sign(c) < 0;
      if (minus) c = c.neg();
      const line = (n, list) => {
        const out = [];
        if (n !== 1n || !list.length) out.push(String(n));
        for (const [i, k] of list.entries()) {
          const piece = k.t === '+' && (list.length > 1 || out.length) ? bracket(k) : print(k);
          const before = list[i - 1];
          if (i && (before.t === 'f' || (before.t === '^' && before.b.t === 'f') || k.t === 'f' || (k.t === '^' && k.b.t === 'f'))) out.push(' ');
          else if (!i && out.length && /^[\d]/.test(Steps.toText(piece))) out.push(' × ');
          out.push(...piece);
        }
        return out;
      };
      const down = c.d !== 1n || under.length;
      const body = down ? [{ frac: [line(top(c), over), line(c.d, under)] }] : line(top(c), over);
      return minus ? [MINUS, ...body] : body;
    }
    return { print };
  }

  // ---- Working out a tree with numbers, for the checks

  function valueAt(u, x) {
    switch (u.t) {
      case 'n': return toNumber(u.v);
      case 'x': return x;
      case 'c': return u.name === 'e' ? Math.E : Math.PI;
      case '+': return u.a.reduce((s, k) => s + valueAt(k, x), 0);
      case '*': return u.a.reduce((s, k) => s * valueAt(k, x), 1);
      case '^': {
        const b = valueAt(u.b, x);
        if (b < 0 && isNum(u.e) && !isInt(u.e.v) && u.e.v.d % 2n === 1n) return (top(u.e.v) % 2n === 0n ? 1 : -1) * (-b) ** toNumber(u.e.v);
        return b ** valueAt(u.e, x);
      }
      default: {
        const a = valueAt(u.a, x);
        if (u.name === 'ln') return a > 0 ? Math.log(a) : NaN;
        if (u.name === 'log') return a > 0 ? Math.log10(a) : NaN;
        return Math[u.name](a);
      }
    }
  }

  const POINTS = [-7.3, -3.7, -2.3, -1.1, -0.73, -0.41, -0.12, 0.17, 0.33, 0.57, 0.83, 1.31, 1.9, 2.6, 3.9, 6.1];

  /** Whether g is the slope of f wherever both can be worked out. */
  function slopeAgrees(f, g) {
    let used = 0;
    const slope = (x, h) => {
      const [a, b, c, d] = [-2, -1, 1, 2].map((k) => valueAt(f, x + k * h));
      return (a - 8 * b + 8 * c - d) / (12 * h);
    };
    for (const x of POINTS) {
      const h = 1e-5 * Math.max(1, Math.abs(x));
      const want = valueAt(g, x);
      const got = slope(x, h);
      if (![got, want, valueAt(f, x)].every(Number.isFinite) || Math.abs(want) > 1e60) continue;
      const room = 1e-5 * Math.max(1, Math.abs(want), Math.abs(valueAt(f, x)));
      // A point where the numbers themselves don't settle (a curve that wiggles too fast) says nothing either way.
      if (!(Math.abs(got - slope(x, h / 2)) <= 3e-6 * Math.max(1, Math.abs(got), Math.abs(valueAt(f, x))))) continue;
      if (Math.abs(got - want) > room) return false;
      used += 1;
    }
    return used >= 2 ? true : null;
  }
  function equalValues(f, g) {
    let used = 0;
    for (const x of POINTS) {
      const [a, b] = [valueAt(f, x), valueAt(g, x)];
      if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) > 1e9) continue;
      if (Math.abs(a - b) > 1e-7 * Math.max(1, Math.abs(a))) return false;
      used += 1;
    }
    return used >= 2 ? true : null;
  }

  const NO_ANSWER = 'The answer did not pass the check, so it is not given. Please report this.';
  /** `agreed` is true, false, or null where there were no points to try it at. */
  function checked(agreed) {
    if (agreed === null) fail('There is nowhere to check an answer for this, so none is given. It may have no value for most x.');
    if (!agreed) fail(NO_ANSWER);
  }

  // ---- Derivatives

  /** The derivative; each rule used is put in `steps` once the parts it needs have been found. */
  function diff(u, steps, w, inner = false) {
    spend();
    const p = w.print;
    const line = (f, d) => ['d/dx (', ...p(f), ') = ', ...p(d)];
    const say = (title, why, d, detail = []) => { steps?.push({ title, why, detail, line: line(u, d) }); return d; };
    if (!hasX(u)) return inner ? num(0) : say('A number does not change', 'The derivative of a constant is 0.', num(0));
    if (u.t === 'x') return inner ? num(1) : say('The derivative of x', 'x goes up by 1 for every 1 along.', num(1));
    if (u.t === '+') {
      const parts = u.a.map((k) => diff(k, steps, w, true));
      return say('Differentiate term by term', 'The derivative of a sum is the sum of the derivatives.', add(parts), u.a.map((k, i) => line(k, parts[i])));
    }
    if (u.t === '*') {
      const fixed = u.a.filter((k) => !hasX(k));
      const moving = u.a.filter(hasX);
      if (fixed.length) {
        const c = mul(fixed);
        const rest = mul(moving);
        const d = diff(rest, steps, w, true);
        return say('Keep the constant in front', 'A number multiplying a function multiplies its derivative.', mul([c, d]), [[...p(c), ' × d/dx (', ...p(rest), ') = ', ...p(c), ' × (', ...p(d), ')']]);
      }
      const under = moving.filter((k) => k.t === '^' && isNum(k.e) && sign(k.e.v) < 0);
      const over = moving.filter((k) => !under.includes(k));
      if (under.length && over.length) {
        const top_ = mul(over);
        const bottom = mul(under.map((k) => pow(k.b, num(k.e.v.neg()))));
        const dt = diff(top_, steps, w, true);
        const db = diff(bottom, steps, w, true);
        const d = div(sub(mul([dt, bottom]), mul([top_, db])), pow(bottom, num(2)));
        return say('Quotient rule', '(u ÷ v)′ = (u′v − uv′) ÷ v².', d, [['u = ', ...p(top_), ',  u′ = ', ...p(dt)], ['v = ', ...p(bottom), ',  v′ = ', ...p(db)]]);
      }
      const first = moving[0];
      const rest = mul(moving.slice(1));
      const df = diff(first, steps, w, true);
      const dr = diff(rest, steps, w, true);
      return say('Product rule', '(uv)′ = u′v + uv′.', add([mul([df, rest]), mul([first, dr])]), [['u = ', ...p(first), ',  u′ = ', ...p(df)], ['v = ', ...p(rest), ',  v′ = ', ...p(dr)]]);
    }
    const chain = (title, why, outer, g) => {
      if (g.t === 'x') return say(title, why, outer);
      const dg = diff(g, steps, w, true);
      return say('Chain rule', `${why} Then multiply by the derivative of what is inside.`, mul([outer, dg]), [['inside: u = ', ...p(g), ',  u′ = ', ...p(dg)]]);
    };
    if (u.t === '^') {
      if (!hasX(u.e)) {
        const d = mul([u.e, pow(u.b, sub(u.e, num(1)))]);
        return chain('Power rule', 'The derivative of uⁿ is n uⁿ⁻¹: bring the power down and take one from it.', d, u.b);
      }
      if (!hasX(u.b)) {
        const natural = u.b.t === 'c' && u.b.name === 'e';
        return chain(natural ? 'The derivative of eˣ' : 'An exponential', natural ? 'eᵘ is its own derivative.' : 'The derivative of aᵘ is aᵘ ln(a).', natural ? u : mul([u, fn('ln', u.b)]), u.e);
      }
      const db = diff(u.b, steps, w, true);
      const de = diff(u.e, steps, w, true);
      return say('Logarithmic differentiation', 'With x in both places: (uᵛ)′ = uᵛ (v′ ln u + v u′ ÷ u).', mul([u, add([mul([de, fn('ln', u.b)]), mul([u.e, db, pow(u.b, num(-1))])])]));
    }
    const g = u.a;
    const one_minus = () => pow(sub(num(1), pow(g, num(2))), num(F(-1n, 2n)));
    const table = {
      sin: [() => fn('cos', g), 'The derivative of sin(u) is cos(u).'],
      cos: [() => mul([num(-1), fn('sin', g)]), 'The derivative of cos(u) is −sin(u).'],
      tan: [() => pow(fn('cos', g), num(-2)), 'The derivative of tan(u) is 1 ÷ cos²(u).'],
      asin: [one_minus, 'The derivative of asin(u) is 1 ÷ √(1 − u²).'],
      acos: [() => mul([num(-1), one_minus()]), 'The derivative of acos(u) is −1 ÷ √(1 − u²).'],
      atan: [() => pow(add([num(1), pow(g, num(2))]), num(-1)), 'The derivative of atan(u) is 1 ÷ (1 + u²).'],
      sinh: [() => fn('cosh', g), 'The derivative of sinh(u) is cosh(u).'],
      cosh: [() => fn('sinh', g), 'The derivative of cosh(u) is sinh(u).'],
      tanh: [() => pow(fn('cosh', g), num(-2)), 'The derivative of tanh(u) is 1 ÷ cosh²(u).'],
      ln: [() => pow(g, num(-1)), 'The derivative of ln(u) is 1 ÷ u.'],
      log: [() => pow(mul([g, fn('ln', num(10))]), num(-1)), 'The derivative of log(u) is 1 ÷ (u ln 10).'],
      abs: [() => div(g, fn('abs', g)), 'The derivative of |u| is u ÷ |u|, everywhere but where u is 0.'],
    }[u.name];
    if (!table) fail(`There is no rule here for ${u.name}.`);
    return chain('A standard derivative', table[1], table[0](), g);
  }

  // ---- Polynomials in x: a list of fractions, the constant first

  function poly(u, limit = 12) {
    spend();
    const trim = (p) => { while (p.length && sign(p[p.length - 1]) === 0) p.pop(); return p; };
    switch (u.t) {
      case 'n': return trim([u.v]);
      case 'x': return [ZERO, ONE];
      case '+': {
        let out = [];
        for (const k of u.a) { const p = poly(k, limit); if (!p) return null; out = padd(out, p); }
        return out;
      }
      case '*': {
        let out = [ONE];
        for (const k of u.a) { const p = poly(k, limit); if (!p || out.length + p.length - 2 > limit) return null; out = pmul(out, p); }
        return out;
      }
      case '^': {
        if (!isNum(u.e) || !isInt(u.e.v) || sign(u.e.v) < 0 || u.e.v.n > BigInt(limit)) return null;
        const b = poly(u.b, limit);
        if (!b || (b.length - 1) * Number(u.e.v.n) > limit) return null;
        let out = [ONE];
        for (let i = 0n; i < u.e.v.n; i++) out = pmul(out, b);
        return out;
      }
      default: return null;
    }
  }
  function padd(p, q, factor = ONE) {
    const out = [];
    for (let i = 0; i < Math.max(p.length, q.length); i++) out.push(small((p[i] || ZERO).add((q[i] || ZERO).mul(factor))));
    while (out.length && sign(out[out.length - 1]) === 0) out.pop();
    return out;
  }
  function pmul(p, q) {
    if (!p.length || !q.length) return [];
    const out = Array.from({ length: p.length + q.length - 1 }, () => ZERO);
    p.forEach((a, i) => q.forEach((b, j) => { out[i + j] = small(out[i + j].add(a.mul(b))); }));
    return out;
  }
  function pdivide(p, q) {
    const quotient = Array.from({ length: Math.max(0, p.length - q.length + 1) }, () => ZERO);
    let rest = p.slice();
    while (rest.length >= q.length && rest.length) {
      const at = rest.length - q.length;
      const c = rest[rest.length - 1].div(q[q.length - 1]);
      quotient[at] = c;
      rest = padd(rest, [...Array(at).fill(ZERO), ...q], c.neg());
    }
    return [quotient, rest];
  }
  const pgcd = (p, q) => { let [a, b] = [p, q]; while (b.length) [a, b] = [b, pdivide(a, b)[1]]; return a.length ? a.map((c) => c.div(a[a.length - 1])) : a; };
  const tree = (p) => add(p.map((c, i) => mul([num(c), pow(X, num(i))])));
  const peval = (p, x) => p.reduceRight((s, c) => small(s.mul(x).add(c)), ZERO);

  // ---- Integrals

  /** For u = a·x + b: a, when it is not zero; otherwise null. */
  function linear(u) {
    const p = poly(u, 2);
    return p && p.length === 2 ? p[1] : null;
  }

  /** ∫ f(u) du for one outer function of u: the answer in terms of u, and its rule. */
  function outer(k) {
    const inside = k.t === 'f' ? k.a : k.t === '^' ? (!hasX(k.e) ? k.b : !hasX(k.b) ? k.e : null) : k.t === 'x' ? X : null;
    if (!inside) return null;
    const u = inside;
    const rule = (F_, why) => ({ inside: u, result: F_, why });
    if (k.t === 'x') return rule(mul([num(F(1n, 2n)), pow(u, num(2))]), 'Power rule: ∫ xⁿ dx = xⁿ⁺¹ ÷ (n + 1).');
    if (k.t === '^' && !hasX(k.e)) {
      if (isNum(k.e)) {
        const n = k.e.v;
        if (u.t === 'f' && same(n, F(-2n)) && u.name === 'cos') return { inside: u.a, result: fn('tan', u.a), why: '∫ 1 ÷ cos²(u) du = tan(u).' };
        if (u.t === 'f' && same(n, F(-2n)) && u.name === 'sin') return { inside: u.a, result: mul([num(-1), fn('cos', u.a), pow(fn('sin', u.a), num(-1))]), why: '∫ 1 ÷ sin²(u) du = −cos(u) ÷ sin(u).' };
        if (u.t === 'f' && same(n, F(2n)) && (u.name === 'sin' || u.name === 'cos')) {
          const half = mul([num(F(1n, 2n)), u.a]);
          const wave = mul([num(F(u.name === 'sin' ? -1n : 1n, 4n)), fn('sin', mul([num(2), u.a]))]);
          return { inside: u.a, result: add([half, wave]), why: `Use ${u.name}²(u) = (1 ${u.name === 'sin' ? MINUS : '+'} cos(2u)) ÷ 2, then integrate each part.` };
        }
        if (same(n, F(-1n))) {
          if (key(u) === key(add([num(1), pow(X, num(2))]))) return { inside: X, result: fn('atan', X), why: '∫ 1 ÷ (1 + x²) dx = atan(x).' };
          return rule(fn('ln', fn('abs', u)), '∫ 1 ÷ u du = ln|u|.');
        }
        if (same(n, F(-1n, 2n)) && key(u) === key(add([num(1), mul([num(-1), pow(X, num(2))])]))) return { inside: X, result: fn('asin', X), why: '∫ 1 ÷ √(1 − x²) dx = asin(x).' };
      }
      return powerRule(u, k.e);
    }
    if (k.t === '^') {
      const natural = k.b.t === 'c' && k.b.name === 'e';
      return rule(natural ? k : div(k, fn('ln', k.b)), natural ? '∫ eᵘ du = eᵘ.' : '∫ aᵘ du = aᵘ ÷ ln(a).');
    }
    const table = {
      sin: () => rule(mul([num(-1), fn('cos', u)]), '∫ sin(u) du = −cos(u).'),
      cos: () => rule(fn('sin', u), '∫ cos(u) du = sin(u).'),
      tan: () => rule(mul([num(-1), fn('ln', fn('abs', fn('cos', u)))]), '∫ tan(u) du = −ln|cos(u)|.'),
      sinh: () => rule(fn('cosh', u), '∫ sinh(u) du = cosh(u).'),
      cosh: () => rule(fn('sinh', u), '∫ cosh(u) du = sinh(u).'),
      ln: () => rule(sub(mul([u, fn('ln', u)]), u), 'By parts, ∫ ln(u) du = u ln(u) − u.'),
    }[k.name];
    return table ? table() : null;
  }

  function powerRule(u, n) {
    const up = add([n, num(1)]);
    if (isZero(up)) return { inside: u, result: fn('ln', fn('abs', u)), why: '∫ 1 ÷ u du = ln|u|.' };
    return { inside: u, result: div(pow(u, up), up), why: 'Power rule: ∫ uⁿ du = uⁿ⁺¹ ÷ (n + 1).' };
  }

  /** The ways one factor can be read as a function of some u: its own rule, a power of its base, and itself as u. */
  function readings(k) {
    const list = [];
    const own = outer(k);
    if (own) list.push(own);
    if (k.t === '^' && !hasX(k.e) && k.b.t !== 'x') list.push(powerRule(k.b, k.e));
    if (k.t === 'f') list.push(powerRule(k, num(1)));
    return list;
  }

  const trial = (f) => { try { return f(); } catch (err) { if (err instanceof Calc.SumError) return null; throw err; } };

  /** An antiderivative, or null when there is no rule here for it. */
  function integrate(u, steps, w, depth = 0) {
    spend();
    if (depth > 8) return null;
    const p = w.print;
    const line = (f, got) => ['∫ ', ...(f.t === '+' ? ['(', ...p(f), ')'] : p(f)), ' dx = ', ...p(got)];
    const say = (title, why, got, detail = []) => { steps.push({ title, why, detail, line: line(u, got) }); return got; };
    if (!hasX(u)) return say('A constant', 'A number c integrates to c x.', mul([u, X]));
    if (u.t === '+') {
      const parts = [];
      for (const k of u.a) { const got = integrate(k, steps, w, depth + 1); if (!got) return null; parts.push(got); }
      return say('Integrate term by term', 'The integral of a sum is the sum of the integrals.', add(parts), u.a.map((k, i) => line(k, parts[i])));
    }
    if (u.t === '*') {
      const fixed = u.a.filter((k) => !hasX(k));
      const moving = u.a.filter(hasX);
      if (fixed.length) {
        const c = mul(fixed);
        const got = integrate(mul(moving), steps, w, depth + 1);
        return got && say('Keep the constant in front', 'A number multiplying a function multiplies its integral.', mul([c, got]));
      }
      // One factor is a function of something whose derivative is the rest, up to a number.
      for (const [i, rule] of moving.flatMap((k, i) => readings(k).map((r) => [i, r]))) {
        if (rule.inside.t === 'x') continue;
        const rest = mul(moving.filter((_, j) => j !== i));
        const slope = trial(() => diff(rule.inside, null, w));
        const ratio = slope && !isZero(slope) ? trial(() => div(rest, slope)) : null;
        if (!ratio || hasX(ratio)) continue;
        return say('Substitution', `Let u = the inside; its derivative is there as well. ${rule.why}`, mul([ratio, rule.result]), [['u = ', ...p(rule.inside), ',  du = ', ...p(slope), ' dx'], ...(isOne(ratio) ? [] : [['so ', ...p(rest), ' dx = ', ...p(ratio), ' du']])]);
      }
      const parts = byParts(moving, steps, w, depth, say);
      if (parts !== undefined) return parts;
      return multiplied(u, steps, w, depth, say);
    }
    const rule = outer(u);
    if (rule) {
      if (rule.inside.t === 'x') return say('A standard integral', rule.why, rule.result);
      const a = linear(rule.inside);
      if (a) return say('Substitution', `${rule.why} Here u = the inside, and du = ${Steps.toText(p(num(a)))} dx.`, mul([num(ONE.div(a)), rule.result]), [['u = ', ...p(rule.inside)]]);
    }
    return multiplied(u, steps, w, depth, say);
  }

  /** Brackets multiplied out, when that turns it into something with a rule. */
  function multiplied(u, steps, w, depth, say) {
    const p = poly(u, 8);
    if (!p) return null;
    const open = tree(p);
    if (key(open) === key(u)) return null;
    steps.push({ title: 'Multiply out first', why: 'Written as separate powers of x, each term has a rule.', detail: [], line: w.print(open) });
    const got = integrate(open, steps, w, depth + 1);
    return got && say('So', 'The same integral, in the form it was asked.', got);
  }

  /** x^n times sin, cos or e to a straight line, or times ln x. undefined when it is not of that kind. */
  function byParts(moving, steps, w, depth, say) {
    if (moving.length !== 2) return undefined;
    const power = moving.find((k) => k.t === 'x' || (k.t === '^' && k.b.t === 'x' && isNum(k.e) && isInt(k.e.v) && sign(k.e.v) > 0 && k.e.v.n <= 6n));
    const other = moving.find((k) => k !== power);
    if (!power) return undefined;
    const p = w.print;
    const n = power.t === 'x' ? 1n : power.e.v.n;
    if (other.t === 'f' && other.name === 'ln' && other.a.t === 'x') {
      const raised = div(pow(X, num(F(n + 1n))), num(F(n + 1n)));
      const got = sub(mul([raised, other]), div(pow(X, num(F(n + 1n))), num(F((n + 1n) * (n + 1n)))));
      return say('Integration by parts', '∫ u dv = uv − ∫ v du, with u = ln(x), which is easier once differentiated.', got, [['u = ln(x),  du = ', ...p(pow(X, num(-1))), ' dx'], ['dv = ', ...p(power), ' dx,  v = ', ...p(raised)]]);
    }
    const wave = (other.t === 'f' && ['sin', 'cos', 'sinh', 'cosh'].includes(other.name) && linear(other.a)) || (other.t === '^' && !hasX(other.b) && linear(other.e));
    if (!wave) return undefined;
    const rule = outer(other);
    const v = mul([num(ONE.div(wave)), rule.result]);
    const du = mul([num(F(n)), pow(X, num(F(n - 1n)))]);
    const left = integrate(mul([du, v]), steps, w, depth + 1);
    if (!left) return null;
    return say('Integration by parts', '∫ u dv = uv − ∫ v du, with u the power of x, which gets simpler once differentiated.', sub(mul([power, v]), left), [['u = ', ...p(power), ',  du = ', ...p(du), ' dx'], ['dv = ', ...p(other), ' dx,  v = ', ...p(v)]]);
  }

  // ---- Limits

  const fraction = (u) => {
    const list = u.t === '*' ? u.a : [u];
    const under = list.filter((k) => k.t === '^' && isNum(k.e) && sign(k.e.v) < 0);
    return [mul(list.filter((k) => !under.includes(k))), mul(under.map((k) => pow(k.b, num(k.e.v.neg()))))];
  };

  /** u with x = a put in. */
  function at(u, a) {
    switch (u.t) {
      case 'x': return num(a);
      case '+': return add(u.a.map((k) => at(k, a)));
      case '*': return mul(u.a.map((k) => at(k, a)));
      case '^': return pow(at(u.b, a), at(u.e, a));
      case 'f': return fn(u.name, at(u.a, a));
      default: return u;
    }
  }

  const nothing = (v) => Math.abs(v) < 1e-12;

  /** f at a few distances from a, from each side. */
  const closing = (f, a) => [-1, 1].map((dir) => [1e-3, 1e-4, 1e-5, 1e-6].map((h) => valueAt(f, a + dir * h)).filter((v) => !Number.isNaN(v)));
  /** Which way a side runs off: Infinity or -Infinity, or null when it doesn't. */
  const runsOff = (got) => {
    const [a, b] = got.slice(-2);
    if (b === Infinity || b === -Infinity) return b;
    return Math.abs(b) > 1e3 && Math.abs(b) > Math.abs(a) * 5 ? Math.sign(b) * Infinity : null;
  };
  /** Whether a side comes to `want`. Very small distances lose figures to rounding, so any one near enough will do. */
  const near = (got, want) => (Number.isFinite(want) ? got.some((v) => Math.abs(v - want) <= 2e-3 * Math.max(1, Math.abs(want))) : runsOff(got) === want);

  function limit(f, to, steps, w) {
    const p = w.print;
    const ask = (g, a) => ['lim (x → ', ...a, ') ', ...p(g)];
    const where = to === Infinity ? ['∞'] : to === -Infinity ? [`${MINUS}∞`] : p(num(to));
    const say = (title, why, lineOut, detail = []) => steps.push({ title, why, detail, line: lineOut });
    const [n, d] = fraction(f);

    if (to === Infinity || to === -Infinity) {
      const pn = poly(n);
      const pd = poly(d);
      if (!pn || !pd) fail('At infinity there are steps for one polynomial over another, not for this.');
      if (!pn.length) return { value: num(0) };
      const dn = pn.length - 1;
      const dd = pd.length - 1;
      const lead = pn[dn].div(pd[dd]);
      say('Compare the highest powers', 'For large x, only the highest power on the top and on the bottom matters.', ['top: ', ...p(tree([...Array(dn).fill(ZERO), pn[dn]])), ',  bottom: ', ...p(tree([...Array(dd).fill(ZERO), pd[dd]]))]);
      if (dn < dd) return { value: num(0), why: 'The bottom grows faster than the top.' };
      if (dn === dd) return { value: num(lead), why: 'The powers are equal, so what is left is the ratio of their numbers.' };
      const up = sign(lead) * (to === -Infinity && (dn - dd) % 2 ? -1 : 1) > 0;
      return { value: up ? Infinity : -Infinity, why: 'The top grows faster than the bottom, without end.' };
    }

    const a = toNumber(to);
    const bottom = valueAt(d, a);
    const value = valueAt(f, a);
    if (Number.isFinite(value) && !nothing(bottom)) {
      const got = at(f, to);
      say('Put the number in', 'The function has no break there, so the limit is its value.', [...ask(f, where), ' = ', ...p(got)]);
      return { value: got };
    }
    const upper = valueAt(n, a);
    if (nothing(upper) && nothing(bottom)) {
      say('Putting the number in gives 0 ÷ 0', 'That says nothing yet: the fraction has to be rewritten.', ask(f, where));
      let pn = poly(n);
      let pd = poly(d);
      if (pn && pd && pd.length) {
        const factor = [to.neg(), ONE];
        let cancelled = 0;
        while (pn.length && sign(peval(pn, to)) === 0 && sign(peval(pd, to)) === 0) {
          pn = pdivide(pn, factor)[0];
          pd = pdivide(pd, factor)[0];
          cancelled += 1;
        }
        if (cancelled) {
          const rest = div(tree(pn), tree(pd));
          say('Factor and cancel', `Top and bottom are both zero at ${Steps.toText(where)}, so both have the factor (${Steps.toText(p(tree(factor)))}). Away from that point it cancels.`, ask(rest, where));
          return limit(rest, to, steps, w);
        }
      }
      const standard = known(n, d, to);
      if (standard) { say('A standard limit', standard.why, [...ask(f, where), ' = ', ...p(num(standard.value))]); return { value: num(standard.value) }; }
      const dn = diff(n, null, w);
      const dd = diff(d, null, w);
      if (isZero(dd) || steps.length > 8) fail('I can’t show steps for this limit.');
      const next = div(dn, dd);
      say('L’Hôpital’s rule', 'When top and bottom both go to 0, the limit of the fraction is the limit of their derivatives’ fraction.', ask(next, where), [['top′ = ', ...p(dn)], ['bottom′ = ', ...p(dd)]]);
      return limit(next, to, steps, w);
    }
    if (nothing(bottom) && Number.isFinite(upper)) {
      const [left, right] = closing(f, a).map(runsOff);
      say('The bottom goes to 0 and the top does not', 'The fraction grows without end; the sign on each side says which way.', ask(f, where), [[`from below: ${left > 0 ? '+∞' : `${MINUS}∞`},  from above: ${right > 0 ? '+∞' : `${MINUS}∞`}`]]);
      if (left === Infinity && right === Infinity) return { value: Infinity };
      if (left === -Infinity && right === -Infinity) return { value: -Infinity };
      if (Math.abs(left) === Infinity && Math.abs(right) === Infinity) return { value: null, why: 'The two sides go opposite ways, so there is no limit.' };
    }
    return fail('I can’t show steps for this limit.');
  }

  /** The limits learnt by heart: each is 0 over 0 at x = 0. */
  function known(n, d, to) {
    if (sign(to) !== 0) return null;
    const pd = poly(d, 3);
    if (!pd || pd.slice(0, -1).some((c) => sign(c) !== 0) || pd.length < 2) return null;
    const m = pd[pd.length - 1];
    const power = pd.length - 1;
    const times = (u) => { const q = u && poly(u, 2); return q && q.length === 2 && sign(q[0]) === 0 ? q[1] : null; };
    const [c, rest] = split(n);
    if (power === 1 && rest?.t === 'f' && times(rest.a)) {
      if (rest.name === 'sin' || rest.name === 'tan') return { value: c.mul(times(rest.a)).div(m), why: `${rest.name}(u) ÷ u goes to 1 as u goes to 0.` };
    }
    if (power === 1 && rest?.t === 'f' && rest.name === 'ln') {
      const q = poly(rest.a, 2);
      if (q && q.length === 2 && same(q[0], ONE)) return { value: c.mul(q[1]).div(m), why: 'ln(1 + u) ÷ u goes to 1 as u goes to 0.' };
    }
    if (n.t === '+' && n.a.length === 2) {
      const e = n.a.find((k) => k.t === '^' && k.b.t === 'c' && k.b.name === 'e' && times(k.e));
      if (power === 1 && e && n.a.some((k) => isNum(k) && same(k.v, F(-1n)))) return { value: times(e.e).div(m), why: '(eᵘ − 1) ÷ u goes to 1 as u goes to 0.' };
      const one = n.a.find((k) => isNum(k) && same(k.v, ONE));
      const cos = n.a.find((k) => { const [s, r] = split(k); return same(s, F(-1n)) && r?.t === 'f' && r.name === 'cos' && times(r.a); });
      if (power === 2 && one && cos) { const k = times(split(cos)[1].a); return { value: k.mul(k).div(F(2n).mul(m)), why: '(1 − cos(u)) ÷ u² goes to 1/2 as u goes to 0.' }; }
    }
    return null;
  }

  // ---- Simplify, expand, factor

  /** Every bracket multiplied out. */
  function expanded(u) {
    spend();
    const times = (a, b) => add((a.t === '+' ? a.a : [a]).flatMap((x) => (b.t === '+' ? b.a : [b]).map((y) => mul([x, y]))));
    if (u.t === '+') return add(u.a.map(expanded));
    if (u.t === '*') {
      const [over, under] = fraction(u);
      if (!isOne(under)) return div(expanded(over), expanded(under));
      return u.a.map(expanded).reduce((a, b) => times(a, b), num(1));
    }
    if (u.t === '^') {
      const b = expanded(u.b);
      if (b.t === '+' && isNum(u.e) && isInt(u.e.v) && u.e.v.n <= 10n) {
        let out = num(1);
        for (let i = 0n; i < u.e.v.n; i++) out = times(out, b);
        return sign(u.e.v) < 0 ? pow(out, num(-1)) : out;
      }
      return pow(b, expanded(u.e));
    }
    if (u.t === 'f') return fn(u.name, expanded(u.a));
    return u;
  }

  /** A fraction of two polynomials with their common factor taken out. */
  function cancelled(u, steps, w) {
    const [n, d] = fraction(u);
    if (isOne(d)) return u;
    const pn = poly(n);
    const pd = poly(d);
    if (!pn || !pd || !pn.length || !pd.length) return u;
    const g = pgcd(pn, pd);
    if (g.length < 2) return u;
    let top_ = pdivide(pn, g)[0];
    let bottom = pdivide(pd, g)[0];
    const out = bottom.length === 1 ? tree(top_.map((c) => c.div(bottom[0]))) : div(tree(top_), tree(bottom));
    steps.push({ title: 'Cancel the common factor', why: `Top and bottom both have the factor (${Steps.toText(w.print(tree(g)))}). This holds wherever that is not zero.`, detail: [['= (', ...w.print(tree(g)), ')(', ...w.print(tree(top_)), ') / ((', ...w.print(tree(g)), ')(', ...w.print(tree(bottom)), '))']], line: w.print(out) });
    return out;
  }

  const divisors = (n) => {
    n = n < 0n ? -n : n;
    if (n > 1000000n) fail('Those numbers are too large to factor step by step.');
    const out = [];
    for (let i = 1n; i * i <= n; i++) if (n % i === 0n) { out.push(i); if (i * i !== n) out.push(n / i); }
    return out.sort((a, b) => (a < b ? -1 : 1));
  };

  function factor(u, steps, w) {
    let p = poly(u, 8);
    if (!p) fail('Factoring works on a polynomial in x, such as x³ − 6x² + 11x − 6.');
    if (p.length < 2) fail('There is no x in it to factor.');
    const p0 = p;
    const show = (list) => w.print(tree(list));
    const factors = [];               // { p, count }
    const put = (list) => { const k = key(tree(list)); const had = factors.find((f) => key(tree(f.p)) === k); if (had) had.count += 1; else factors.push({ p: list, count: 1 }); };
    // Whole numbers with no common factor; what was taken out is kept in front.
    const bottom = p.reduce((m, c) => lcm(m, c.d), 1n);
    const common = p.reduce((m, c) => gcd(m, top(c) * (bottom / c.d)), 0n);
    let front = F(common, bottom);
    if (sign(p[p.length - 1]) < 0) front = front.neg();
    p = p.map((c) => c.div(front));
    let zeros = 0;
    while (p.length > 1 && sign(p[0]) === 0) { p = p.slice(1); zeros += 1; }
    const lead = () => {
      const out = [];
      if (!same(front, ONE)) out.push(...(same(front, ONE.neg()) ? [MINUS] : w.print(num(front))));
      if (zeros) out.push('x', ...(zeros > 1 ? [{ sup: [String(zeros)] }] : []));
      return out;
    };
    const product = (rest) => {
      const out = lead();
      for (const f of factors) out.push('(', ...show(f.p), ')', ...(f.count > 1 ? [{ sup: [String(f.count)] }] : []));
      if (rest && rest.length > 1) {
        if (out.length && !(out.length === 1 && out[0] === MINUS)) out.push('(', ...show(rest), ')');
        else out.push(...(out.length ? ['(', ...show(rest), ')'] : show(rest)));
      }
      return out;
    };
    if (!same(front, ONE) || zeros) steps.push({ title: 'Take out what every term shares', why: 'The largest number, and the lowest power of x, that divide every term.', detail: [], line: product(p) });

    while (p.length > 2) {
      let found = null;
      if (p.length === 3) {
        const [c, b, a] = p.map(top);
        const D = b * b - 4n * a * c;
        const r = D >= 0n ? isqrt(D) : null;
        if (r === null) break;
        const roots = [F(-b - r, 2n * a), F(-b + r, 2n * a)];
        const parts = roots.map((x) => [F(-top(x)), F(x.d)]);
        const times_ = F(a, roots[0].d * roots[1].d);
        parts[0] = parts[0].map((v) => v.mul(times_));
        const squares = b === 0n;
        parts.forEach(put);
        p = [ONE];
        steps.push(squares
          ? { title: 'Difference of two squares', why: 'u² − v² = (u − v)(u + v).', detail: [], line: product(p) }
          : { title: r === 0n ? 'A perfect square' : 'Factor the quadratic', why: a === 1n ? `Two numbers that multiply to ${c} and add to ${b}.` : `Two numbers that multiply to a × c = ${a * c} and add to b = ${b}, then group.`, detail: [], line: product(p) });
        break;
      }
      search: for (const q of divisors(top(p[p.length - 1]))) {
        for (const n of divisors(top(p[0]))) {
          for (const x of [F(n, q), F(-n, q)]) {
            if (sign(peval(p, x)) === 0) { found = x; break search; }
          }
        }
      }
      if (!found) break;
      const part = [F(-top(found)), F(found.d)];
      p = pdivide(p, part)[0];
      put(part);
      steps.push({ title: 'Find a root and divide', why: `x = ${Steps.toText(w.print(num(found)))} makes it zero, so (${Steps.toText(show(part))}) is a factor (the factor theorem).`, detail: [], line: product(p) });
    }
    if (p.length === 2) put(p);
    const rest = p.length > 2 ? p : null;
    const left = p.length === 1 && !same(p[0], ONE) ? p[0] : null;
    if (left) front = front.mul(left);
    // Multiply it all back: it has to be what was typed.
    let back = [front];
    back = pmul(back, [...Array(zeros).fill(ZERO), ONE]);
    for (const f of factors) for (let i = 0; i < f.count; i++) back = pmul(back, f.p);
    if (rest) back = pmul(back, rest);
    if (padd(back, p0, ONE.neg()).length) fail('Multiplying the factors back does not give what was typed, so no answer is given. Please report this.');
    const answer = product(rest);
    const changed = factors.reduce((s, f) => s + f.count, 0) + (rest ? 1 : 0) > 1 || zeros > 0 || !same(front, ONE);
    let note = '';
    if (!changed) note = p0.length <= 4 ? 'It does not factor with whole numbers or fractions.' : 'No factor was found this way.';
    else if (rest) note = rest.length <= 4 ? `(${Steps.toText(show(rest))}) does not factor any further with whole numbers or fractions.` : `No further factor of (${Steps.toText(show(rest))}) was found this way.`;
    return { answer: changed ? answer : show(p0), note, check: 'Multiplied back out, it gives exactly what was typed.' };
  }

  // ---- The way in

  const TASKS = ['simplify', 'expand', 'factor', 'derivative', 'integral', 'limit'];

  /**
   * One task done on an expression in x. `to` is where x goes for a limit. Returns what steps.js returns:
   * { ok: true, kind, title, problem, steps, answer, note, check } or { ok: false, error }.
   */
  function solve(task, text, how, { constants = null, to = '' } = {}) {
    try {
      work = 0;
      const typed = String(text).trim();
      if (!typed) fail('Type something with x in it, such as x² − 4.');
      if (typed.length > 500) fail('That is too long to show step by step.');
      if (/[=;\n]/.test(typed.replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=/i, ''))) fail('This works on one expression, without “=”.');
      const w = writer(how);
      const p = w.print;
      const f = parse(typed, how, constants);
      const steps = [];
      const done = (title, problem, more) => ({ ok: true, kind: task, title, problem, steps, note: '', check: '', ...more });
      if (task === 'derivative') {
        const d = diff(f, steps, w);
        checked(slopeAgrees(f, d));
        return done('A derivative', ['d/dx (', ...p(f), ')'], { answer: [p(d)], check: 'At a spread of points, this matches the slope of what was typed.' });
      }
      if (task === 'integral') {
        const got = integrate(f, steps, w);
        if (!got) fail('I can’t show steps for this integral: it needs a method that isn’t here.');
        checked(slopeAgrees(got, f));
        return done('An integral', ['∫ ', ...(f.t === '+' ? ['(', ...p(f), ')'] : p(f)), ' dx'], { answer: [[...p(got), ' + C']], note: 'C is any constant.', check: 'The slope of this, at a spread of points, matches what was typed.' });
      }
      if (task === 'limit') {
        const target = String(to).trim();
        if (!target) fail('Say what x goes to: a number, or “infinity”.');
        let goes;
        if (/^[+]?\s*(∞|inf|infinity)$/i.test(target)) goes = Infinity;
        else if (/^[-−]\s*(∞|inf|infinity)$/i.test(target)) goes = -Infinity;
        else {
          const t = parse(target, how, constants);
          if (!isNum(t)) fail('x can go to a number or to infinity.');
          goes = t.v;
        }
        const got = limit(f, goes, steps, w);
        const where = goes === Infinity ? ['∞'] : goes === -Infinity ? [`${MINUS}∞`] : p(num(goes));
        const want = got.value === null ? null : typeof got.value === 'number' ? got.value : valueAt(got.value, 0);
        const far = goes === Infinity || goes === -Infinity;
        const sides = far
          ? [[1e3, 1e4, 1e5, 1e7].map((v) => valueAt(f, goes === Infinity ? v : -v))]
          : closing(f, toNumber(goes)).filter((side) => side.length);
        if (want !== null && !sides.every((side) => near(side, want))) fail(NO_ANSWER);
        const answer = got.value === null ? ['No limit'] : got.value === Infinity ? ['∞'] : got.value === -Infinity ? [`${MINUS}∞`] : p(got.value);
        return done('A limit', ['lim (x → ', ...where, ') ', ...p(f)], { answer: [answer], note: got.why || '', check: got.value === null ? '' : 'Numbers ever closer to that point come ever closer to this.' });
      }
      if (task === 'factor') {
        const got = factor(f, steps, w);
        return done('Factoring', p(f), { ...got, answer: [got.answer] });
      }
      if (task === 'expand') {
        const open = expanded(f);
        checked(equalValues(f, open));
        const squared = /\^|²|³/.test(typed) && /\(/.test(typed);
        steps.push({ title: 'Multiply out', why: squared ? 'Each term in one bracket multiplies each term in the others; a power is the bracket that many times.' : 'Each term in one bracket multiplies each term in the others, and like terms are collected.', detail: [], line: p(open) });
        return done('Expanding', p(f), { answer: [p(open)], check: 'At a spread of points it has the same value as what was typed.' });
      }
      // Simplify: like terms are collected as it is read; then a common factor is cancelled.
      steps.push({ title: 'Collect like terms and powers', why: 'Terms of the same kind are added, and powers of the same thing are combined.', detail: [], line: p(f) });
      const out = cancelled(f, steps, w);
      checked(equalValues(f, out));
      return done('Simplifying', p(f), { answer: [p(out)], check: 'At a spread of points it has the same value as what was typed.' });
    } catch (err) {
      if (err instanceof Calc.SumError) return { ok: false, error: err.message };
      if (/DecimalError|RangeError/.test(err.name + err.message)) return { ok: false, error: TOO_BIG };
      throw err;
    }
  }

  const api = { solve, TASKS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Calculus = api;
}(this));
