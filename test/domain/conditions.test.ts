import { describe, expect, test } from 'vitest';
import { brokenRows, filterSongs, matchRules, type MatchContext } from '../../src/domain/conditions';
import { emptyLibrary } from '../../src/domain/migrate';
import type { Condition, FieldRef, Song } from '../../src/domain/types';

const features = {
  danceability: 0.5, energy: 0.2, valence: 0.5, speechiness: 0.1, acousticness: 0.1, instrumentalness: 0,
  liveness: 0.1, tempo: 120, loudness: -6, key: 1, mode: 1 as const, timeSignature: 4,
};
const song = (id: string, over: Partial<Song> = {}): Song => ({
  id, isrc: 'USSM19400916', title: id, artistIds: ['artist:x'], album: 'Album', releaseDate: '1994', durationMs: 1000,
  features, ...over,
});

function context(): MatchContext {
  const library = emptyLibrary();
  library.catalog.songs = {
    a: song('a'),
    b: song('b', { features: { ...features, energy: 0.9 }, artistIds: ['artist:y'], releaseDate: '2020-05-01' }),
    c: song('c', { features: null, releaseDate: '' }),
  };
  library.catalog.sources = {
    s1: { id: 's1', fileKey: '1', name: '1', importedAt: '', entries: [{ songId: 'a', addedAt: '2026-01-01T00:00:00Z' }, { songId: 'c', addedAt: '' }] },
    s2: { id: 's2', fileKey: '2', name: '2', importedAt: '', entries: [{ songId: 'a', addedAt: '2026-06-01T00:00:00Z' }, { songId: 'b', addedAt: '2026-12-01T00:00:00Z' }] },
  };
  library.user.tags = {
    a: { prop_genre: ['node_rock__indie_rock'] },
    b: { prop_genre: ['node_pop'] },
  };
  library.user.properties.prop_seen = { id: 'prop_seen', name: 'Seen', type: 'boolean' };
  library.user.tags.a!.prop_seen = false;
  return { catalog: library.catalog, user: library.user, now: new Date('2026-12-07T00:00:00Z') };
}

const ids = ['a', 'b', 'c'];
/** One row: every pill must match. */
const run = (...pills: Condition[]) => filterSongs(ids, pills, context());
const genre: FieldRef = { kind: 'property', id: 'prop_genre' };
const energy: FieldRef = { kind: 'feature', key: 'energy' };
const rock: Condition = { field: genre, op: 'anyOf', values: ['node_rock'] };
const pop: Condition = { field: genre, op: 'anyOf', values: ['node_pop'] };

describe('filterSongs (one row of pills)', () => {
  test('no pills keeps everything', () => {
    expect(run()).toEqual(ids);
  });

  test('a tree node includes what is under it', () => {
    expect(run(rock)).toEqual(['a']);
  });

  test('missing values never match, negated or not, unless asked for', () => {
    const notRock: Condition = { ...rock, negate: true };
    expect(run(notRock)).toEqual(['b']);
    expect(run({ field: genre, op: 'empty' })).toEqual(['c']);
    expect(run({ field: genre, op: 'empty', negate: true })).toEqual(['a', 'b']);
    expect(run({ field: energy, op: 'lte', value: 1 })).toEqual(['a', 'b']);
  });

  test('"or untagged" also takes songs with no value, but not when excluded', () => {
    expect(run({ ...rock, orUntagged: true })).toEqual(['a', 'c']);
    expect(run({ ...rock, orUntagged: true, negate: true })).toEqual(['b']);
    expect(run({ field: energy, op: 'gte', value: 0.5, orUntagged: true })).toEqual(['b', 'c']);
  });

  test('every pill in the row must match', () => {
    expect(run(rock, pop)).toEqual([]);
    expect(run({ field: energy, op: 'between', min: 0.5, max: 1 }, pop)).toEqual(['b']);
  });

  test('handles text, artist, source, year, date and boolean fields', () => {
    expect(run({ field: { kind: 'meta', key: 'title' }, op: 'contains', values: ['B'] })).toEqual(['b']);
    expect(run({ field: { kind: 'meta', key: 'artist' }, op: 'anyOf', values: ['artist:y'] })).toEqual(['b']);
    expect(run({ field: { kind: 'meta', key: 'source' }, op: 'anyOf', values: ['s2'] })).toEqual(['a', 'b']);
    expect(run({ field: { kind: 'meta', key: 'year' }, op: 'gte', value: 2000 })).toEqual(['b']);
    expect(run({ field: { kind: 'meta', key: 'addedAt' }, op: 'before', date: '2026-03-01' })).toEqual(['a']);
    expect(run({ field: { kind: 'meta', key: 'addedAt' }, op: 'inLastDays', days: 30 })).toEqual(['b']);
    expect(run({ field: { kind: 'property', id: 'prop_seen' }, op: 'equals', value: false })).toEqual(['a']);
    expect(run({ field: { kind: 'feature', key: 'mode' }, op: 'anyOf', values: [1] })).toEqual(['a', 'b']);
  });

  test('a mood range uses the score, and a song with no score never matches', () => {
    const scores: Record<string, number | null> = { a: 0.9, b: 0.4, c: null };
    const scored = { ...context(), moodScore: (_mood: string, songId: string) => scores[songId] ?? null };
    const mood: FieldRef = { kind: 'mood', id: 'mood_chill' };
    expect(filterSongs(ids, [{ field: mood, op: 'gte', value: 0.7 }], scored)).toEqual(['a']);
    expect(filterSongs(ids, [{ field: mood, op: 'between', min: 0.3, max: 0.5 }], scored)).toEqual(['b']);
    expect(filterSongs(ids, [{ field: mood, op: 'empty' }], scored)).toEqual(['c']);
  });

  test('a broken pill leaves nothing, even beside a good one', () => {
    expect(run(pop, { field: genre, op: 'anyOf', values: ['deleted'] })).toEqual([]);
    expect(run({ field: { kind: 'property', id: 'gone' }, op: 'empty' })).toEqual([]);
    expect(run({ field: { kind: 'meta', key: 'source' }, op: 'anyOf', values: ['gone'] })).toEqual([]);
  });
});

describe('matchRules (a playlist: rows are OR, pills inside a row are AND)', () => {
  const broken: Condition = { field: genre, op: 'anyOf', values: ['deleted'] };
  const rules = (...rows: Condition[][]) => matchRules(ids, rows, context());

  test('a song matching any row is in', () => {
    expect(rules([rock], [pop])).toEqual(['a', 'b']);
  });

  test('a song must match every pill of a row', () => {
    expect(rules([rock, { field: energy, op: 'gte', value: 0.5 }])).toEqual([]);
    expect(rules([pop, { field: energy, op: 'gte', value: 0.5 }])).toEqual(['b']);
  });

  test('a row with no pills, or no rows at all, matches nothing', () => {
    expect(rules()).toEqual([]);
    expect(rules([])).toEqual([]);
    expect(rules([], [rock])).toEqual(['a']);
  });

  test('a broken pill stops only its own row', () => {
    expect(rules([pop, broken], [rock])).toEqual(['a']);
    expect(rules([broken])).toEqual([]);
  });

  test('counts the rows that need fixing', () => {
    expect(brokenRows([[pop, broken], [rock], [broken]], context())).toBe(2);
    expect(brokenRows([], context())).toBe(0);
  });
});
