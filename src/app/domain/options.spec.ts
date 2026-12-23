import { describe, expect, it } from 'vitest';
import {
  ADD_ERROR_MESSAGES,
  MAX_INPUT_CODE_UNITS,
  MAX_LIST_CODE_UNITS,
  MAX_LABEL_LENGTH,
  MAX_WEIGHT,
  MAX_OPTIONS,
  codePointLength,
  foldKey,
  isShareableLabel,
  isValidLabel,
  normalizeLabel,
  activeOptions,
  formatOption,
  parseEdit,
  parseOptions,
  readOptions,
  sameOptions,
  writeOption,
} from './options';
import { opts } from '../testing/options';

describe('normalizeLabel', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeLabel('  take   out \t the\ntrash ')).toBe('take out the trash');
  });

  it('turns control characters into spaces and drops bidi controls', () => {
    expect(normalizeLabel('a\u0000b')).toBe('a b');
    expect(normalizeLabel('ab\u202Ecd\u2066')).toBe('abcd');
  });

  it('composes to NFC', () => {
    expect(normalizeLabel('cafe\u0301')).toBe('caf\u00e9');
  });

  it('composes a letter and accent that a dropped character had kept apart', () => {
    const accepted = parseOptions('Cafe\u200E\u0301', []);
    expect(accepted).toEqual({ ok: true, options: opts('Caf\u00e9') });
    expect(isValidLabel(normalizeLabel('Cafe\u200E\u0301'))).toBe(true);
  });

  it('changes nothing the second time', () => {
    for (const raw of [
      'e\u2066\u0301',
      'e\u0000\u0301',
      ' \u2000e\u200F\u0301\u2001 ',
      '\u1100\u202A\u1161',
      '\u212B\u037E\u0344',
      '\ud83c\u200E\udf55',
    ]) {
      const once = normalizeLabel(raw);
      expect(normalizeLabel(once)).toBe(once);
    }
  });
});

describe('codePointLength and foldKey', () => {
  it('counts code points, not UTF-16 units', () => {
    expect(codePointLength('\u{1F355}\u{1F32E}')).toBe(2);
  });

  it('folds case', () => {
    expect(foldKey('Dishes')).toBe(foldKey('dishes'));
  });
});

describe('isValidLabel', () => {
  it('accepts a normalised label', () => {
    expect(isValidLabel('Walk the dog')).toBe(true);
  });

  it('rejects empty, unnormalised, comma and over-long labels', () => {
    expect(isValidLabel('')).toBe(false);
    expect(isValidLabel(' padded ')).toBe(false);
    expect(isValidLabel('a,b')).toBe(false);
    expect(isValidLabel('x'.repeat(MAX_LABEL_LENGTH + 1))).toBe(false);
  });

  it('rejects a huge label before normalising it, which would take most of a minute', () => {
    expect(isValidLabel(`a${'\u0301\u0316'.repeat(160_000)}`)).toBe(false);
  });

  it('accepts the longest label in characters of two code units', () => {
    expect(isValidLabel('\u{1F355}'.repeat(MAX_LABEL_LENGTH))).toBe(true);
  });
});

describe('parseOptions', () => {
  it('parses one option', () => {
    expect(parseOptions(' pizza ', [])).toEqual({ ok: true, options: opts('pizza') });
  });

  it('parses several, skipping blank parts', () => {
    expect(parseOptions('pizza, , tacos,sushi,', [])).toEqual({
      ok: true,
      options: opts('pizza', 'tacos', 'sushi'),
    });
  });

  it('rejects input that is too long before parsing', () => {
    expect(parseOptions('a'.repeat(MAX_LIST_CODE_UNITS + 1), [])).toEqual({
      ok: false,
      error: 'input-too-long',
    });
  });

  it('rejects blank input', () => {
    expect(parseOptions(' , ,', [])).toEqual({ ok: false, error: 'empty' });
  });

  it('rejects a label over the limit', () => {
    expect(parseOptions(`ok, ${'x'.repeat(MAX_LABEL_LENGTH + 1)}`, [])).toEqual({
      ok: false,
      error: 'label-too-long',
    });
  });

  it('accepts a label of exactly the limit in code points', () => {
    const label = '\u{1F355}'.repeat(MAX_LABEL_LENGTH);
    expect(parseOptions(label, [])).toEqual({ ok: true, options: opts(label) });
  });

  it('rejects duplicates of existing options, ignoring case', () => {
    expect(parseOptions('PIZZA', opts('pizza'))).toEqual({ ok: false, error: 'duplicate' });
  });

  it('rejects duplicates within the input', () => {
    expect(parseOptions('tacos, Tacos', [])).toEqual({ ok: false, error: 'duplicate' });
  });

  it('rejects input that would overflow the wheel', () => {
    const existing = opts(
      ...Array.from({ length: MAX_OPTIONS - 1 }, (_, i) => `option ${String(i)}`),
    );
    expect(parseOptions('one', existing)).toEqual({ ok: true, options: opts('one') });
    expect(parseOptions('one, two', existing)).toEqual({ ok: false, error: 'too-many' });
  });

  it('has a message for every error', () => {
    for (const message of Object.values(ADD_ERROR_MESSAGES)) {
      expect(message.length).toBeGreaterThan(0);
    }
  });
});

