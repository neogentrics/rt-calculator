'use strict';
// The units, and how a typed conversion is read: “5 km in miles”. Every factor is written as the exact decimal (or ratio)
// that defines the unit, so a conversion is done with fractions like any other sum and nothing is rounded on the way.
// Sources: NIST Special Publication 811 (2008), Appendix B, and NIST Handbook 44, Appendix C, for the US and imperial
// measures (the international yard is 0.9144 m and the avoirdupois pound 0.45359237 kg, both exact); the SI Brochure,
// 9th edition, for the electronvolt; IEC 80000-13 for the binary prefixes. A year here is the Julian year of 365.25 days,
// a calorie the thermochemical one (4.184 J), a BTU the International Table one, a mmHg the conventional one.
// The page loads this as a script before engine.js; the tests load it with require.
(function (root) {
  const CATEGORIES = [
    { id: 'length', label: 'Length', a: 'a length', from: 'km', to: 'mi' },
    { id: 'mass', label: 'Weight', a: 'a weight', from: 'kg', to: 'lb' },
    { id: 'volume', label: 'Volume', a: 'a volume', from: 'L', to: 'gal' },
    { id: 'temperature', label: 'Temperature', a: 'a temperature', from: '°C', to: '°F' },
    { id: 'area', label: 'Area', a: 'an area', from: 'm²', to: 'ft²' },
    { id: 'speed', label: 'Speed', a: 'a speed', from: 'km/h', to: 'mph' },
    { id: 'time', label: 'Time', a: 'a time', from: 'h', to: 'min' },
    { id: 'data', label: 'Data size', a: 'an amount of data', from: 'GB', to: 'GiB' },
    { id: 'energy', label: 'Energy', a: 'an energy', from: 'kcal', to: 'kJ' },
    { id: 'pressure', label: 'Pressure', a: 'a pressure', from: 'bar', to: 'psi' },
  ];

  // [symbol, factor to the category's base unit, 'name, plural', other symbols and names…]. A factor “a/b” is a ratio.
  // Bases: m, kg, L, K, m², m/s, s, B, J, Pa. Temperatures also have what is added before the factor.
  const TABLE = {
    length: [
      ['nm', '0.000000001', 'nanometre, nanometres', 'nanometer', 'nanometers'],
      ['µm', '0.000001', 'micrometre, micrometres', 'um', 'μm', 'micrometer', 'micrometers', 'micron', 'microns'],
      ['mm', '0.001', 'millimetre, millimetres', 'millimeter', 'millimeters'],
      ['cm', '0.01', 'centimetre, centimetres', 'centimeter', 'centimeters'],
      ['m', '1', 'metre, metres', 'meter', 'meters'],
      ['km', '1000', 'kilometre, kilometres', 'kilometer', 'kilometers'],
      ['in', '0.0254', 'inch, inches'],
      ['ft', '0.3048', 'foot, feet'],
      ['yd', '0.9144', 'yard, yards'],
      ['mi', '1609.344', 'mile, miles'],
      ['nmi', '1852', 'nautical mile, nautical miles'],
    ],
    mass: [
      ['mg', '0.000001', 'milligram, milligrams'],
      ['g', '0.001', 'gram, grams'],
      ['kg', '1', 'kilogram, kilograms', 'kilo', 'kilos'],
      ['t', '1000', 'tonne, tonnes', 'metric ton', 'metric tons'],
      ['oz', '0.028349523125', 'ounce, ounces'],
      ['lb', '0.45359237', 'pound, pounds', 'lbs'],
      ['st', '6.35029318', 'stone, stones'],
      ['US ton', '907.18474', 'US ton, US tons', 'short ton', 'short tons', 'ton', 'tons'],
      ['long ton', '1016.0469088', 'long ton, long tons', 'imperial ton', 'imperial tons'],
    ],
    volume: [
      ['mL', '0.001', 'millilitre, millilitres', 'ml', 'milliliter', 'milliliters'],
      ['L', '1', 'litre, litres', 'l', 'liter', 'liters'],
      ['cm³', '0.001', 'cubic centimetre, cubic centimetres', 'cc', 'cubic centimeter', 'cubic centimeters'],
      ['m³', '1000', 'cubic metre, cubic metres', 'cubic meter', 'cubic meters'],
      ['in³', '0.016387064', 'cubic inch, cubic inches'],
      ['ft³', '28.316846592', 'cubic foot, cubic feet'],
      ['tsp', '0.00492892159375', 'teaspoon, teaspoons'],
      ['tbsp', '0.01478676478125', 'tablespoon, tablespoons'],
      ['fl oz', '0.0295735295625', 'fluid ounce, fluid ounces', 'floz'],
      ['cup', '0.2365882365', 'cup, cups'],
      ['pt', '0.473176473', 'pint, pints'],
      ['qt', '0.946352946', 'quart, quarts'],
      ['gal', '3.785411784', 'gallon, gallons', 'US gal', 'US gallon', 'US gallons'],
      ['imp fl oz', '0.0284130625', 'imperial fluid ounce, imperial fluid ounces'],
      ['imp pt', '0.56826125', 'imperial pint, imperial pints'],
      ['imp qt', '1.1365225', 'imperial quart, imperial quarts'],
      ['imp gal', '4.54609', 'imperial gallon, imperial gallons', 'UK gal', 'UK gallon', 'UK gallons'],
    ],
    temperature: [
      ['°C', '1', 'degree Celsius, degrees Celsius', 'C', 'degC', 'celsius', 'centigrade'],
      ['°F', '5/9', 'degree Fahrenheit, degrees Fahrenheit', 'F', 'degF', 'fahrenheit'],
      ['K', '1', 'kelvin, kelvins'],
    ],
    area: [
      ['mm²', '0.000001', 'square millimetre, square millimetres', 'sq mm', 'square millimeter', 'square millimeters'],
      ['cm²', '0.0001', 'square centimetre, square centimetres', 'sq cm', 'square centimeter', 'square centimeters'],
      ['m²', '1', 'square metre, square metres', 'sq m', 'square meter', 'square meters'],
      ['ha', '10000', 'hectare, hectares'],
      ['km²', '1000000', 'square kilometre, square kilometres', 'sq km', 'square kilometer', 'square kilometers'],
      ['in²', '0.00064516', 'square inch, square inches', 'sq in'],
      ['ft²', '0.09290304', 'square foot, square feet', 'sq ft'],
      ['yd²', '0.83612736', 'square yard, square yards', 'sq yd'],
      ['ac', '4046.8564224', 'acre, acres'],
      ['mi²', '2589988.110336', 'square mile, square miles', 'sq mi'],
    ],
    speed: [
      ['m/s', '1', 'metre per second, metres per second', 'meter per second', 'meters per second'],
      ['km/h', '5/18', 'kilometre per hour, kilometres per hour', 'kph', 'kmh', 'kilometer per hour', 'kilometers per hour'],
      ['mph', '0.44704', 'mile per hour, miles per hour', 'mi/h'],
      ['ft/s', '0.3048', 'foot per second, feet per second', 'fps'],
      ['kn', '463/900', 'knot, knots', 'kt', 'kts'],
    ],
    time: [
      ['ms', '0.001', 'millisecond, milliseconds'],
      ['s', '1', 'second, seconds', 'sec', 'secs'],
      ['min', '60', 'minute, minutes', 'mins'],
      ['h', '3600', 'hour, hours', 'hr', 'hrs'],
      ['days', '86400', 'day, days', 'd'],
      ['weeks', '604800', 'week, weeks', 'wk', 'wks'],
      ['years', '31557600', 'year, years', 'yr', 'yrs'],
    ],
    data: [
      ['bit', '0.125', 'bit, bits'],
      ['B', '1', 'byte, bytes'],
      ['kbit', '125', 'kilobit, kilobits', 'kb'],
      ['Mbit', '125000', 'megabit, megabits', 'Mb'],
      ['Gbit', '125000000', 'gigabit, gigabits', 'Gb'],
      ['kB', '1000', 'kilobyte, kilobytes', 'KB'],
      ['MB', '1000000', 'megabyte, megabytes'],
      ['GB', '1000000000', 'gigabyte, gigabytes'],
      ['TB', '1000000000000', 'terabyte, terabytes'],
      ['PB', '1000000000000000', 'petabyte, petabytes'],
      ['KiB', '1024', 'kibibyte, kibibytes'],
      ['MiB', '1048576', 'mebibyte, mebibytes'],
      ['GiB', '1073741824', 'gibibyte, gibibytes'],
      ['TiB', '1099511627776', 'tebibyte, tebibytes'],
      ['PiB', '1125899906842624', 'pebibyte, pebibytes'],
    ],
    energy: [
      ['J', '1', 'joule, joules'],
      ['kJ', '1000', 'kilojoule, kilojoules'],
      ['MJ', '1000000', 'megajoule, megajoules'],
      ['cal', '4.184', 'calorie, calories'],
      ['kcal', '4184', 'kilocalorie, kilocalories', 'Cal'],
      ['Wh', '3600', 'watt hour, watt hours', 'watt-hour', 'watt-hours'],
      ['kWh', '3600000', 'kilowatt hour, kilowatt hours', 'kilowatt-hour', 'kilowatt-hours'],
      ['BTU', '1055.05585262', 'British thermal unit, British thermal units'],
      ['ft·lbf', '1.3558179483314004', 'foot-pound, foot-pounds', 'ft-lb', 'ft lbf'],
      ['eV', '0.0000000000000000001602176634', 'electronvolt, electronvolts'],
    ],
    pressure: [
      ['Pa', '1', 'pascal, pascals'],
      ['hPa', '100', 'hectopascal, hectopascals'],
      ['kPa', '1000', 'kilopascal, kilopascals'],
      ['MPa', '1000000', 'megapascal, megapascals'],
      ['mbar', '100', 'millibar, millibars'],
      ['bar', '100000', 'bar, bars'],
      ['atm', '101325', 'atmosphere, atmospheres'],
      ['psi', '4.4482216152605/0.00064516', 'pound per square inch, pounds per square inch'],
      ['mmHg', '133.322387415', 'millimetre of mercury, millimetres of mercury'],
      ['inHg', '3386.388640341', 'inch of mercury, inches of mercury'],
      ['torr', '101325/760', 'torr, torr'],
    ],
  };
  const OFFSETS = { '°C': '273.15', '°F': '459.67' };

  const UNITS = [];
  const symbols = new Map();      // written exactly: mB is not MB
  const words = new Map();        // names, in any case
  const loose = new Map();        // a symbol in the wrong case, when only one unit could be meant
  const lower = (text) => text.toLowerCase();

  function addSymbol(text, unit) {
    symbols.set(text, unit);
    const other = loose.get(lower(text));
    loose.set(lower(text), other && other !== unit ? { both: [other.both ? other.both[0] : other, unit] } : unit);
  }

  for (const { id: cat } of CATEGORIES) {
    for (const [sym, factor, names, ...also] of TABLE[cat]) {
      const [name, plural] = names.split(', ');
      const unit = { sym, cat, factor, offset: OFFSETS[sym] || '0', name, plural };
      UNITS.push(unit);
      for (const text of [sym, ...also]) {
        if (text.length > 3 && /^[A-Za-z][A-Za-z -]+$/.test(text) && !/^(kbit|Mbit|Gbit|mbar|kts|inHg|mmHg)$/.test(text)) words.set(lower(text), unit);
        else addSymbol(text, unit);
        if (/[²³]$/.test(text)) {
          const power = text.endsWith('²') ? '2' : '3';
          addSymbol(`${text.slice(0, -1)}${power}`, unit);
          addSymbol(`${text.slice(0, -1)}^${power}`, unit);
        }
      }
      words.set(lower(name), unit);
      words.set(lower(plural), unit);
    }
  }

  const tidy = (text) => text.replace(/\s+/g, ' ').trim();

  /** The unit a name or symbol means: the unit, { both: [unit, unit] } when the letters' case decides it, or null. */
  function find(text) {
    const name = tidy(String(text));
    return symbols.get(name) || words.get(lower(name)) || loose.get(lower(name)) || null;
  }

  /** The longest unit the text ends with, and what is before it; null when it ends with none. */
  function atEnd(text) {
    const line = tidy(text);
    for (let i = 0; i < line.length; i++) {
      const before = line.slice(0, i);
      // A unit starts after a number or a space, never inside a word or a name such as tax2m.
      if (line[i] === ' ' || /[\p{L}/°·^-]$/u.test(before) || /(?<!\d)\p{L}[\p{N}_]+$/u.test(before) || /_$/.test(before)) continue;
      const unit = find(line.slice(i));
      if (unit) return { amount: before.trim(), unit };
    }
    return null;
  }

  const twoWays = (text, unit) => `“${text}” could be ${unit.both[0].sym} (${unit.both[0].plural}) or ${unit.both[1].sym} (${unit.both[1].plural}). Write the one you mean.`;

  /**
   * Is the typed text a conversion? Returns null when it has no unit at all; { error } when it has a half-understood one;
   * and otherwise { amount, from, to } (`to` is null when the text only ends with a unit).
   */
  function conversion(text) {
    const line = tidy(String(text).replace(/[\s=]+$/, ''));
    const splits = [];
    const between = / (?:in|to|as) | ?(?:→|->) ?/gi;
    for (let found = between.exec(line); found; found = between.exec(line)) {
      splits.unshift([line.slice(0, found.index), line.slice(found.index + found[0].length)]);
      between.lastIndex = found.index + 1;
    }
    let trouble = null;
    for (const [left, right] of splits) {
      const to = find(right);
      const from = atEnd(left);
      if (to && from) {
        if (from.unit.both) return { error: twoWays(tidy(left.slice(from.amount.length)), from.unit) };
        if (to.both) return { error: twoWays(right, to) };
        return { amount: from.amount, from: from.unit, to };
      }
      if (from && !from.unit.both) trouble ??= { error: `I don’t know the unit “${right.slice(0, 30)}”.` };
      else if (to && !from) trouble ??= { error: 'Say what unit the number is in, as in 5 ft in m.' };
    }
    if (trouble) return trouble;
    const end = atEnd(line);
    if (!end) return null;
    if (end.unit.both) return { error: twoWays(tidy(line.slice(end.amount.length)), end.unit) };
    return { amount: end.amount, from: end.unit, to: null };
  }

  const api = { CATEGORIES, UNITS, find, conversion };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Units = api;
}(this));
