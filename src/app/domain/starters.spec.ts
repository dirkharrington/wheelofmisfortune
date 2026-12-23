import { describe, expect, it } from 'vitest';
import { formatOption, foldKey, parseOptions, readOptions, writeOption } from './options';
import { isValidName } from './saved-wheel';
import { starterWheels } from './starters';
import { EN } from '../i18n/en';

const STARTER_WHEELS = starterWheels(EN.starters);

describe('starterWheels', () => {
  it('are dinner, chores, and yes or no', () => {
    expect(STARTER_WHEELS.map((wheel) => wheel.name)).toEqual(['Dinner', 'Chores', 'Yes or no']);
    expect(new Set(STARTER_WHEELS.map((wheel) => foldKey(wheel.name))).size).toBe(3);
  });

  it.each(STARTER_WHEELS)('$name passes the name and option rules', ({ name, options }) => {
    expect(isValidName(name)).toBe(true);
    expect(options.length).toBeGreaterThanOrEqual(2);
    // As stored, and as typed into the option bar.
    expect(readOptions(options.map(writeOption))).toEqual(options);
    expect(parseOptions(options.map(formatOption).join(', '), [])).toEqual({ ok: true, options });
  });
});