describe('activeOptions', () => {
  it('leaves out the paused ones, in order', () => {
    const options = [...opts('a'), { label: 'b', weight: 1, paused: true }, ...opts('c')];
    expect(activeOptions(options)).toEqual(opts('a', 'c'));
  });
});

describe('sameOptions', () => {
  const list = opts('a', 'b');

  it('compares every field, in order', () => {
    expect(sameOptions(list, opts('a', 'b'))).toBe(true);
    for (const other of [
      opts('a'),
      opts('a', 'b', 'c'),
      opts('b', 'a'),
      opts('a', 'B'),
      [...opts('a'), { label: 'b', weight: 2, paused: false }],
      [...opts('a'), { label: 'b', weight: 1, paused: true }],
    ]) {
      expect(sameOptions(list, other)).toBe(false);
    }
  });
});

describe('readOptions and writeOption', () => {
  it('leaves out weight 1 and paused false, and reads them back', () => {
    const options = [
      { label: 'a', weight: 1, paused: false },
      { label: 'b', weight: 7, paused: true },
    ];
    const stored = options.map(writeOption);
    expect(stored).toEqual([{ label: 'a' }, { label: 'b', weight: 7, paused: true }]);
    expect(readOptions(stored)).toEqual(options);
  });
});

describe('typed weights', () => {
  const typed = (input: string) => parseOptions(input, []);
  const one = (label: string, weight: number) => ({
    ok: true,
    options: [{ label, weight, paused: false }],
  });

  it.each([
    ['dishes x2', 'dishes', 2],
    ['dishes \u00d710', 'dishes', 10],
    ['  dishes   x3  ', 'dishes', 3],
    ['dishes x1', 'dishes', 1],
    ['Model x2 x1', 'Model x2', 1],
    ['x2 x3', 'x2', 3],
    ['X2', 'X2', 1],
    ['dishes X2', 'dishes X2', 1],
    ['boxx2', 'boxx2', 1],
    ['iPhone X10', 'iPhone X10', 1],
    ['x2', 'x2', 1],
    ['x 2', 'x 2', 1],
  ])('reads %j as %j with weight %i', (input, label, weight) => {
    expect(typed(input)).toEqual(one(label, weight));
  });

  it.each(['dishes x0', 'dishes x11', 'ok, dishes x99999999999999999999'])(
    'refuses %j',
    (input) => {
      expect(typed(input)).toEqual({ ok: false, error: 'weight-range' });
    },
  );

  it('compares labels without their weights', () => {
    expect(typed('dishes, Dishes x2')).toEqual({ ok: false, error: 'duplicate' });
    expect(parseOptions('dishes x2', opts('dishes'))).toEqual({ ok: false, error: 'duplicate' });
  });

  it('measures the label without its weight', () => {
    const longest = 'x'.repeat(MAX_LABEL_LENGTH);
    expect(typed(`${longest} x10`)).toEqual(one(longest, 10));
  });

  it.each(['\u200B', 'ok, \u3164', '\u200B x2'])(
    'refuses %j, which has nothing to see',
    (input) => {
      expect(typed(input)).toEqual({ ok: false, error: 'empty' });
    },
  );

  it('still loads a stored label with nothing visible', () => {
    expect(readOptions([{ label: '\u200B' }])).toEqual(opts('\u200B'));
  });
});

