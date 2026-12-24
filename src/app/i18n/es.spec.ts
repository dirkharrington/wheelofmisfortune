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
});
