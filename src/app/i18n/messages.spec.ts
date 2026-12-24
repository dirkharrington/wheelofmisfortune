import { describe, expect, it } from 'vitest';
import type { AddError } from '../domain/options';
import type { WheelsError } from '../domain/saved-wheel';
import { EN } from './en';
import { sayAddError, sayWheelsError } from './messages';

describe('sayAddError and sayWheelsError', () => {
  it('have a message for every error', () => {
    const said = [
      ...Object.keys(EN.addErrors).map((error) => sayAddError(error as AddError)(EN)),
      ...Object.keys(EN.wheelsErrors).map((error) => sayWheelsError(error as WheelsError)(EN)),
    ];
    expect(said).toHaveLength(17);
    for (const message of said) expect(message.length).toBeGreaterThan(0);
  });

  it.each([
    [sayAddError('input-too-long'), "That's too much text at once (2400 characters at most)."],
    [sayAddError('label-too-long'), 'Each option can be 40 characters at most.'],
    [sayAddError('too-many'), 'The wheel holds 24 options at most.'],
    [
      sayAddError('weight-range'),
      'A weight goes from 1 to 10. To keep the number in the name, add x1 after it.',
    ],
    [sayWheelsError('name-too-long'), 'A name can be 40 characters at most.'],
    [sayWheelsError('full'), 'You can keep 10 wheels at most. Delete one first.'],
  ])('name the limit: %#', (say, text) => {
    expect(say(EN)).toBe(text);
  });
});
