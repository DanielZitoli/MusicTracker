import { describe, expect, test } from 'vitest';
import { emptyLibrary, LibraryFormatError, migrate } from '../../src/domain/migrate';
import type { LibraryFile } from '../../src/domain/types';

function fullLibrary(): LibraryFile {
  const library = emptyLibrary();
  const id = 'spotify:track:abc123';
  library.catalog.songs[id] = {
    id,
    isrc: 'USSM19400916',
    title: 'Grace',
    artistIds: ['artist:jeff buckley'],
    album: 'Grace',
    releaseDate: '1994',
    durationMs: 1000,
    features: null,
  };
  library.catalog.artists['artist:jeff buckley'] = { id: 'artist:jeff buckley', name: 'Jeff Buckley' };
  library.catalog.sources['source:a'] = {
    id: 'source:a',
    fileKey: 'a',
    name: 'A',
    importedAt: '2026-12-07T00:00:00Z',
    entries: [{ songId: id, addedAt: '2026-11-21T19:23:11Z' }],
  };
  library.user.properties.prop_genre = {
    id: 'prop_genre',
    name: 'Genre',
    type: 'tree',
    multi: true,
    nodes: { node_a: { id: 'node_a', label: 'Rock', parentId: null } },
  };
  library.user.tags[id] = { prop_genre: ['node_a'] };
  library.user.moods.mood_a = { id: 'mood_a', name: 'Sad', target: { valence: 0 }, weights: { valence: 2 } };
  library.user.similarityMeasures.sim_a = { id: 'sim_a', name: 'Flow', weights: { tempo: 1 } };
  library.user.playlists.pl_a = {
    id: 'pl_a',
    name: 'Mix',
    description: '',
    rules: [[{ field: { kind: 'mood', id: 'mood_a' }, op: 'gte', value: 0.5 }]],
    include: [],
    exclude: [],
    order: { mode: 'sort', by: { kind: 'meta', key: 'addedAt' }, dir: 'desc' },
  };
  return library;
}

describe('migrate', () => {
  test('accepts an empty library and a fully populated one', () => {
    expect(migrate(emptyLibrary())).toEqual(emptyLibrary());
    expect(migrate(structuredClone(fullLibrary()))).toEqual(fullLibrary());
  });

  test.each([null, 42, {}, { schemaVersion: 'one' }])('rejects %j as not a library', (input) => {
    expect(() => migrate(input)).toThrow(LibraryFormatError);
  });

  test('rejects a library from a newer app version', () => {
    expect(() => migrate({ ...emptyLibrary(), schemaVersion: 3 })).toThrow(/newer version/);
  });

  test('adds Genre and Language to a version 1 library', () => {
    const old = structuredClone(emptyLibrary()) as unknown as { schemaVersion: number; user: { properties: object } };
    old.schemaVersion = 1;
    old.user.properties = {};
    const library = migrate(old);
    expect(library.schemaVersion).toBe(2);
    expect(library.user.properties).toEqual(emptyLibrary().user.properties);
    expect(Object.keys(library.user.properties)).toEqual(['prop_genre', 'prop_language']);
  });

  test('says where a damaged library is wrong', () => {
    const library = fullLibrary();
    library.catalog.songs['spotify:track:abc123']!.isrc = 'bad';
    expect(() => migrate(library)).toThrow(/isrc/);
  });

  test('rejects a mood whose target and weights differ', () => {
    const library = fullLibrary();
    library.user.moods.mood_a!.weights = { energy: 1 };
    expect(() => migrate(library)).toThrow(/same features/);
  });
});
