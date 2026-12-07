import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { mergeImport } from '../../src/domain/importMerge';
import { emptyLibrary, LibraryFormatError } from '../../src/domain/migrate';
import { parseExportifyCsv } from '../../src/io/exportify';
import { parseLibraryFile, serializeLibrary } from '../../src/io/libraryFile';

describe('library backup file', () => {
  test('round-trips an imported library', () => {
    const parsed = parseExportifyCsv('Liked_Songs.csv', readFileSync('test/fixtures/Liked_Songs.csv', 'utf8'));
    const library = {
      ...emptyLibrary(),
      catalog: mergeImport(emptyLibrary().catalog, [parsed], { replaces: {}, remove: [] }, 'now'),
    };
    expect(parseLibraryFile(serializeLibrary(library))).toEqual(library);
  });

  test('rejects other files with a readable message', () => {
    expect(() => parseLibraryFile('not json')).toThrow(LibraryFormatError);
    expect(() => parseLibraryFile('{"hello": 1}')).toThrow(LibraryFormatError);
  });
});
