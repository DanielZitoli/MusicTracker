import { describe, expect, test } from 'vitest';
import { mergeImport, planImport, removeSources } from '../../src/domain/importMerge';
import type { ParsedSource } from '../../src/domain/importTypes';
import { artistIdOf, fileKeyOf, sourceNameOf } from '../../src/domain/names';
import type { AudioFeatures, Catalog, Song } from '../../src/domain/types';

const features: AudioFeatures = {
  danceability: 0.5, energy: 0.5, valence: 0.5, speechiness: 0.1, acousticness: 0.1, instrumentalness: 0,
  liveness: 0.1, tempo: 120, loudness: -6, key: 1, mode: 1, timeSignature: 4,
};
const uri = (n: string) => `spotify:track:${n}`;
const NOW = '2026-12-07T12:00:00Z';
const none = { replaces: {}, remove: [] };

type Spec = string | { n: string; artist?: string; features?: AudioFeatures | null; addedAt?: string };

function parsed(filename: string, ...specs: Spec[]): ParsedSource {
  const rows = specs.map((spec) => (typeof spec === 'string' ? { n: spec } : spec));
  const songs: Song[] = rows.map((r) => ({
    id: uri(r.n), isrc: 'USSM19400916', title: r.n, artistIds: [artistIdOf(r.artist ?? 'Band')], album: 'A',
    releaseDate: '2000', durationMs: 1, features: r.features === undefined ? features : r.features,
  }));
  return {
    fileKey: fileKeyOf(filename),
    name: sourceNameOf(filename),
    songs,
    artists: rows.map((r) => ({ id: artistIdOf(r.artist ?? 'Band'), name: r.artist ?? 'Band' })),
    entries: rows.map((r) => ({ songId: uri(r.n), addedAt: r.addedAt ?? '2026-01-01T00:00:00Z' })),
    rowCount: rows.length,
    localFiles: 0,
    skipped: [],
  };
}

const empty: Catalog = { songs: {}, artists: {}, sources: {} };
const load = (...sources: ParsedSource[]) => mergeImport(empty, sources, none, NOW);
const songNames = (catalog: Catalog) => Object.values(catalog.songs).map((song) => song.title).sort();
const entryIds = (catalog: Catalog, sourceId: string) => catalog.sources[sourceId]?.entries.map((e) => e.songId);

describe('mergeImport', () => {
  test('creates a source per file and shares songs between them', () => {
    const catalog = load(parsed('Liked_Songs.csv', 'a', 'b'), parsed('Bangers.csv', 'b', 'c'));
    expect(Object.keys(catalog.sources).sort()).toEqual(['source:bangers', 'source:liked songs']);
    expect(catalog.sources['source:liked songs']).toMatchObject({ name: 'Liked Songs', importedAt: NOW });
    expect(songNames(catalog)).toEqual(['a', 'b', 'c']);
  });

  test('replaces a re-imported source and leaves the others alone', () => {
    const before = load(parsed('One.csv', 'a', 'b'), parsed('Two.csv', 'c'));
    const after = mergeImport(before, [parsed('one.csv', 'b', 'd')], none, NOW);
    expect(entryIds(after, 'source:one')).toEqual([uri('b'), uri('d')]);
    expect(entryIds(after, 'source:two')).toEqual([uri('c')]);
  });

  test('drops songs, and artists, that are no longer in any source', () => {
    const before = load(parsed('One.csv', { n: 'a', artist: 'Gone' }, 'b'));
    const after = mergeImport(before, [parsed('One.csv', 'b')], none, NOW);
    expect(songNames(after)).toEqual(['b']);
    expect(Object.keys(after.artists)).toEqual(['artist:band']);
  });

  test('keeps stored features when the new import has none', () => {
    const before = load(parsed('One.csv', 'a'));
    const after = mergeImport(before, [parsed('One.csv', { n: 'a', features: null })], none, NOW);
    expect(after.songs[uri('a')]?.features).toEqual(features);
  });

  test('prefers a copy with features when two files disagree', () => {
    const catalog = load(parsed('One.csv', 'a'), parsed('Two.csv', { n: 'a', features: null }));
    expect(catalog.songs[uri('a')]?.features).toEqual(features);
  });

  test('"this replaces X" keeps the source ID under its new name', () => {
    const before = load(parsed('Old_Name.csv', 'a'));
    const after = mergeImport(
      before,
      [parsed('New_Name.csv', 'b')],
      { replaces: { 'new name': 'source:old name' }, remove: [] },
      NOW,
    );
    expect(Object.keys(after.sources)).toEqual(['source:old name']);
    expect(after.sources['source:old name']).toMatchObject({ fileKey: 'new name', name: 'New Name' });
    // The next import of the new name finds the same source.
    const again = mergeImport(after, [parsed('New_Name.csv', 'c')], none, NOW);
    expect(Object.keys(again.sources)).toEqual(['source:old name']);
  });

  test('gives a new playlist a fresh ID if a renamed source still holds its old one', () => {
    const renamed = mergeImport(
      load(parsed('Mix.csv', 'a')),
      [parsed('Better.csv', 'a')],
      { replaces: { better: 'source:mix' }, remove: [] },
      NOW,
    );
    const after = mergeImport(renamed, [parsed('Mix.csv', 'b')], none, NOW);
    expect(Object.keys(after.sources).sort()).toEqual(['source:mix', 'source:mix (2)']);
  });

  test('removes the sources ticked in the preview', () => {
    const before = load(parsed('One.csv', 'a'), parsed('Two.csv', 'b'));
    const after = mergeImport(before, [parsed('One.csv', 'a')], { replaces: {}, remove: ['source:two'] }, NOW);
    expect(Object.keys(after.sources)).toEqual(['source:one']);
    expect(songNames(after)).toEqual(['a']);
  });

  test('merges two files with the same name, keeping the earliest date per track', () => {
    const catalog = load(
      parsed('x/Mix.csv', { n: 'a', addedAt: '2026-05-01T00:00:00Z' }),
      parsed('y/Mix.csv', { n: 'a', addedAt: '2026-02-01T00:00:00Z' }, 'b'),
    );
    expect(catalog.sources['source:mix']?.entries).toEqual([
      { songId: uri('a'), addedAt: '2026-02-01T00:00:00Z' },
      { songId: uri('b'), addedAt: '2026-01-01T00:00:00Z' },
    ]);
  });

  test('does not change the catalog it was given', () => {
    const before = load(parsed('One.csv', 'a'));
    const copy = structuredClone(before);
    mergeImport(before, [parsed('One.csv', 'b')], none, NOW);
    expect(before).toEqual(copy);
  });
});

describe('planImport', () => {
  test('sorts files into updates, new sources, and sources not in the upload', () => {
    const catalog = load(parsed('One.csv', 'a'), parsed('Two.csv', 'b'));
    const plan = planImport(catalog, [parsed('One.csv', 'a'), parsed('Three.csv', 'c'), parsed('x/Three.csv', 'd')]);
    expect(plan.updated.map((s) => s.name)).toEqual(['One']);
    expect(plan.added.map((s) => s.name)).toEqual(['Three']);
    expect(plan.absent.map((s) => s.name)).toEqual(['Two']);
    expect(plan.combinedNames).toEqual(['Three']);
  });
});

describe('removeSources', () => {
  test('removes the source and the songs only it held', () => {
    const catalog = removeSources(load(parsed('One.csv', 'a', 'b'), parsed('Two.csv', 'b')), ['source:one']);
    expect(songNames(catalog)).toEqual(['b']);
  });
});
