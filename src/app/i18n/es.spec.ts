import { describe, expect, it } from 'vitest';
import { textRows } from '../../../scripts/messages-table.mjs';

/** What a text states whatever its language: the numbers, and the names in quotation marks. */
const facts = (text: string) => (text.match(/\d+|"[^"]+"/g) ?? []).sort();

describe('ES', () => {
  it('states the same numbers and names as the English, in every form of every text', () => {
    const rows = textRows();
    expect(rows.length).toBeGreaterThan(300);
    for (const { path, en, es } of rows) expect([path, ...facts(es)]).toEqual([path, ...facts(en)]);
  });

  it.each([
    [/you can undo/i, /puedes deshacerlo/i],
    [/nothing was changed/i, /no se cambi\u00f3 nada/i],
  ])('promises what the English does, no more and no less: %s', (english, spanish) => {
    for (const { path, en, es } of textRows()) {
      expect([path, spanish.test(es)]).toEqual([path, english.test(en)]);
    }
  });
});
