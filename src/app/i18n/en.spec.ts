import { describe, expect, it } from 'vitest';
import { EN } from './en';

describe('EN', () => {
  it('says that a load changed the mode, with or without an Undo', () => {
    expect(EN.wheels.loadedMode('Dinner', true, true)).toBe(
      'Loaded "Dinner". Misfortune mode is now on. You can undo this.',
    );
    expect(EN.wheels.loadedMode('Dinner', false, false)).toBe(
      'Loaded "Dinner". Misfortune mode is now off.',
    );
  });

  it('counts what an import did, unless a failed read left it unknown', () => {
    expect(EN.files.imported({ added: 2, replaced: 1 })).toBe(
      'Imported: 2 added, 1 replaced. You can undo this.',
    );
    expect(EN.files.imported(null)).toBe('You can undo this.');
  });
});
