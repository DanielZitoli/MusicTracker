import { describe, expect, test } from 'vitest';
import { emptyLibrary, migrate } from '../../src/domain/migrate';
import * as edit from '../../src/domain/measures';
import { EditError } from '../../src/domain/properties';
import { librarySchema } from '../../src/domain/schema';
import type { AudioFeatures, Song, UserData } from '../../src/domain/types';

const user = (): UserData => emptyLibrary().user;
const FLOW = 'sim_smooth_flow';

const song = (id: string, energy: number | null, over: Partial<Song> = {}): Song => ({
  id, isrc: 'USAAA0000001', title: id, artistIds: [], album: '', releaseDate: '2000', durationMs: 1000,
  features: energy === null ? null : ({ energy, valence: 0.5, danceability: 0.5, tempo: 120, key: 0, mode: 1 } as AudioFeatures),
  ...over,
});

describe('starter measure', () => {
  test('a new library has Smooth flow with equal weights on five features', () => {
    expect(user().similarityMeasures[FLOW]).toEqual({
      id: FLOW, name: 'Smooth flow', weights: { energy: 1, valence: 1, danceability: 1, tempo: 1, key: 1 },
    });
  });

  test('an older library without measures gets it, and one that has measures keeps its own', () => {
    const old = (measures: object) => ({ ...emptyLibrary(), schemaVersion: 5, user: { ...user(), similarityMeasures: measures } });
    expect(migrate(old({})).user.similarityMeasures[FLOW]?.name).toBe('Smooth flow');
    const mine = { sim_x: { id: 'sim_x', name: 'Mine', weights: { tempo: 2 } } };
    expect(migrate(old(mine)).user.similarityMeasures).toEqual(mine);
  });

  test('a smooth order with a leftover start song still loads', () => {
    const library = emptyLibrary();
    const input = { ...library, schemaVersion: 5, user: { ...library.user, playlists: { pl: {
      id: 'pl', name: 'P', description: '', rules: [[]], include: [], exclude: [],
      order: { mode: 'smooth', measureId: FLOW, startSongId: 'x' },
    } } } };
    expect(migrate(input).user.playlists.pl?.order).toEqual({ mode: 'smooth', measureId: FLOW });
  });
});

describe('createMeasure', () => {
  test('starts with every feature Off and a free name', () => {
    const first = edit.createMeasure(user());
    expect(first.user.similarityMeasures[first.id]).toMatchObject({ name: 'New measure', weights: {} });
    const second = edit.createMeasure(first.user);
    expect(second.user.similarityMeasures[second.id]?.name).toBe('New measure 2');
  });

  test('does not touch other user data', () => {
    const before = user();
    const { user: after } = edit.createMeasure(before);
    expect(after.moods).toBe(before.moods);
    expect(after.playlists).toBe(before.playlists);
  });
});

describe('renameMeasure', () => {
  test('renames, tidying spaces', () => {
    expect(edit.renameMeasure(user(), FLOW, '  Slow   build ').similarityMeasures[FLOW]?.name).toBe('Slow build');
  });
  test('refuses an empty name or another measure\'s name, in any case', () => {
    const { user: two, id } = edit.createMeasure(user());
    expect(() => edit.renameMeasure(two, id, '')).toThrow(EditError);
    expect(() => edit.renameMeasure(two, id, 'smooth FLOW')).toThrow(EditError);
  });
  test('allows a name a mood or property already uses', () => {
    expect(edit.renameMeasure(user(), FLOW, 'Chill').similarityMeasures[FLOW]?.name).toBe('Chill');
  });
  test('keeping its own name is not a clash', () => {
    const data = user();
    expect(edit.renameMeasure(data, FLOW, 'Smooth flow')).toBe(data);
  });
  test('a measure that is gone is an EditError', () => {
    expect(() => edit.renameMeasure(user(), 'nope', 'X')).toThrow(EditError);
  });
});

