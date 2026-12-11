import { readFileSync } from 'node:fs';
import Papa from 'papaparse';
import { describe, expect, test } from 'vitest';
import { readTagCsv, tagCsvText } from '../../src/io/tagCsv';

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

describe('readTagCsv', () => {
  const messy = readFileSync('test/fixtures/tag_reply_messy.csv', 'utf8');

  test('drops the byte-order mark, pads short rows and skips blank lines', () => {
    const { fields, rows } = readTagCsv(messy);
    expect(fields[0]).toBe('SONG_ID');
    expect(fields).toHaveLength(13);
    expect(rows).toHaveLength(6);
    expect(rows[1]).toMatchObject({ Title: 'Canção do Mar', Mood: '', Era: '' });
    expect(rows[0]!['Seen live']).toBe('TRUE');
  });

  test('reads headers by name, trimmed', () => {
    const { fields, rows } = readTagCsv(' song_id , Genre \n s1 ,Rock\n');
    expect(fields).toEqual(['song_id', 'Genre']);
    expect(rows).toEqual([{ song_id: 's1', Genre: 'Rock' }]);
  });

  test('refuses a file that is not a tag CSV, and says why', () => {
    expect(() => readTagCsv('')).toThrow(/empty/i);
    expect(() => readTagCsv('name,genre\nx,y\n')).toThrow(/song_id or title/i);
    expect(() => readTagCsv('song_id,Genre\n')).toThrow(/no songs/i);
  });

  test('reads what tagCsvText wrote', () => {
    const table = { header: ['song_id', 'title', 'Genre'], rows: [['s1', 'Hello, "World"', 'Rock > Punk; Pop']] };
    expect(readTagCsv(tagCsvText(table)).rows).toEqual([
      { song_id: 's1', title: 'Hello, "World"', Genre: 'Rock > Punk; Pop' },
    ]);
  });
});
