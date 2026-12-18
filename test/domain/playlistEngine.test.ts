import { describe, expect, test } from 'vitest';
import { emptyLibrary } from '../../src/domain/migrate';
import { evaluatePlaylist, orderProblem } from '../../src/domain/playlistEngine';
import type { MatchContext } from '../../src/domain/conditions';
import type { AudioFeatures, Condition, SmartPlaylist, Song } from '../../src/domain/types';

const features = (energy: number): AudioFeatures => ({
  danceability: 0.5, energy, valence: 0.5, speechiness: 0, acousticness: 0, instrumentalness: 0,
  liveness: 0, tempo: 100, loudness: -8, key: 0, mode: 1, timeSignature: 4,
});
const song = (id: string, title: string, over: Partial<Song> = {}): Song => ({
  id, isrc: 'USAAA0000001', title, artistIds: ['artist:zed'], album: '', releaseDate: '2000', durationMs: 1000,
  features: features(0.5), ...over,
});

function context(): MatchContext {
  const library = emptyLibrary();
  library.catalog.artists = { 'artist:zed': { id: 'artist:zed', name: 'Zed' }, 'artist:abe': { id: 'artist:abe', name: 'Abe' } };
  library.catalog.songs = {
    a: song('a', 'Apple', { features: features(0.2), releaseDate: '1990' }),
    b: song('b', 'banana', { features: features(0.9), artistIds: ['artist:abe'], releaseDate: '2010' }),
    c: song('c', 'Cherry', { features: null, releaseDate: '' }),
    d: song('d', 'Date', { features: features(0.6) }),
  };
  library.catalog.sources = {
    s: {
      id: 's', fileKey: 's', name: 'S', importedAt: '',
      entries: [
        { songId: 'a', addedAt: '2026-01-01T00:00:00Z' },
        { songId: 'b', addedAt: '2026-03-01T00:00:00Z' },
        { songId: 'c', addedAt: '2026-02-01T00:00:00Z' },
        { songId: 'd', addedAt: '2026-04-01T00:00:00Z' },
      ],
    },
  };
  return { catalog: library.catalog, user: library.user, now: new Date('2026-12-01T00:00:00Z') };
}

const energyAtLeast = (value: number): Condition => ({ field: { kind: 'feature', key: 'energy' }, op: 'gte', value });
const playlist = (over: Partial<SmartPlaylist> = {}): SmartPlaylist => ({
  id: 'pl', name: 'P', description: '', rules: [[energyAtLeast(0.5)]], include: [], exclude: [],
  order: { mode: 'sort', by: { kind: 'meta', key: 'title' }, dir: 'asc' }, ...over,
});

