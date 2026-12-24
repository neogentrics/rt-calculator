'use strict';
// Graphs: a formula in x, and what can be read off its curve. A picture needs thousands of points, so this is the one
// place that works with floats; nothing here feeds the calculator's exact answers, and every figure read off a curve
// is called "about". The words of a formula are engine.js's own (the same numbers, names and functions), read by the
// same rules, with x as the variable. The page loads this as a script; the tests load it with require.
(function (root) {
  const Calc = typeof require === 'function' ? require('./engine.js') : root.Calc;

  const MAX_CURVES = 6;
  const MAX_DEPTH = 100;
  const MAX_TOKENS = 500;
  const fail = (code, message) => { throw new Calc.SumError(code, message); };
  const toNumber = (f) => Number(f.s < 0n ? -f.n : f.n) / Number(f.d);

  /** x^y, with the real root of a negative number where there is one (x^(1÷3) at −8 is −2). */
  function power(x, y) {
    if (x >= 0 || Number.isInteger(y)) return x ** y;
    for (let q = 3; q <= 99; q += 2) {
      const p = Math.round(y * q);
      if (Math.abs(y * q - p) < 1e-9) return (p % 2 ? -1 : 1) * (-x) ** y;
    }
    return NaN;
  }

  function factorial(n) {
    if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
    let out = 1;
    for (let i = 2; i <= n; i++) out *= i;
    return out;
  }

  /** A function of x from the tokens: each step returns { f, x: uses x, percent }. */
  function compile(list, angle) {
    let at = 0;
    let depth = 0;
    const peek = () => list[at]?.type;
    const take = () => list[at++];
    const deeper = (fn) => {
      if (++depth > MAX_DEPTH) fail('too-deep', 'That formula has too many brackets or signs inside each other.');
      const out = fn();
      depth -= 1;
      return out;
    };
    const starts = () => ['(', 'function', 'constant', 'var'].includes(peek());
    const node = (f, ...from) => {
      if (from.some((n) => n.x)) return { f, x: true };
      const value = f(0);                       // a part without x is worked out once
      return { f: () => value, x: false };
    };
    const times = (a, b) => node((x) => a.f(x) * b.f(x), a, b);
    const toRadians = angle === 'deg' ? Math.PI / 180 : 1;

    function sum() {
      let left = product();
      while (peek() === '+' || peek() === '-') {
        const sign = take().type === '+' ? 1 : -1;
        const a = left;
        const b = product();
        // 200 + 10% adds a tenth of 200, as in the calculator.
        const added = b.percent && !a.percent ? node((x) => a.f(x) * (1 + sign * b.f(x)), a, b) : node((x) => a.f(x) + sign * b.f(x), a, b);
        left = { ...added, percent: a.percent && b.percent };
      }
      return left;
    }

    function product() {
      let left = signed();
      for (;;) {
        const next = peek();
        if (next === '*') {
          take();
          left = times(left, signed());
        } else if (next === '/') {
          take();
          const a = left;
          const b = signed();
          if (starts()) fail('two-ways', `That can be read two ways. Put a × or more brackets before the “${list[at].text}”.`);
          left = node((x) => a.f(x) / b.f(x), a, b);
        } else if (starts() && !left.percent) {
          left = times(left, value());          // 2x, x(x + 1), 2π
        } else {
          return left;
        }
      }
    }

    function signed() {
      if (peek() === '-' || peek() === '+' || peek() === '≈') {
        const op = take().type;
        const inner = deeper(signed);
        return op === '-' ? { ...node((x) => -inner.f(x), inner), percent: inner.percent } : inner;
      }
      return value();
    }

    function value() {
      const base = powered();
      if (peek() !== '%') return base;
      take();
      if (peek() === '%') fail('percent', 'Only one % can follow a number.');
      const tenth = node((x) => base.f(x) / 100, base);
      if (peek() !== 'of') return { ...tenth, percent: true };
      take();
      return times(tenth, deeper(signed));
    }

    function powered() {
      let base = primary();
      while (peek() === '!') {
        take();
        if (base.x) fail('factorial', 'Factorial (!) works on whole numbers only, so it can’t be drawn for x.');
        const from = base;
        base = node((x) => factorial(from.f(x)), from);
      }
      if (peek() !== '^') return base;
      take();
      const exponent = deeper(signed);
      const from = base;
      return node((x) => power(from.f(x), exponent.f(x)), from, exponent);
    }

    function call(name, a) {
      if (name === 'sin' || name === 'cos' || name === 'tan') return node((x) => {
        const got = Math[name](a.f(x) * toRadians);
        return Math.abs(got) < 1e-15 ? 0 : got;
      }, a);
      if (name === 'asin' || name === 'acos' || name === 'atan') return node((x) => Math[name](a.f(x)) / toRadians, a);
      const known = { sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, log: Math.log10, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh }[name];
      return node((x) => known(a.f(x)), a);
    }

    function bracketed(mayStayOpen) {
      const inner = deeper(sum);
      if (peek() === ')') take();
      else if (!(mayStayOpen && peek() === undefined)) fail('bracket', 'A closing bracket “)” is missing.');
      return { f: inner.f, x: inner.x };
    }

    function primary() {
      const token = take();
      if (!token) fail('unfinished', 'The formula isn’t finished.');
      if (token.type === 'var') return { f: (x) => x, x: true };
      if (token.type === 'number' || token.type === 'constant') {
        const value = token.value ? toNumber(token.value) : token.name === 'π' ? Math.PI : Math.E;
        return { f: () => value, x: false };
      }
      if (token.type === '(') return bracketed(false);
      if (token.type === 'function') {
        if (token.root && peek() !== '(') return call(token.name, deeper(powered));
        if (peek() !== '(') fail('bracket', `Put “(” after ${token.name}, as in ${token.name}(x).`);
        take();
        return call(token.name, bracketed(true));
      }
      if (token.type === ')') fail('bracket', 'There is a “)” with nothing before it to close.');
      return fail('unfinished', `A number or x is missing before “${token.text}”.`);
    }

    const got = sum();
    if (at < list.length) {
      const extra = list[at];
      if (extra.type === ')') fail('bracket', 'There is a “)” too many.');
      if (extra.type === 'of') fail('of', '“of” follows a percent, as in 10% of x.');
      fail('missing-sign', `A sign such as + or × is missing before “${extra.text}”.`);
    }
    return got.f;
  }

  /**
   * A typed formula, “y = 2x + 1” or just “2x + 1”: { ok: true, f } or { ok: false, error } in words. `how`, `angle`
   * and `constants` are as the calculator's evaluate takes them.
   */
  function formula(text, how, { angle = 'rad', constants = null } = {}) {
    try {
      const body = String(text).replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=/i, '');
      if (!body.trim()) fail('empty', 'Type a formula with x, such as x² − 4.');
      if (body.includes('=')) fail('equals', 'Write it as y = …, with x on the right. To cross two curves, add the second one.');
      if (/(?:^|[^\p{L}])y(?![\p{L}])/iu.test(body) && !constants?.has('y')) fail('y', 'Only x can be used on the right of y =.');
      if (body.length > 1000) fail('too-long', 'That formula is too long.');
      const list = Calc.tokens(body, how, constants, true);
      if (list.length > MAX_TOKENS) fail('too-long', 'That formula is too long.');
      return { ok: true, f: compile(list, angle) };
    } catch (err) {
      if (err instanceof Calc.SumError) return { ok: false, error: err.message };
      throw err;
    }
  }

  // ---- Reading a curve. Everything is within the part of the x axis that is on screen.

  const STEPS = 1600;

  function samples(f, from, to, steps = STEPS) {
    const xs = new Array(steps + 1);
    const ys = new Array(steps + 1);
    for (let i = 0; i <= steps; i++) {
      xs[i] = from + ((to - from) * i) / steps;
      ys[i] = f(xs[i]);
    }
    return { xs, ys };
  }

  /** Halve the step between a and b until it holds where f changes sign. */
  function bisect(f, a, b) {
    let fa = f(a);
    for (let i = 0; i < 80; i++) {
      const m = (a + b) / 2;
      const fm = f(m);
      if (fm === 0) return m;
      if (fa * fm < 0) b = m;
      else { a = m; fa = fm; }
    }
    return (a + b) / 2;
  }

  /** The lowest point of g between a and b (golden section). */
  function lowest(g, a, b) {
    const k = (Math.sqrt(5) - 1) / 2;
    let c = b - k * (b - a);
    let d = a + k * (b - a);
    let gc = g(c);
    let gd = g(d);
    for (let i = 0; i < 90; i++) {
      if (gc < gd) { b = d; d = c; gd = gc; c = b - k * (b - a); gc = g(c); }
      else { a = c; c = d; gc = gd; d = a + k * (b - a); gd = g(d); }
    }
    return (a + b) / 2;
  }

  /** A figure that is nothing but rounding is nothing; one very near a short decimal is that decimal. */
  function tidy(value, scale = 1) {
    if (Math.abs(value) < scale * 1e-7) return 0;
    const short = Number(value.toPrecision(6));      // no coarser than it is shown, so it is rounded once
    return Math.abs(short - value) <= Math.abs(value) * 1e-7 ? short : value;
  }

  /** Where the curve crosses or touches y = 0, left to right. Returns null for a curve that is 0 along a stretch. */
  function zeros(f, from, to) {
    const { xs, ys } = samples(f, from, to);
    const found = [];
    const span = to - from;
    let flat = 0;
    const add = (x) => { if (!found.some((other) => Math.abs(other - x) < span * 1e-6)) found.push(x); };
    for (let i = 0; i <= STEPS; i++) {
      if (ys[i] === 0) {
        if (++flat > 3) return null;
        add(xs[i]);
        continue;
      }
      flat = 0;
      if (i === 0 || !Number.isFinite(ys[i])) continue;
      const a = ys[i - 1];
      if (Number.isFinite(a) && a * ys[i] < 0) {
        const x = bisect(f, xs[i - 1], xs[i]);
        const at = Math.abs(f(x));
        // A jump from one side to the other (as 1÷x makes) is not a crossing: the curve there is not near 0.
        if (at <= Math.min(Math.abs(a), Math.abs(ys[i]))) add(x);
      } else if (i < STEPS && Number.isFinite(a) && Number.isFinite(ys[i + 1]) && a * ys[i + 1] > 0 && Math.abs(ys[i]) <= Math.abs(a) && Math.abs(ys[i]) <= Math.abs(ys[i + 1])) {
        const x = lowest((v) => Math.abs(f(v)), xs[i - 1], xs[i + 1]);       // touching, as x² does
        if (Math.abs(f(x)) < 1e-9) add(x);
      }
    }
    return found.sort((p, q) => p - q).map((x) => tidy(x, span));
  }

  /** The high and low points: where the curve turns round. */
  function turns(f, from, to) {
    const { xs, ys } = samples(f, from, to);
    const found = [];
    const span = to - from;
    for (let i = 1; i < STEPS; i++) {
      const [a, b, c] = [ys[i - 1], ys[i], ys[i + 1]];
      if (![a, b, c].every(Number.isFinite)) continue;
      const high = b > a && b >= c;
      if (!high && !(b < a && b <= c)) continue;
      const x = lowest((v) => (high ? -f(v) : f(v)), xs[i - 1], xs[i + 1]);
      const y = f(x);
      // Where the curve runs off without end (as at a break), the "turn" is far outside its neighbours: not one.
      if (!Number.isFinite(y) || Math.abs(y - b) > Math.abs(b - a) + Math.abs(b - c) + 1e-12) continue;
      if (found.some((p) => Math.abs(p.x - x) < span * 1e-5)) continue;
      const kx = tidy(x, span);
      found.push({ x: kx, y: tidy(Number.isFinite(f(kx)) ? f(kx) : y, Math.max(1, Math.abs(y))), high });
    }
    return found;
  }

  /** Where two curves meet, left to right. null when they run along each other. */
  function crossings(f, g, from, to) {
    const xs = zeros((x) => f(x) - g(x), from, to);
    return xs && xs.map((x) => ({ x, y: tidy(f(x), Math.max(1, Math.abs(f(x)))) })).filter((p) => Number.isFinite(p.y));
  }

  /**
   * The curve as runs of points to be joined: a new run wherever it has no value or jumps. `height` is how much of the
   * y axis is on screen, which is what makes a step large.
   */
  function runs(f, from, to, height, steps = 800) {
    const { xs, ys } = samples(f, from, to, steps);
    const out = [];
    let run = [];
    const end = () => { if (run.length) out.push(run); run = []; };
    /** Between a point with a value and one without: the last place that has one. */
    const edge = (a, b) => {
      for (let i = 0; i < 40; i++) {
        const m = (a + b) / 2;
        if (Number.isFinite(f(m))) a = m;
        else b = m;
      }
      return [a, f(a)];
    };
    /** Is there a break between two neighbouring points? Halving the step shrinks a steep rise, never a jump. */
    const jumps = (a, fa, b, fb) => {
      for (let i = 0; i < 24; i++) {
        const m = (a + b) / 2;
        const fm = f(m);
        if (!Number.isFinite(fm)) return true;
        if (Math.abs(fm - fa) > Math.abs(fb - fm)) { b = m; fb = fm; }
        else { a = m; fa = fm; }
        if (Math.abs(fb - fa) < height / 50) return false;
      }
      return true;
    };
    for (let i = 0; i <= steps; i++) {
      const x = xs[i];
      const y = ys[i];
      if (!Number.isFinite(y)) {
        if (run.length && i) run.push(edge(xs[i - 1], x));
        end();
        continue;
      }
      if (i && !Number.isFinite(ys[i - 1])) run.push(edge(x, xs[i - 1]));
      else if (i && Math.abs(y - ys[i - 1]) > height / 4 && jumps(xs[i - 1], ys[i - 1], x, y)) end();
      run.push([x, y]);
    }
    end();
    return out;
  }

  /**
   * The shape of the curve from left to right: { parts: ['rises' | 'falls' | 'level'], breaks, none: [stretches with no
   * value], low, high }.
   */
  function shape(f, from, to) {
    const { xs, ys } = samples(f, from, to, 800);
    const height = (() => {
      const got = ys.filter(Number.isFinite).sort((a, b) => a - b);
      return got.length ? Math.max(got[Math.floor(got.length * 0.95)] - got[Math.floor(got.length * 0.05)], 1e-9) : 1;
    })();
    const drawn = runs(f, from, to, height);
    const parts = [];
    for (const run of drawn) {
      for (let i = 1; i < run.length; i++) {
        if (run[i][0] - run[i - 1][0] < (to - from) * 1e-9) continue;      // the edge point, on top of a sample
        const step = run[i][1] - run[i - 1][1];
        const way = Math.abs(step) <= height * 1e-10 ? 'level' : step > 0 ? 'rises' : 'falls';
        if (parts[parts.length - 1] !== way) parts.push(way);
      }
    }
    const none = [];
    let since = null;
    for (let i = 0; i < xs.length; i++) {
      if (!Number.isFinite(ys[i])) since ??= i;
      else if (since !== null) { none.push([xs[since], xs[i - 1]]); since = null; }
    }
    if (since !== null) none.push([xs[since], xs[xs.length - 1]]);
    return { parts, runs: drawn.length, none };
  }

  /** A step for grid lines, 1, 2 or 5 times a power of ten, so that about `wanted` of them fit in `span`. */
  function gridStep(span, wanted) {
    const rough = span / Math.max(wanted, 1);
    const ten = 10 ** Math.floor(Math.log10(rough));
    return ten * (rough / ten >= 5 ? 5 : rough / ten >= 2 ? 2 : 1);
  }

  const api = { formula, zeros, turns, crossings, runs, shape, gridStep, tidy, MAX_CURVES };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Graph = api;
}(this));
