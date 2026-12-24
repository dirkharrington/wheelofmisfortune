import { describe, expect, it } from 'vitest';
import { describeOption } from './describe-option';
import { EN } from './i18n/en';

describe('describeOption', () => {
  it('names the weight only when it is more than 1', () => {
    expect(describeOption(EN, { label: 'a', weight: 1, paused: false })).toBe('a');
    expect(describeOption(EN, { label: 'a', weight: 4, paused: false })).toBe('a (weight 4)');
  });
});