describe('evaluatePlaylist', () => {
  test('applies the rules, then the order', () => {
    expect(evaluatePlaylist(playlist(), context())).toEqual(['b', 'd']);
  });

  test('removes excluded songs, then adds included ones', () => {
    expect(evaluatePlaylist(playlist({ exclude: ['b'], include: ['a'] }), context())).toEqual(['a', 'd']);
  });

  test('an included song that is not in the catalog is ignored', () => {
    expect(evaluatePlaylist(playlist({ include: ['gone'] }), context())).toEqual(['b', 'd']);
  });

  test('a song both matching and included appears once', () => {
    expect(evaluatePlaylist(playlist({ include: ['b'] }), context())).toEqual(['b', 'd']);
  });

  test('a playlist with no rules holds only its included songs', () => {
    expect(evaluatePlaylist(playlist({ rules: [], include: ['c'] }), context())).toEqual(['c']);
  });

  test('sorts by a field in either direction, ignoring case', () => {
    const by = { kind: 'meta', key: 'title' } as const;
    const all = playlist({ rules: [[]], include: ['a', 'b', 'c', 'd'] });
    expect(evaluatePlaylist({ ...all, order: { mode: 'sort', by, dir: 'asc' } }, context())).toEqual(['a', 'b', 'c', 'd']);
    expect(evaluatePlaylist({ ...all, order: { mode: 'sort', by, dir: 'desc' } }, context())).toEqual(['d', 'c', 'b', 'a']);
  });

  test('songs without the sort value go last, in either direction', () => {
    const all = playlist({ rules: [], include: ['a', 'b', 'c', 'd'] });
    const by = { kind: 'feature', key: 'energy' } as const;
    expect(evaluatePlaylist({ ...all, order: { mode: 'sort', by, dir: 'asc' } }, context())).toEqual(['a', 'd', 'b', 'c']);
    expect(evaluatePlaylist({ ...all, order: { mode: 'sort', by, dir: 'desc' } }, context())).toEqual(['b', 'd', 'a', 'c']);
  });

  test('sorts by date added and by the first artist name', () => {
    const all = playlist({ rules: [], include: ['a', 'b', 'c', 'd'] });
    const added = { kind: 'meta', key: 'addedAt' } as const;
    expect(evaluatePlaylist({ ...all, order: { mode: 'sort', by: added, dir: 'desc' } }, context())).toEqual(['d', 'b', 'c', 'a']);
    const artist = { kind: 'meta', key: 'artist' } as const;
    // Abe first, then Zed's songs by title
    expect(evaluatePlaylist({ ...all, order: { mode: 'sort', by: artist, dir: 'asc' } }, context())).toEqual(['b', 'a', 'c', 'd']);
  });

  test('sorts by a mood score', () => {
    const scores: Record<string, number | null> = { a: 0.1, b: 0.9, c: null, d: 0.5 };
    const scored = { ...context(), moodScore: (_m: string, id: string) => scores[id] ?? null };
    const all = playlist({ rules: [], include: ['a', 'b', 'c', 'd'], order: { mode: 'sort', by: { kind: 'mood', id: 'm' }, dir: 'desc' } });
    expect(evaluatePlaylist(all, scored)).toEqual(['b', 'd', 'a', 'c']);
  });

  describe('smooth order', () => {
    const withMeasure = (weights: Record<string, number>) => {
      const ctx = context();
      ctx.user.similarityMeasures = { m: { id: 'm', name: 'M', weights } };
      return ctx;
    };
    const smoothAll = playlist({ rules: [], include: ['a', 'b', 'c', 'd'], order: { mode: 'smooth', measureId: 'm' } });

    test('follows the measure, with songs that lack a value at the end', () => {
      const order = evaluatePlaylist(smoothAll, withMeasure({ energy: 1 }));
      // energies: a 0.2, d 0.6, b 0.9, and c has no features
      expect(order.slice(0, 3)).toSatisfy((got: string[]) => got.join() === 'a,d,b' || got.join() === 'b,d,a');
      expect(order[3]).toBe('c');
    });

    test('falls back to newest first when the measure is gone', () => {
      expect(evaluatePlaylist(smoothAll, context())).toEqual(['d', 'b', 'c', 'a']);
      expect(orderProblem(smoothAll, context().user)).toBe('missing measure');
    });

    test('falls back to newest first when the measure uses no feature', () => {
      const ctx = withMeasure({});
      expect(evaluatePlaylist(smoothAll, ctx)).toEqual(['d', 'b', 'c', 'a']);
      expect(orderProblem(smoothAll, ctx.user)).toBe('no features');
    });

    test('has no problem for a sorted playlist or a working measure', () => {
      expect(orderProblem(playlist(), context().user)).toBeNull();
      expect(orderProblem(smoothAll, withMeasure({ energy: 1 }).user)).toBeNull();
    });

    test('works the order out again when the weights or the song data change', () => {
      const ctx = withMeasure({ energy: 1 });
      const first = evaluatePlaylist(smoothAll, ctx);
      expect(evaluatePlaylist(smoothAll, ctx)).toEqual(first);
      // b's energy drops from 0.9 to 0.1, so the line becomes b, a, d (or the reverse)
      const changed = { ...ctx, catalog: { ...ctx.catalog, songs: { ...ctx.catalog.songs, b: song('b', 'banana', { features: features(0.1) }) } } };
      expect(evaluatePlaylist(smoothAll, changed).slice(0, 3)).toSatisfy((got: string[]) => got.join() === 'b,a,d' || got.join() === 'd,a,b');
      // with only the year weighed, the energies no longer matter: 1990 a, 2000 d, 2000 b
      changed.user = { ...changed.user, similarityMeasures: { m: { id: 'm', name: 'M', weights: { year: 1 } } } };
      expect(evaluatePlaylist(smoothAll, changed)).not.toEqual(evaluatePlaylist(smoothAll, withMeasure({ energy: 1 })));
    });
  });
});
