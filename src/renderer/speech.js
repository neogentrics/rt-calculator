'use strict';
// How a sum is said. A screen reader reads "÷", "≈" or a bare "(" differently from one program to the next, or not at
// all, so what is announced is written out in words. The page loads this as a script; the tests load it with require.
(function (root) {
  const WORDS = [
    [/\+/g, 'plus'], [/[-−–]/g, 'minus'], [/[*×·]|(?<![a-z])x(?![a-z])/gi, 'times'], [/[/÷]/g, 'divided by'], [/%/g, 'percent'],
    [/\(/g, 'open bracket'], [/\)/g, 'close bracket'], [/=/g, 'equals'], [/≈/g, 'is about'],
    [/\^/g, 'to the power of'], [/!/g, 'factorial'], [/√/g, 'square root of'], [/∛/g, 'cube root of'], [/π/g, 'pi'],
  ];

  /** `text` is a sum or an answer as shown; `decimal` is the decimal mark it is written with. */
  function spoken(text, decimal = '.') {
    const alone = { '.': 'point', ',': 'comma' }[text.trim()];
    if (alone) return alone;
    const mark = decimal === ',' ? '\\.' : ',';
    // Thousands marks go: the reader says the number itself.
    let out = text.replace(new RegExp(`(\\d)[${mark} \\u00a0\\u202f](?=\\d{3}(?!\\d))`, 'g'), '$1');
    if (decimal === ',') out = out.replace(/,(?=\d)/g, ' comma ').replace(/(\d),/g, '$1 comma');
    for (const [sign, word] of WORDS) out = out.replace(sign, ` ${word} `);
    return out.replace(/\s+/g, ' ').trim();
  }

  if (typeof module === 'object' && module.exports) module.exports = { spoken };
  else root.Speech = { spoken };
}(this));
