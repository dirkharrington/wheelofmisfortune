// What the types can't see in the two catalogues, src/app/i18n/en.ts and es.ts (ADR 0011).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VALUES, leaves } from '../scripts/messages-table.mjs';
import { isValidLabel } from '../src/app/domain/options.ts';
import { EN } from '../src/app/i18n/en.ts';
import { ES } from '../src/app/i18n/es.ts';

const LANGUAGES = { en: EN, es: ES };

/** The strings and numbers in a value, however deep. */
const shownIn = (value) => leaves(value).map(([, leaf]) => String(leaf));

const shows = (text, value) =>
  /^\d+$/.test(value) ? new RegExp(`(?<!\\d)${value}(?!\\d)`).test(text) : text.includes(value);

test('every text with a changing part has a row of values, and every row a text', () => {
  const functions = leaves(EN).filter(([, text]) => typeof text === 'function');
  assert.deepEqual(functions.map(([path]) => path).sort(), Object.keys(VALUES).sort());
});

for (const [language, catalogue] of Object.entries(LANGUAGES)) {
  test(`every text shows each value it is given: ${language}`, () => {
    const texts = new Map(leaves(catalogue));
    for (const [path, [values]] of Object.entries(VALUES)) {
      const say = texts.get(path);
      const text = say(...values);
      values.forEach((value, i) => {
        if (typeof value === 'boolean') {
          assert.notEqual(say(...values.with(i, !value)), text, `${path} ignores value ${i + 1}`);
        } else if (typeof value === 'object' && 'list' in value) {
          // The limits: only those the English names, below.
        } else {
          for (const part of shownIn(value)) {
            assert.ok(shows(text, part), `${path} doesn't show ${part}: ${text}`);
          }
        }
      });
    }
  });

  test(`the samples and the starter wheels obey the option rules: ${language}`, () => {
    const lists = [catalogue.samples, ...Object.values(catalogue.starters).map((s) => s.options)];
    for (const list of lists) {
      assert.deepEqual(
        list.filter((label) => !isValidLabel(label)),
        [],
      );
      assert.equal(new Set(list.map((label) => label.toLowerCase())).size, list.length);
    }
  });

  // Someone who speaks to the page says what they see (WCAG 2.5.3).
  test(`a visible label is part of its accessible name: ${language}`, () => {
    const { options, wheels, starters } = catalogue;
    for (const [visible, name] of [
      [catalogue.edit, options.editNamed('x')],
      [options.pause, options.pauseNamed('x')],
      [options.resume, options.resumeNamed('x')],
      [catalogue.moveUp, options.moveUpNamed('x')],
      [catalogue.moveDown, options.moveDownNamed('x')],
      [catalogue.edit, wheels.editNamed('x')],
      [catalogue.moveUp, wheels.moveUpNamed('x')],
      [catalogue.moveDown, wheels.moveDownNamed('x')],
      [wheels.load, wheels.loadNamed('x')],
      ...Object.values(starters).map((s) => [s.name, options.starterNamed(s.name)]),
    ]) {
      assert.ok(name.includes(visible), `"${name}" lacks "${visible}"`);
    }
  });
}

test('both languages name the same limits', () => {
  const named = (say) => {
    const used = new Set();
    const text = say(new Proxy({}, { get: (_, limit) => (used.add(limit), `<${String(limit)}>`) }));
    for (const limit of used) assert.ok(text.includes(`<${limit}>`), `${text} drops ${limit}`);
    return [...used].sort();
  };
  const spanish = new Map(leaves(ES));
  const takesLimits = Object.entries(VALUES).filter(([, [[value]]]) => Object(value).list);
  assert.ok(takesLimits.length > 10);
  const english = new Map(leaves(EN));
  for (const [path] of takesLimits) {
    assert.deepEqual(named(spanish.get(path)), named(english.get(path)), path);
  }
});

test('counts agree with their noun', () => {
  const one = [{ label: 'a', weight: 1 }];
  assert.equal(EN.stage.wheel(one), 'Wheel with 1 option: a');
  assert.equal(EN.stage.wheel([...one, ...one]), 'Wheel with 2 options: a, a');
  assert.equal(ES.stage.wheel(one), 'Ruleta con 1 opción: a');
  assert.equal(ES.stage.wheel([...one, ...one]), 'Ruleta con 2 opciones: a, a');
});

/** The same in both languages on purpose. Anything else that is the same was forgotten. */
const SAME = [
  ...['name', 'topbar.languages.en', 'topbar.languages.es', 'stage.spinLengths.normal'],
  ...['bar.placeholder', 'draws.place'],
  ...[0, 1, 2, 3, 4].map((i) => `starters.dinner.options.${i}`),
  'starters.yes-no.options.1',
];

test('a Spanish text that equals the English one is on the list', () => {
  const spanish = new Map(leaves(ES));
  const say = (path, text) => (typeof text === 'function' ? text(...VALUES[path][0]) : text);
  const same = leaves(EN)
    .filter(([path, text]) => say(path, text) === say(path, spanish.get(path)))
    .filter(([path, text]) => /\p{L}/u.test(say(path, text)) && !path.endsWith('.key'))
    .map(([path]) => path);
  assert.deepEqual(same.sort(), SAME.sort());
});
