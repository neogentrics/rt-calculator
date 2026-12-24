// The graph screen: up to six formulas, their curves, and what can be read off them (in a list and in words). The maths
// is graph-math.js; this draws it. The formulas and the view are kept with the sum and the memory, so closing loses
// nothing. Curves differ by their line as well as their colour.
const $ = (id) => document.getElementById(id);
const make = (tag, text, attrs = {}) => Object.assign(document.createElement(tag), text === undefined ? {} : { textContent: text }, attrs);

const DASHES = [[], [10, 6], [2, 5], [14, 5, 2, 5], [20, 8], [6, 3, 2, 3, 2, 3]];
const STYLES = ['solid line', 'dashed line', 'dotted line', 'dash-dot line', 'long-dashed line', 'dash-dot-dot line'];
const HUES = [[37, 99, 235], [217, 100, 0], [22, 140, 62], [190, 40, 170], [0, 140, 150], [150, 100, 0]];
const HOME = { cx: 0, cy: 0, w: 20, h: null };       // h null: one unit is as long up as across
const LIMIT = { min: 1e-6, max: 1e7 };
const MAX_POINTS = 60;

// ---- Colours: the theme's own for the paper, and curve colours made to stand out from it

let probe;
/** Any CSS colour as [r, g, b]. */
function rgb(css) {
  probe ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}
