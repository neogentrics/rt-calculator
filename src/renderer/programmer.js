'use strict';
// Programmer mode: whole-number arithmetic and bit operations in a word of 8, 16, 32 or 64 bits, on BigInt, so nothing
// is ever rounded. Numbers may be typed in decimal, or with 0x (hex), 0o (octal) or 0b (binary) in front.
(function (root) {
  const WIDTHS = [8, 16, 32, 64];
  const MAX_TEXT = 500;
  const MAX_DEPTH = 100;
  const MAX_BITS = 4096n;               // no step of a sum may grow past this, so << cannot fill the memory

  class Wrong extends Error {}
  const fail = (why) => { throw new Wrong(why); };

  const SYMBOLS = { '×': '*', '·': '*', '÷': '/', '−': '-' };
  const WORDS = { and: '&', or: '|', xor: 'xor', not: '~', mod: '%', x: '*' };

  function tokens(text) {
    const out = [];
    const src = text.replace(/[×·÷−]/g, (c) => SYMBOLS[c]);
    const pattern = /\s*(?:(0x[0-9a-f_]+|0b[01_]+|0o[0-7_]+|\d[\d_]*)(?![\w.,])|(<<|>>|[-+*/%&|~()])|([a-z]+)|(\S))/giy;
    for (let found; pattern.lastIndex < src.length && (found = pattern.exec(src));) {
      const [, number, symbol, word, other] = found;
      if (number) out.push({ value: BigInt(number.replace(/_/g, '').toLowerCase()), pattern: /^0[xbo]/i.test(number) });
      else if (symbol) out.push({ op: symbol });
      else if (word) out.push({ op: WORDS[word.toLowerCase()] || fail(`“${word}” isn’t something this screen knows. The words are and, or, xor, not and mod.`) });
      else if (other === '^') fail('^ means a power in some places and “exclusive or” in others, so write xor.');
      else if (other === '.' || other === ',' || /\d/.test(other)) fail('Whole numbers only, without a point or thousands separators. Start hex with 0x, binary with 0b.');
      else fail(`“${other}” can’t be used here.`);
    }
    return out;
  }

  // Loosest first, as in C: or, xor, and, shifts, add, multiply.
  const LEVELS = [['|'], ['xor'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];

  function evaluate(text) {
    const list = tokens(text);
    let at = 0;
    let depth = 0;
    let cut = false;          // a division left a remainder behind
    const size = (v) => {
      if (v >= (1n << MAX_BITS) || v <= -(1n << MAX_BITS)) fail('That is too large to work with.');
      return v;
    };
    const apply = (op, a, b) => {
      if (op === '|') return a | b;
      if (op === '&') return a & b;
      if (op === 'xor') return a ^ b;
      if (op === '<<' || op === '>>') {
        if (b < 0n || b > MAX_BITS) fail('Shift by a number from 0 to 4096.');
        return op === '<<' ? size(a << b) : a >> b;
      }
      if (op === '+') return a + b;
      if (op === '-') return a - b;
      if (op === '*') return a * b;
      if (b === 0n) fail('You can’t divide by zero.');
      if (op === '%') return a % b;
      if (a % b !== 0n) cut = true;
      return a / b;
    };
    function level(n) {
      if (n === LEVELS.length) return unary();
      let value = level(n + 1);
      while (LEVELS[n].includes(list[at]?.op)) {
        const { op } = list[at++];
        value = size(apply(op, value, level(n + 1)));
      }
      return value;
    }
    function unary() {
      if (++depth > MAX_DEPTH) fail('That has too many brackets or signs.');
      const token = list[at++];
      let value;
      if (!token) fail('Something is missing at the end.');
      else if (token.value !== undefined) value = size(token.value);
      else if (token.op === '-') value = -unary();
      else if (token.op === '+') value = unary();
      else if (token.op === '~') value = ~unary();
      else if (token.op === '(') {
        value = level(0);
        if (list[at++]?.op !== ')') fail('A bracket is not closed.');
      } else fail(`Something is missing before “${token.op === '*' ? '×' : token.op}”.`);
      depth -= 1;
      return value;
    }
    const value = level(0);
    if (at < list.length) fail(list[at].op === ')' ? 'There is a “)” with no “(” before it.' : 'Put an operation between the numbers.');
    return { value, cut, pattern: list.some((t) => t.pattern) };
  }

  const grouped = (digits, size) => digits.replace(new RegExp(`\\B(?=(.{${size}})+$)`, 'g'), ' ');

  /** { ok, lines, copy, notes } for what was typed, in a word of `width` bits, `signed` or not. */
  function run(text, { width = 32, signed = true } = {}) {
    const bits = WIDTHS.includes(Number(width)) ? Number(width) : 32;
    const typed = String(text ?? '').trim();
    if (!typed) return { ok: false, empty: true };
    if (typed.length > MAX_TEXT) return { ok: false, error: 'That is too long.' };
    let got;
    try { got = evaluate(typed); } catch (err) {
      if (err instanceof Wrong) return { ok: false, error: err.message };
      if (err instanceof RangeError) return { ok: false, error: 'That is too large to work with.' };
      throw err;
    }
    const word = BigInt.asUintN(bits, got.value);
    const value = signed ? BigInt.asIntN(bits, got.value) : word;
    const low = signed ? -(1n << BigInt(bits - 1)) : 0n;
    const high = (1n << BigInt(signed ? bits - 1 : bits)) - 1n;
    const notes = [];
    // A value written out as bits (0xFF in 8 signed bits is −1) is what was meant, not an overflow.
    if (got.value !== value) {
      notes.push(got.pattern && got.value >= 0n && got.value === word
        ? `The top bit is set, so as a signed ${bits}-bit number this is negative.`
        : `The answer, ${got.value}, does not fit in ${signed ? 'a signed' : 'an unsigned'} ${bits}-bit number (${low} to ${high}), so only the lowest ${bits} bits are kept.`);
    }
    if (got.cut) notes.push('Division keeps the whole part only.');
    const hex = word.toString(16).toUpperCase().padStart(bits / 4, '0');
    const binary = word.toString(2).padStart(bits, '0');
    const lines = [
      ['Decimal', String(value)],
      ['Hex', `0x ${grouped(hex, 4)}`],
      ['Octal', `0o ${word.toString(8)}`],
      ['Binary', grouped(binary, 4)],
    ];
    if (word >= 32n && word < 127n) lines.push(['As a character', String.fromCharCode(Number(word))]);
    return { ok: true, lines, notes, copy: String(value) };
  }

  const api = { WIDTHS, run };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Programmer = api;
}(this));