describe('formatOption', () => {
  it.each([
    ['pizza', 1, 'pizza'],
    ['dishes', 2, 'dishes x2'],
    ['Model x2', 1, 'Model x2 x1'],
    ['Model x2', 3, 'Model x2 x3'],
    ['cube \u00d73', 1, 'cube \u00d73 x1'],
    ['dishes x99', 1, 'dishes x99 x1'],
    ['boxx2', 1, 'boxx2'],
  ])('writes %j with weight %i as %j, which reads back the same', (label, weight, text) => {
    const option = { label, weight, paused: false };
    expect(formatOption(option)).toBe(text);
    expect(parseOptions(text, [])).toEqual({ ok: true, options: [option] });
  });
});

describe('parseEdit', () => {
  const current = { label: 'Dishes', weight: 3, paused: true };
  const existing = [...opts('trash'), current];
  const edit = (input: string) => parseEdit(input, current, existing);

  it('keeps paused, and means weight 1 when none is typed', () => {
    expect(edit('  laundry ')).toEqual({
      ok: true,
      option: { label: 'laundry', weight: 1, paused: true },
    });
  });

  it('takes its own name in another case', () => {
    expect(edit('DISHES x2')).toEqual({
      ok: true,
      option: { label: 'DISHES', weight: 2, paused: true },
    });
  });

  it.each([
    ['', 'empty'],
    [' , ', 'empty'],
    ['\u200B', 'empty'],
    ['Trash', 'duplicate'],
    ['a x11', 'weight-range'],
    ['x'.repeat(MAX_LABEL_LENGTH + 1), 'label-too-long'],
    ['x'.repeat(MAX_INPUT_CODE_UNITS + 1), 'input-too-long'],
    ['a, b', 'several'],
  ])('refuses %j as %s', (input, error) => {
    expect(edit(input)).toEqual({ ok: false, error });
  });

  it('reports an option that has gone', () => {
    expect(parseEdit('a', current, opts('trash'))).toEqual({ ok: false, error: 'missing' });
    const otherCase = opts(current.label.toUpperCase());
    expect(parseEdit('a', current, otherCase)).toEqual({ ok: false, error: 'missing' });
  });

  it.each([
    'pizza',
    'Model x2',
    'cube \u00d73',
    'dishes x99',
    'x2',
    'boxx2',
    '\u200B',
    'x'.repeat(MAX_LABEL_LENGTH),
    `${'x'.repeat(MAX_LABEL_LENGTH - 3)} x2`,
  ])('gives %j back from its own formatOption, at every weight', (label) => {
    for (let weight = 1; weight <= MAX_WEIGHT; weight += 1) {
      for (const paused of [false, true]) {
        const option = { label, weight, paused };
        expect(parseEdit(formatOption(option), option, [option])).toEqual({ ok: true, option });
      }
    }
  });
});

describe('parseOptions with a list', () => {
  const labels = (input: string) => {
    const result = parseOptions(input, []);
    return result.ok ? result.options.map((option) => option.label) : result.error;
  };

  it('takes one option per line, commas, or both, and skips blank lines', () => {
    expect(labels('a\nb\r\nc\rd\u2028e\u2029f')).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(labels('a, b,c')).toEqual(['a', 'b', 'c']);
    expect(labels('a, b\n\n  \nc,\n,d\n')).toEqual(['a', 'b', 'c', 'd']);
    expect(labels('\n \n')).toBe('empty');
  });

  it('holds 24 of the longest options', () => {
    const list = Array.from(
      { length: 24 },
      (_, i) => `${String.fromCodePoint(0x1f600 + i).repeat(40)} x10`,
    ).join(', ');
    expect(list.length).toBeLessThanOrEqual(MAX_LIST_CODE_UNITS);
    expect(labels(list)).toHaveLength(24);
  });
});