const luminance = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((p, q) => p - q);
  return (high + 0.05) / (low + 0.05);
};
/** The colour, moved toward white or black until it is at least `ratio` against the paper. */
function readable(colour, paper, ratio = 4.5) {
  const toward = luminance(paper) < 0.18 ? 255 : 0;
  let out = colour;
  for (let part = 0.1; part <= 1 && contrast(out, paper) < ratio; part += 0.1) out = colour.map((v) => Math.round(v + (toward - v) * part));
  return out;
}
const css = (c, alpha = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;

/**
 * `how` and `constants` give the number style and the named numbers as they are now; `angle` is radians or degrees for
 * the graphs and `onAngle` a new choice; `onChange` says what is kept has changed; `say` shows a short message.
 */
export function createGraphView({ how, constants, angle, onAngle, onChange, say }) {
  let curves = [{ text: '', hidden: false }];
  let view = { ...HOME };
  let compiled = [];            // for each curve, its function, or null
  let points = [];              // what was read off the curves, in the order listed
  let marked = null;            // the listed point that is ringed
  let trace = null;             // { curve, x } while tracing
  let size = { w: 0, h: 0 };
  let later;
  let speaking;

  const canvas = $('graph-plot');

  // ---- Numbers as written

  function number(value, digits = 6) {
    const v = Math.abs(value) < 1e-12 ? 0 : value;
    let text = Math.abs(v) >= 1e7 || (v !== 0 && Math.abs(v) < 1e-5) ? v.toExponential(3).replace(/\.?0+e/, 'e') : String(Number(v.toPrecision(digits)));
    if (how().decimal === ',') text = text.replace('.', ',');
    return text.replace(/^-/, '−').replace('e-', 'e−').replace('e+', 'e');
  }
  const pair = (x, y) => `(${number(x)}${how().decimal === ',' ? '; ' : ', '}${number(y)})`;

  // ---- The view

  const spanY = () => view.h ?? (view.w * size.h) / Math.max(size.w, 1);
  const box = () => ({ x0: view.cx - view.w / 2, x1: view.cx + view.w / 2, y0: view.cy - spanY() / 2, y1: view.cy + spanY() / 2 });
  const toPx = (x, y, b, w, h) => [((x - b.x0) / (b.x1 - b.x0)) * w, h - ((y - b.y0) / (b.y1 - b.y0)) * h];
  const fromPx = (px, py) => {
    const b = box();
    return [b.x0 + (px / size.w) * (b.x1 - b.x0), b.y1 - (py / size.h) * (b.y1 - b.y0)];
  };
  const held = (v) => Math.min(Math.max(v, -LIMIT.max), LIMIT.max);

  function move(cx, cy) {
    view.cx = held(cx);
    view.cy = held(cy);
    moved();
  }
  /** Zoom by `factor` (under 1 is in), keeping the point at (x, y) where it is. */
  function zoom(factor, x = view.cx, y = view.cy) {
    const w = Math.min(Math.max(view.w * factor, LIMIT.min), LIMIT.max);
    const by = w / view.w;
    view.cx = held(x + (view.cx - x) * by);
    view.cy = held(y + (view.cy - y) * by);
    view.w = w;
    if (view.h !== null) view.h *= by;
    moved();
  }
  function reset() {
    view = { ...HOME };
    marked = null;
    moved();
  }
  /** The same stretch of x, with the height that shows the curves on it. */
  function fit() {
    const b = box();
    const ys = [];
    for (const [i, f] of compiled.entries()) {
      if (!f || curves[i].hidden) continue;
      for (let k = 0; k <= 400; k++) {
        const y = f(b.x0 + ((b.x1 - b.x0) * k) / 400);
        if (Number.isFinite(y)) ys.push(y);
      }
    }
    if (!ys.length) { say('There is no curve to fit yet.'); return; }
    ys.sort((p, q) => p - q);
    // A curve that runs off without end would leave everything else flat: the far ends are left out then.
    const at = (part) => ys[Math.floor(part * (ys.length - 1))];
    let [low, high] = [ys[0], ys[ys.length - 1]];
    const core = at(0.95) - at(0.05);
    if (core > 0 && high - low > core * 4) [low, high] = [at(0.05) - core / 2, at(0.95) + core / 2];
    const span = Math.max(high - low, 1e-6);
    view.cy = held((low + high) / 2);
    view.h = Math.min(span * 1.15, LIMIT.max);
    moved();
  }
  /** Back to equal units, keeping the middle. */
  function square() { view.h = null; moved(); }

  /** The picture follows at once; what is read off it follows when the moving pauses. */
  function moved() {
    paint();
    clearTimeout(later);
    later = setTimeout(() => { read(); onChange(); }, 200);
  }

  // ---- Drawing

  function palette() {
    const style = getComputedStyle($('graph-main'));
    const paper = rgb(style.getPropertyValue('background-color'));
    const ink = rgb(style.color);
    return { paper, ink, curves: HUES.map((hue) => readable(hue, paper)) };
  }

  /** The graph on a canvas of `w` by `h`, the lines `scale` times as thick. */
  function draw(ctx, w, h, b, scale, colours) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = css(colours.paper);
    ctx.fillRect(0, 0, w, h);
    const font = `${Math.round(12 * scale)}px ${getComputedStyle(document.body).fontFamily}`;
    ctx.font = font;
    const stepX = Graph.gridStep(b.x1 - b.x0, w / (80 * scale));
    const stepY = Graph.gridStep(b.y1 - b.y0, h / (60 * scale));
    const [ox, oy] = toPx(0, 0, b, w, h);
    const line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
    const each = (from, to, step, run) => { for (let i = Math.ceil(from / step); i * step <= to; i++) run(Number((i * step).toPrecision(12))); };

    ctx.setLineDash([]);
    ctx.lineWidth = scale;
    ctx.strokeStyle = css(colours.ink, 0.16);
    each(b.x0, b.x1, stepX, (x) => { const [px] = toPx(x, 0, b, w, h); line(px, 0, px, h); });
    each(b.y0, b.y1, stepY, (y) => { const [, py] = toPx(0, y, b, w, h); line(0, py, w, py); });
    ctx.strokeStyle = css(colours.ink, 0.75);
    ctx.lineWidth = 1.5 * scale;
    if (ox >= 0 && ox <= w) line(ox, 0, ox, h);
    if (oy >= 0 && oy <= h) line(0, oy, w, oy);

    // Numbers beside the axes, held on the picture when an axis is off it.
    ctx.fillStyle = css(colours.ink);
    const gap = 4 * scale;
    const below = Math.min(Math.max(oy + gap, gap), h - 14 * scale);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    each(b.x0, b.x1, stepX, (x) => {
      const [px] = toPx(x, 0, b, w, h);
      if (x !== 0 && px > 16 * scale && px < w - 16 * scale) ctx.fillText(number(x), px, below);
    });
    ctx.textBaseline = 'middle';
    const widest = Math.max(ctx.measureText(number(b.y0, 3)).width, ctx.measureText(number(b.y1, 3)).width);
    const left = ox - gap < widest + gap;
    ctx.textAlign = left ? 'left' : 'right';
    const beside = left ? Math.max(ox + gap, gap) : Math.min(ox - gap, w - gap);
    each(b.y0, b.y1, stepY, (y) => {
      const [, py] = toPx(0, y, b, w, h);
      if (y !== 0 && py > 10 * scale && py < h - 10 * scale) ctx.fillText(number(y), beside, py);
    });

    // The curves.
    const tall = b.y1 - b.y0;
    for (const [i, f] of compiled.entries()) {
      if (!f || curves[i].hidden) continue;
      ctx.strokeStyle = css(colours.curves[i]);
      ctx.lineWidth = 2.5 * scale;
      ctx.lineJoin = 'round';
      ctx.setLineDash(DASHES[i].map((d) => d * scale));
      for (const run of Graph.runs(f, b.x0, b.x1, tall, Math.min(Math.round(w), 1600))) {
        ctx.beginPath();
        for (const [k, [x, y]] of run.entries()) {
          // Far outside the picture is as good as just outside it, and a canvas cannot draw very far.
          const [px, py] = toPx(x, Math.min(Math.max(y, b.y0 - tall * 4), b.y1 + tall * 4), b, w, h);
          if (k) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        }
        if (run.length === 1) { const [px, py] = toPx(run[0][0], run[0][1], b, w, h); ctx.lineTo(px + scale, py); }
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
  }

  function ring(ctx, x, y, b, w, h, colour, scale) {
    const [px, py] = toPx(x, y, b, w, h);
    if (px < -10 || py < -10 || px > w + 10 || py > h + 10) return;
    ctx.beginPath();
    ctx.arc(px, py, 6 * scale, 0, 7);
    ctx.lineWidth = 2.5 * scale;
    ctx.strokeStyle = css(colour);
    ctx.stroke();
  }

  function paint() {
    if ($('graph').hidden || !size.w || !size.h) return;
    const scale = window.devicePixelRatio || 1;
    const ctx = canvas.getContext('2d');
    const colours = palette();
    const b = box();
    const w = Math.round(size.w * scale);
    const h = Math.round(size.h * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    draw(ctx, w, h, b, scale, colours);
    if (marked) ring(ctx, marked.x, marked.y, b, w, h, colours.ink, scale);
    if (trace) {
      const f = compiled[trace.curve];
      const y = f?.(trace.x);
      if (f && Number.isFinite(y)) {
        const [px, py] = toPx(trace.x, y, b, w, h);
        ctx.lineWidth = scale;
        ctx.setLineDash([4 * scale, 4 * scale]);
        ctx.strokeStyle = css(colours.ink, 0.6);
        ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
        ctx.setLineDash([]);
        ring(ctx, trace.x, y, b, w, h, colours.curves[trace.curve], scale);
      }
    }
    for (const swatch of $('graph-curves').querySelectorAll('canvas')) drawSwatch(swatch, Number(swatch.dataset.curve), colours);
  }

  function drawSwatch(swatch, i, colours) {
    const ctx = swatch.getContext('2d');
    ctx.fillStyle = css(colours.paper);
    ctx.fillRect(0, 0, swatch.width, swatch.height);
    ctx.setLineDash(DASHES[i]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = css(colours.curves[i]);
    ctx.beginPath();
    ctx.moveTo(2, swatch.height / 2);
    ctx.lineTo(swatch.width - 2, swatch.height / 2);
    ctx.stroke();
  }

  /** The graph as a picture with its formulas written under it: a data: address of a PNG. */
  function picture() {
    const drawn = curves.map((c, i) => ({ ...c, i })).filter((c) => compiled[c.i] && !c.hidden);
    if (!drawn.length) return null;
    const scale = 2;
    const w = 1600;
    const plot = 1000;
    const out = Object.assign(document.createElement('canvas'), { width: w, height: plot + drawn.length * 44 + 24 });
    const ctx = out.getContext('2d');
    const colours = palette();
    ctx.fillStyle = css(colours.paper);
    ctx.fillRect(0, 0, out.width, out.height);
    const tall = view.h ?? (view.w * plot) / w;
    draw(ctx, w, plot, { x0: view.cx - view.w / 2, x1: view.cx + view.w / 2, y0: view.cy - tall / 2, y1: view.cy + tall / 2 }, scale, colours);
    ctx.font = `28px ${getComputedStyle(document.body).fontFamily}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const [row, c] of drawn.entries()) {
      const y = plot + 34 + row * 44;
      ctx.setLineDash(DASHES[c.i].map((d) => d * scale));
      ctx.lineWidth = 6;
      ctx.strokeStyle = css(colours.curves[c.i]);
      ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(150, y); ctx.stroke();
      ctx.fillStyle = css(colours.ink);
      ctx.fillText(written(c.text), 170, y, w - 200);
    }
    return out.toDataURL('image/png');
  }

  const written = (text) => `y = ${text.replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '')}`;

  // ---- What is read off the curves

  function read() {
    const b = box();
    const shown = compiled.map((f, i) => (f && !curves[i].hidden ? f : null));
    const list = [];
    const words = [];
    const and = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0]);
    for (const [i, f] of shown.entries()) {
      if (!f) continue;
      const name = `Curve ${i + 1}`;
      const zeros = Graph.zeros(f, b.x0, b.x1);
      const turns = Graph.turns(f, b.x0, b.x1);
      const atZero = b.x0 <= 0 && b.x1 >= 0 ? f(0) : NaN;
      for (const x of zeros || []) list.push({ x, y: 0, label: `${name} crosses zero` });
      for (const p of turns) list.push({ x: p.x, y: p.y, label: `${name} ${p.high ? 'high' : 'low'} point` });
      if (Number.isFinite(atZero)) list.push({ x: 0, y: Graph.tidy(atZero), label: `${name} at x = 0` });

      const shape = Graph.shape(f, b.x0, b.x1);
      const said = [`${name}, ${written(curves[i].text)}, a ${STYLES[i]}, for x from ${number(b.x0, 4)} to ${number(b.x1, 4)}:`];
      if (!shape.parts.length) said.push('it has no value here.');
      else if (shape.parts.length > 6) said.push(`it goes up and down ${shape.parts.length - 1} times.`);
      else said.push(`it ${shape.parts.map((way) => (way === 'level' ? 'stays level' : way)).join(', then ')}${shape.runs > 1 ? `, in ${shape.runs} separate pieces` : ''}.`);
      if (shape.parts.length && shape.none.length && shape.none.length <= 3) said.push(`It has no value ${and(shape.none.map(([p, q]) => (q - p < view.w / 400 ? `at x ≈ ${number((p + q) / 2, 3)}` : `from x ≈ ${number(p, 3)} to ${number(q, 3)}`)))}.`);
      if (zeros === null) said.push('It lies along zero.');
      else if (zeros.length > 6) said.push(`It crosses zero ${zeros.length} times.`);
      else if (zeros.length) said.push(`It crosses zero at x ≈ ${and(zeros.map((x) => number(x)))}.`);
      else if (shape.parts.length) said.push('It does not cross zero here.');
      const turned = and(turns.map((p) => `a ${p.high ? 'high' : 'low'} point is about ${pair(p.x, p.y)}`));
      if (turns.length && turns.length <= 4) said.push(`${turned[0].toUpperCase()}${turned.slice(1)}.`);
      words.push(said.join(' '));
    }
    for (let i = 0; i < shown.length; i++) {
      for (let k = i + 1; k < shown.length; k++) {
        if (!shown[i] || !shown[k]) continue;
        const met = Graph.crossings(shown[i], shown[k], b.x0, b.x1);
        if (met === null) words.push(`Curves ${i + 1} and ${k + 1} run along each other.`);
        else {
          for (const p of met) list.push({ x: p.x, y: p.y, label: `Curves ${i + 1} and ${k + 1} cross` });
          words.push(met.length > 6 ? `Curves ${i + 1} and ${k + 1} cross ${met.length} times.` : met.length ? `Curves ${i + 1} and ${k + 1} cross at ${and(met.map((p) => pair(p.x, p.y)))}.` : `Curves ${i + 1} and ${k + 1} do not cross here.`);
        }
      }
    }
    points = list.filter((p) => p.y >= b.y0 - (b.y1 - b.y0) && p.y <= b.y1 + (b.y1 - b.y0));
    drawPoints();
    $('graph-words').replaceChildren(...words.map((text) => make('p', text)));
    if (!words.length) $('graph-words').append(make('p', 'No curve yet.', { className: 'hint' }));
    canvas.setAttribute('aria-label', words.length ? `Graph. ${words.join(' ')}` : 'Graph, empty.');
  }

  function drawPoints() {
    const focused = document.activeElement?.closest?.('#graph-points') ? document.activeElement.textContent : null;
    $('graph-points').replaceChildren(...points.slice(0, MAX_POINTS).map((p) => {
      const li = make('li');
      const button = make('button', `${p.label}: ${pair(p.x, p.y)}`, { type: 'button', className: 'graph-point' });
      button.addEventListener('click', () => {
        marked = p;
        const b = box();
        if (p.x < b.x0 || p.x > b.x1 || p.y < b.y0 || p.y > b.y1) move(p.x, p.y);
        else paint();
        readout(`${p.label}: ${pair(p.x, p.y)}`);
      });
      li.append(button);
      return li;
    }));
    if (focused) [...$('graph-points').querySelectorAll('button')].find((b) => b.textContent === focused)?.focus();
    $('graph-points-note').textContent = !points.length ? 'No points on this part of the graph.'
      : points.length > MAX_POINTS ? `The first ${MAX_POINTS} of ${points.length}. Zoom in to see the rest.` : 'Every figure is about, read from the curve. Choose one to mark it.';
  }

  /** Shown under the graph, and said once the moving pauses. */
  function readout(text) {
    $('graph-readout').textContent = text;
    clearTimeout(speaking);
    speaking = setTimeout(() => { $('graph-spoken').textContent = text; }, 400);
  }

  // ---- Tracing: a point that follows one curve

  const drawnCurves = () => curves.map((c, i) => i).filter((i) => compiled[i] && !curves[i].hidden);

  function showTrace() {
    const y = compiled[trace.curve](trace.x);
    readout(Number.isFinite(y) ? `Curve ${trace.curve + 1}: ${pair(trace.x, y)}` : `Curve ${trace.curve + 1} has no value at x = ${number(trace.x)}`);
    paint();
  }
  function setTrace(on) {
    const list = drawnCurves();
    trace = on && list.length ? { curve: trace?.curve ?? list[0], x: trace?.x ?? view.cx } : null;
    if (on && !trace) say('There is no curve to trace yet.');
    $('graph-trace').setAttribute('aria-pressed', String(Boolean(trace)));
    if (trace) showTrace();
    else { readout(''); paint(); }
  }
  function traceStep(by) {
    const step = (view.w / 400) * by;
    const places = Math.min(Math.max(1 - Math.floor(Math.log10(view.w / 400)), 0), 12);
    trace.x = Number((trace.x + step).toFixed(places));
    const b = box();
    if (trace.x < b.x0 || trace.x > b.x1) move(trace.x, view.cy);
    showTrace();
  }
  function traceSwitch(by) {
    const list = drawnCurves();
    trace.curve = list[(Math.max(list.indexOf(trace.curve), 0) + by + list.length) % list.length];
    showTrace();
  }

  // ---- The formulas

  function compile() {
    compiled = curves.map((curve, i) => {
      const note = $(`graph-error-${i}`);
      const input = $(`graph-formula-${i}`);
      const got = curve.text.trim() ? Graph.formula(curve.text, how(), { angle: angle(), constants: constants() }) : null;
      if (note) note.textContent = got && !got.ok ? got.error : '';
      input?.setAttribute('aria-invalid', String(Boolean(got && !got.ok)));
      return got?.ok ? got.f : null;
    });
    marked = null;
    if (trace && (!compiled[trace.curve] || curves[trace.curve].hidden)) {
      trace = null;
      setTrace(false);
    }
  }

  function refresh() {
    compile();
    paint();
    clearTimeout(later);
    later = setTimeout(read, 250);
  }

  function drawCurves() {
    $('graph-curves').replaceChildren(...curves.map((curve, i) => {
      const li = make('li');
      const head = make('div', undefined, { className: 'graph-curve' });
      const swatch = make('canvas', undefined, { width: 36, height: 12, title: STYLES[i] });
      swatch.dataset.curve = String(i);
      swatch.setAttribute('aria-hidden', 'true');
      const label = make('label', 'y =', { htmlFor: `graph-formula-${i}` });
      label.setAttribute('aria-label', `Formula ${i + 1}, ${STYLES[i]}: y =`);
      const input = make('input', undefined, { id: `graph-formula-${i}`, type: 'text', autocomplete: 'off', spellcheck: false, maxLength: 1000, value: curve.text, placeholder: i ? '' : 'x² − 4' });
      input.setAttribute('aria-describedby', `graph-error-${i}`);
      input.addEventListener('input', () => { curve.text = input.value; onChange(); refresh(); });
      const show = make('input', undefined, { type: 'checkbox', checked: !curve.hidden });
      show.setAttribute('aria-label', `Show curve ${i + 1}`);
      show.title = 'Show';
      show.addEventListener('change', () => { curve.hidden = !show.checked; onChange(); refresh(); });
      const remove = make('button', '✕', { type: 'button', className: 'tb-btn', title: 'Remove' });
      remove.setAttribute('aria-label', `Remove curve ${i + 1}`);
      remove.addEventListener('click', () => {
        curves.splice(i, 1);
        if (!curves.length) curves.push({ text: '', hidden: false });
        if (trace) setTrace(false);
        drawCurves();
        onChange();
        refresh();
        $(`graph-formula-${Math.min(i, curves.length - 1)}`).focus();
      });
      head.append(show, swatch, label, input, remove);
      li.append(head, make('p', '', { id: `graph-error-${i}`, className: 'graph-error' }));
      return li;
    }));
    $('graph-add').disabled = curves.length >= Graph.MAX_CURVES;
  }

  function show() {
    $('graph-angle').value = angle();
    drawCurves();
    compile();
    measure();
    paint();
    read();
  }

  function measure() {
    const rect = canvas.getBoundingClientRect();
    size = { w: rect.width, h: rect.height };
  }

  // ---- The mouse and the keyboard

  const at = (event) => {
    const rect = canvas.getBoundingClientRect();
    return fromPx(event.clientX - rect.left, event.clientY - rect.top);
  };
  let drag = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    drag = { px: event.clientX, py: event.clientY, cx: view.cx, cy: view.cy };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (drag) {
      move(drag.cx - ((event.clientX - drag.px) / size.w) * view.w, drag.cy + ((event.clientY - drag.py) / size.h) * spanY());
      return;
    }
    const [x, y] = at(event);
    if (trace) {
      // The curve nearest the pointer is the one followed.
      const near = drawnCurves().map((i) => [i, Math.abs(compiled[i](x) - y)]).filter(([, d]) => Number.isFinite(d)).sort((p, q) => p[1] - q[1])[0];
      if (near) trace.curve = near[0];
      trace.x = Number(x.toPrecision(6));
      showTrace();
    } else readout(`Pointer at ${pair(Number(x.toPrecision(4)), Number(y.toPrecision(4)))}`);
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { drag = null; });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const [x, y] = at(event);
    zoom(Math.exp(Math.sign(event.deltaY) * Math.min(Math.abs(event.deltaY), 120) / 500), x, y);
  }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = event.shiftKey ? 0.5 : 0.1;
    const run = {
      ArrowLeft: () => (trace ? traceStep(event.shiftKey ? -20 : -2) : move(view.cx - view.w * step, view.cy)),
      ArrowRight: () => (trace ? traceStep(event.shiftKey ? 20 : 2) : move(view.cx + view.w * step, view.cy)),
      ArrowUp: () => (trace ? traceSwitch(-1) : move(view.cx, view.cy + spanY() * step)),
      ArrowDown: () => (trace ? traceSwitch(1) : move(view.cx, view.cy - spanY() * step)),
      '+': () => zoom(0.8), '=': () => zoom(0.8), '-': () => zoom(1.25), '−': () => zoom(1.25),
      0: reset, Home: reset,
      f: fit, F: fit,
      t: () => setTrace(!trace), T: () => setTrace(!trace),
    }[event.key];
    if (!run) return;
    event.preventDefault();
    event.stopPropagation();
    run();
  });
  new ResizeObserver(() => {
    measure();
    paint();
  }).observe(canvas);

  $('graph-add').addEventListener('click', () => {
    if (curves.length >= Graph.MAX_CURVES) return;
    curves.push({ text: '', hidden: false });
    drawCurves();
    paint();
    onChange();
    $(`graph-formula-${curves.length - 1}`).focus();
  });
  $('graph-angle').addEventListener('change', () => { onAngle($('graph-angle').value); refresh(); });
  $('graph-in').addEventListener('click', () => zoom(0.8));
  $('graph-out').addEventListener('click', () => zoom(1.25));
  $('graph-fit').addEventListener('click', fit);
  $('graph-square').addEventListener('click', square);
  $('graph-reset').addEventListener('click', reset);
  $('graph-trace').addEventListener('click', () => { setTrace(!trace); if (trace) canvas.focus(); });
  $('graph-save').addEventListener('click', async () => {
    const url = picture();
    if (!url) { say('There is no curve to save yet.'); return; }
    try {
      const done = await window.calc.savePicture(url);
      if (done) say(done.message);
    } catch (err) {
      say(`The picture could not be saved: ${err.message}`);
    }
  });

  const finite = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;

  return {
    show,
    paint,
    /** The named numbers or the way angles are read changed. */
    refresh: () => { if (!$('graph').hidden) show(); },
    /** The formulas and the view, to be kept; and put back at the next start. */
    state: () => ({ curves, view }),
    restore(saved) {
      if (Array.isArray(saved?.curves)) {
        const got = saved.curves.filter((c) => typeof c?.text === 'string').slice(0, Graph.MAX_CURVES).map((c) => ({ text: c.text.slice(0, 1000), hidden: c.hidden === true }));
        if (got.length) curves = got;
      }
      const v = saved?.view;
      if (v && finite(v.cx, -LIMIT.max, LIMIT.max) && finite(v.cy, -LIMIT.max, LIMIT.max) && finite(v.w, LIMIT.min, LIMIT.max) && (v.h === null || finite(v.h, 0, LIMIT.max))) view = { cx: v.cx, cy: v.cy, w: v.w, h: v.h };
    },
    /** The number style changed: the formulas are rewritten, so they still mean the same. */
    restyle(from, to) {
      for (const curve of curves) curve.text = Calc.restyle(curve.text, from, to);
      onChange();
      if (!$('graph').hidden) show();
    },
    picture,
    /** The formulas and the points read off them, as text; null when there is no curve. */
    copyText() {
      const drawn = curves.filter((c, i) => compiled[i] && !c.hidden);
      if (!drawn.length) return null;
      read();
      const formulas = curves.map((c, i) => (compiled[i] && !c.hidden ? `Curve ${i + 1}: ${written(c.text)}` : null)).filter(Boolean);
      return [...formulas, ...points.map((p) => `${p.label}: ${pair(p.x, p.y)}`)].join('\n');
    },
    focus: () => $('graph-formula-0')?.focus(),
  };
}
