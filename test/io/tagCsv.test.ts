import Papa from 'papaparse';
import { describe, expect, test } from 'vitest';
import { tagCsvText } from '../../src/io/tagCsv';

describe('tagCsvText', () => {
  test('quotes commas, quotes and line breaks so the table reads back unchanged', () => {
    const table = {
      header: ['song_id', 'title', 'Genre'],
      rows: [
        ['s1', 'Hello, "World"', 'Rock > Punk; Pop'],
        ['s2', 'Two\nLines', ''],
      ],
    };
    const text = tagCsvText(table);
    expect(Papa.parse<string[]>(text, { skipEmptyLines: true }).data).toEqual([table.header, ...table.rows]);
  });

  test('ends with a line break, so a file has a last line', () => {
    expect(tagCsvText({ header: ['a'], rows: [['1']] }).endsWith('\n')).toBe(true);
  });
});