describe('isShareableLabel', () => {
  it.each([
    ['plain text', 'Do the dishes'],
    ['accents', 'Cr\u00e8me br\u00fbl\u00e9e'],
    ['a Persian non-joiner', '\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645'],
    ['a Persian non-joiner after a mark', '\u062E\u0627\u0646\u0647\u0654\u200C\u0647\u0627'],
    ['a Sinhala joiner after a virama', '\u0DC1\u0DCA\u200D\u0DBB\u0DD3'],
    ['a Persian ending on a Latin word', 'CD\u200C\u0647\u0627'],
    ['a Persian ending on a digit', '\u06F5\u200C\u0647\u0627'],
    ['a Bengali joiner before a virama', '\u09B0\u200D\u09CD\u09AF\u09BE\u09AC'],
    ['an older Malayalam spelling', '\u0D05\u0D35\u0D28\u0D4D\u200D'],
    ['the heh of Hijri dates', '\u0661\u0664\u0664\u0665 \u0647\u200D'],
    ['a red heart', '\u2764\uFE0F pizza'],
    ['a keycap', '1\uFE0F\u20E3 first'],
    ['a keycap without the selector', '#\u20E3'],
    ['a country flag', '\u{1F1F3}\u{1F1F4}'],
    ['the flag of England', '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}'],
    ['the flag of Scotland', '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}'],
    ['the flag of Wales', '\u{1F3F4}\u{E0067}\u{E0062}\u{E0077}\u{E006C}\u{E0073}\u{E007F}'],
    ['a plain black flag', '\u{1F3F4} pirates'],
    ['a rainbow flag', '\u{1F3F3}\uFE0F\u200D\u{1F308}'],
    ['a family', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}'],
    ['a skin tone in a joined picture', '\u{1F469}\u{1F3FD}\u200D\u{1F4BB}'],
    ['a woman running', '\u{1F3C3}\u200D\u2640\uFE0F'],
    ['an Arabic number sign, which is drawn', '\u0600\u0661\u0662'],
  ])('allows %s', (_, label) => {
    expect(isShareableLabel(label)).toBe(true);
  });

  it.each([
    ['a zero-width space', 'piz\u200Bza'],
    ['a word joiner', 'piz\u2060za'],
    ['a soft hyphen', 'piz\u00ADza'],
    ['a joiner at the end', 'pizza\u200D'],
    ['a joiner at the start', '\u200Cpizza'],
    ['two joiners between letters', 'a\u200C\u200Cb'],
    ['a joiner before a space', 'a\u200D b'],
    ['a joiner between digits', '1\u200D2'],
    ['a joiner between a letter and a picture', 'a\u200D\u{1F355}'],
    ['a joiner between a picture and a letter', '\u{1F355}\u200Da'],
    ['a selector on a letter', 'a\uFE0F'],
    ['another selector', '\u2764\uFE0E'],
    ['tag characters in text', 'pizza\u{E0041}'],
    ['tag characters without the end', '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}'],
    ['a joiner between Latin letters', 'piz\u200Dza'],
    ['a non-joiner between Latin letters', 'piz\u200Cza'],
    ['a joiner between accented Latin letters', '\u00e9\u200Ct\u00e9'],
    ['a joiner after a Latin letter with a mark', 'q\u0301\u200Ca'],
    ['a joiner between Greek letters', '\u03b1\u200C\u03b2'],
    ['a joiner between Cyrillic letters', '\u0434\u200D\u0430'],
    ['a joiner after an Arabic letter, before a Latin one', '\u062E\u200Ca'],
    ['a joiner after a Latin letter, before an Arabic one', 'a\u200D\u062E'],
    ['a joiner between mathematical letters', '\u{1D44E}\u200C\u{1D44F}'],
    ['a selector on a picture that needs none', '\u{1F355}\uFE0F'],
    ['a joiner between pictures that do not join', '\u{1F355}\u200D\u{1F354}'],
    ['a non-joiner between Han characters', '\u6771\u200C\u4EAC'],
    ['a non-joiner between Hangul syllables', '\uD55C\u200C\uAE00'],
    ['a non-joiner between Hebrew letters', '\u05D0\u200C\u05D1'],
    ['a non-joiner between Thai letters', '\u0E01\u200C\u0E02'],
    ['a joiner at the end of an Arabic word', '\u0627\u200D'],
    ['two joiners at the end of a word', '\u0647\u200D\u200D'],
    ['a blank hieroglyph', 'a\u{13441}'],
    ['a blank musical symbol', 'a\u{1D159}'],
    ['a Khitan filler', 'a\u{16FE4}'],
    ['a flag of another region in tags', '\u{1F3F4}\u{E0075}\u{E0073}\u{E0074}\u{E0078}\u{E007F}'],
    ['tags that spell something else', '\u{1F3F4}\u{E0067}\u{E0062}\u{E0078}\u{E0078}\u{E007F}'],
    ['a long hidden message in tags', `\u{1F3F4}${'\u{E0061}'.repeat(12)}\u{E007F}`],
    ['a filler', 'a\u115Fb'],
    ['the blank braille pattern', 'a\u2800b'],
    ['nothing to see', '\u200B'],
    ['a comma', 'a,b'],
    ['a label that is not normalised', ' a'],
  ])('refuses %s', (_, label) => {
    expect(isShareableLabel(label)).toBe(false);
  });
});