describe('setWeight', () => {
  test('turning a feature on starts it at 1, Off removes it', () => {
    const { user: made, id } = edit.createMeasure(user());
    const on = edit.setWeight(made, id, 'tempo', 1);
    expect(on.similarityMeasures[id]?.weights).toEqual({ tempo: 1 });
    expect(edit.setWeight(on, id, 'tempo', null).similarityMeasures[id]?.weights).toEqual({});
  });
  test('fits the weight to whole numbers from 1 to 5', () => {
    const { user: made, id } = edit.createMeasure(user());
    expect(edit.setWeight(made, id, 'year', 9).similarityMeasures[id]?.weights.year).toBe(5);
    expect(edit.setWeight(made, id, 'year', 2.4).similarityMeasures[id]?.weights.year).toBe(2);
    expect(edit.setWeight(made, id, 'year', 0).similarityMeasures[id]?.weights.year).toBe(1);
  });
  test('only the weighable features', () => {
    expect(() => edit.setWeight(user(), FLOW, 'acousticness', 1)).toThrow(EditError);
  });
  test('an unchanged weight returns the same data', () => {
    const data = user();
    expect(edit.setWeight(data, FLOW, 'energy', 1)).toBe(data);
  });
});

describe('deleteMeasure and playlistsUsingMeasure', () => {
  test('removes it and leaves playlists alone', () => {
    const data = user();
    data.playlists.pl = {
      id: 'pl', name: 'P', description: '', rules: [[]], include: [], exclude: [], order: { mode: 'smooth', measureId: FLOW },
    };
    expect(edit.playlistsUsingMeasure(data, FLOW).map((p) => p.name)).toEqual(['P']);
    const next = edit.deleteMeasure(data, FLOW);
    expect(next.similarityMeasures[FLOW]).toBeUndefined();
    expect(next.playlists.pl).toBe(data.playlists.pl);
    expect(edit.playlistsUsingMeasure(next, FLOW).map((p) => p.name)).toEqual(['P']);
  });
});

describe('measureWords', () => {
  test('lists the features in a fixed order with their weights', () => {
    expect(edit.measureWords({ id: 'a', name: 'A', weights: { year: 3, energy: 1, tempo: 2 } })).toBe('Energy · Tempo ×2 · Year ×3');
    expect(edit.measureWords({ id: 'a', name: 'A', weights: {} })).toBe('No features on yet');
  });
});

describe('rankBySimilarity', () => {
  const songs = { a: song('a', 0.5), b: song('b', 0.6), c: song('c', 0.9), d: song('d', null), e: song('e', 0.5) };
  test('puts the closest first, leaves out the picked song, and puts unknown last', () => {
    const { songIds, scores } = edit.rankBySimilarity(songs, Object.keys(songs), 'a', { energy: 1 });
    expect(songIds).toEqual(['e', 'b', 'c', 'd']);
    expect(scores.get('e')).toBe(1);
    expect(scores.get('b')).toBeCloseTo(0.9, 10);
    expect(scores.get('d')).toBeNull();
  });
  test('with nothing weighted, or a picked song without a value, every score is null and order is kept', () => {
    expect(edit.rankBySimilarity(songs, ['b', 'c'], 'a', {}).songIds).toEqual(['b', 'c']);
    expect(edit.rankBySimilarity(songs, ['b', 'c'], 'd', { energy: 1 }).scores.get('b')).toBeNull();
  });
  test('a picked song that is not in the catalog ranks nothing', () => {
    expect(edit.rankBySimilarity(songs, ['b'], 'gone', { energy: 1 }).songIds).toEqual(['b']);
  });
});

test('every edit keeps the library valid', () => {
  const library = emptyLibrary();
  const made = edit.createMeasure(library.user);
  const next = edit.setWeight(edit.renameMeasure(made.user, made.id, 'Mine'), made.id, 'durationMs', 4);
  expect(librarySchema.safeParse({ ...library, user: next }).success).toBe(true);
});
