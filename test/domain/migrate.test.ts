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
    expect(() => migrate({ ...emptyLibrary(), schemaVersion: 99 })).toThrow(/newer version/);
  });

  test('adds Genre and Language to a version 1 library', () => {
    const old = structuredClone(emptyLibrary()) as unknown as { schemaVersion: number; user: { properties: object } };
    old.schemaVersion = 1;
    old.user.properties = {};
    const library = migrate(old);
    expect(library.schemaVersion).toBe(6);
    expect(library.user.properties).toEqual(emptyLibrary().user.properties);
    expect(Object.keys(library.user.properties)).toEqual(['prop_genre', 'prop_language']);
  });

  test('turns a version 2 custom tree into a list, keeping its tags', () => {
    const old = structuredClone(emptyLibrary()) as unknown as {
      schemaVersion: number;
      user: { properties: Record<string, unknown>; tags: object };
    };
    old.schemaVersion = 2;
    old.user.properties.prop_scene = {
      id: 'prop_scene',
      name: 'Scene',
      type: 'tree',
      multi: true,
      nodes: {
        node_uk: { id: 'node_uk', label: 'UK', parentId: null },
        node_ldn: { id: 'node_ldn', label: 'London', parentId: 'node_uk' },
      },
    };
    old.user.tags = { 'spotify:track:abc': { prop_scene: ['node_ldn'] } };
    const { user } = migrate(old);
    expect(user.properties.prop_scene).toEqual({
      id: 'prop_scene',
      name: 'Scene',
      type: 'select',
      multi: true,
      options: [{ id: 'node_uk', label: 'UK' }, { id: 'node_ldn', label: 'UK › London' }],
    });
    expect(user.properties.prop_genre?.type).toBe('tree');
    expect(user.tags['spotify:track:abc']).toEqual({ prop_scene: ['node_ldn'] });
  });

  test('replaces the "step" of a version 2 number property', () => {
    const old = structuredClone(emptyLibrary()) as unknown as {
      schemaVersion: number;
      user: { properties: Record<string, unknown> };
    };
    old.schemaVersion = 2;
    old.user.properties.prop_a = { id: 'prop_a', name: 'A', type: 'number', min: 1, max: 5, step: 1 };
    old.user.properties.prop_b = { id: 'prop_b', name: 'B', type: 'number', min: 0, max: 1, step: 0.1 };
    const { properties } = migrate(old).user;
    expect(properties.prop_a).toEqual({ id: 'prop_a', name: 'A', type: 'number', integer: true, min: 1, max: 5 });
    expect(properties.prop_b).toMatchObject({ integer: false, min: 0, max: 1 });
  });

  test('gives a version 3 library the starter moods, and keeps its own', () => {
    const old = structuredClone(emptyLibrary()) as unknown as {
      schemaVersion: number;
      user: { moods: Record<string, unknown> };
    };
    old.schemaVersion = 3;
    old.user.moods = { mood_mine: { id: 'mood_mine', name: 'Mine', target: { valence: 1 }, weights: { valence: 1 } } };
    const { moods } = migrate(old).user;
    expect(Object.keys(moods).sort()).toEqual(['mood_chill', 'mood_hype', 'mood_mine']);
    expect(moods.mood_chill).toEqual({
      id: 'mood_chill',
      name: 'Chill',
      target: { energy: 0, danceability: 0 },
      weights: { energy: 1, danceability: 2 },
    });
  });

  test('does not bring the starter moods back to a version 4 library', () => {
    const library = emptyLibrary();
    library.user.moods = {};
    expect(migrate(structuredClone(library)).user.moods).toEqual({});
  });

  test('a new library has the starter moods', () => {
    expect(Object.values(emptyLibrary().user.moods).map((mood) => mood.name)).toEqual(['Chill', 'Hype']);
  });

  test('rejects a mood that uses a feature moods cannot use', () => {
    const library = emptyLibrary();
    library.user.moods.mood_x = { id: 'mood_x', name: 'X', target: { liveness: 1 }, weights: { liveness: 1 } } as never;
    expect(() => migrate(library)).toThrow(LibraryFormatError);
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
