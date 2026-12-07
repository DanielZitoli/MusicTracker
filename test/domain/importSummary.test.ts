import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { mergeImport, summarizeImport } from '../../src/domain/importMerge';
import { emptyLibrary, migrate } from '../../src/domain/migrate';
import { parseExportifyCsv } from '../../src/io/exportify';

const liked = parseExportifyCsv('Liked_Songs.csv', readFileSync('test/fixtures/Liked_Songs.csv', 'utf8'));
const none = { replaces: {}, remove: [] };

describe('summarizeImport', () => {
  test('counts a first import', () => {
    expect(summarizeImport(emptyLibrary().catalog, [liked], none)).toEqual({
      sources: 1,
      rows: liked.rowCount,
      uniqueSongs: liked.entries.length,
      newSongs: liked.entries.length,
      droppedSongs: 0,
      localFiles: liked.localFiles,
      skipped: liked.skipped.length,
    });
  });

  test('counts nothing as new on a re-import, and dropped songs on removal', () => {
    const catalog = mergeImport(emptyLibrary().catalog, [liked], none, 'then');
    expect(summarizeImport(catalog, [liked], none).newSongs).toBe(0);

    const other = { ...liked, fileKey: 'other', name: 'Other', entries: liked.entries.slice(0, 3) };
    const removal = { replaces: {}, remove: Object.keys(catalog.sources) };
    expect(summarizeImport(catalog, [other], removal).droppedSongs).toBe(liked.entries.length - 3);
  });

  test('an imported library passes validation when loaded again', () => {
    const library = { ...emptyLibrary(), catalog: mergeImport(emptyLibrary().catalog, [liked], none, 'now') };
    expect(() => migrate(JSON.parse(JSON.stringify(library)))).not.toThrow();
  });
});
