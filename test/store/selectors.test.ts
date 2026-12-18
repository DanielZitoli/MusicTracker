import { describe, expect, test } from 'vitest';
import type { RootState } from '../../src/app/store';
import { emptyLibrary } from '../../src/domain/migrate';
import { setFeatureState } from '../../src/domain/moods';
import type { Song } from '../../src/domain/types';
import { createPlaylist, setRow } from '../../src/domain/playlists';
import { selectMoodScores, selectPlaylistResults } from '../../src/store/selectors';

const song = (id: string, energy: number | null): Song => ({
  id,
  isrc: 'USAAA0000001',
  title: id,
  artistIds: [],
  album: '',
  releaseDate: '',
  durationMs: 1000,
  features:
    energy === null
      ? null
      : {
          danceability: 0.5, energy, valence: 0.5, speechiness: 0, acousticness: 0, instrumentalness: 0,
          liveness: 0, tempo: 100, loudness: -8, key: 0, mode: 1, timeSignature: 4,
        },
});

const state = (songs: Song[], user = emptyLibrary().user) =>
  ({ catalog: { songs: Object.fromEntries(songs.map((s) => [s.id, s])), artists: {}, sources: {} }, user }) as unknown as RootState;

describe('selectMoodScores', () => {
  test('scores every song for every mood, with null when unknown', () => {
    const scores = selectMoodScores(state([song('a', 0), song('b', 1), song('c', null)]));
    expect(scores.mood_hype?.get('a')).toBeLessThan(scores.mood_hype!.get('b')!);
    expect(scores.mood_chill?.get('c')).toBeNull();
    expect(scores.mood_hype?.size).toBe(3);
  });

  test('gives the same result until the songs or a mood change', () => {
    const first = state([song('a', 0)]);
    const result = selectMoodScores(first);
    expect(selectMoodScores({ ...first })).toBe(result);
    const edited = { ...first, user: setFeatureState(first.user, 'mood_hype', 'mode', 'high') };
    expect(selectMoodScores(edited)).not.toBe(result);
  });

  test('a mood with every feature Off scores null for every song', () => {
    const user = emptyLibrary().user;
    user.moods.mood_blank = { id: 'mood_blank', name: 'Blank', target: {}, weights: {} };
    expect(selectMoodScores(state([song('a', 0.5)], user)).mood_blank?.get('a')).toBeNull();
  });

  test('scores 5,000 songs for 20 moods without noticeable delay', () => {
    const user = emptyLibrary().user;
    for (let i = 0; i < 20; i++) {
      user.moods[`mood_${i}`] = { id: `mood_${i}`, name: `M${i}`, target: { energy: 1, mode: 0 }, weights: { energy: 2, mode: 1 } };
    }
    const songs = Array.from({ length: 5000 }, (_, i) => song(`s${i}`, (i % 100) / 100));
    const started = performance.now();
    const scores = selectMoodScores(state(songs, user));
    expect((performance.now() - started) / 1000).toBeLessThan(2);
    expect(scores.mood_0?.size).toBe(5000);
  });
});

describe('selectPlaylistResults', () => {
  const withPlaylist = () => {
    const { user, id } = createPlaylist(emptyLibrary().user);
    const energy = { field: { kind: 'feature', key: 'energy' }, op: 'gte', value: 0.5 } as const;
    return { id, user: setRow(user, id, 0, [energy]) };
  };

  test('gives each playlist its songs in order, and the songs its rules pick alone', () => {
    const { user, id } = withPlaylist();
    user.playlists[id]!.include = ['low'];
    const results = selectPlaylistResults(state([song('low', 0.1), song('high', 0.9), song('none', null)], user));
    expect(results[id]?.songIds.sort()).toEqual(['high', 'low']);
    expect([...results[id]!.byRules]).toEqual(['high']);
    expect(results[id]?.brokenRows).toBe(0);
  });

  test('counts a row with a pill that points at something deleted', () => {
    const { user, id } = withPlaylist();
    user.playlists[id]!.rules.push([{ field: { kind: 'mood', id: 'mood_gone' }, op: 'gte', value: 0.5 }]);
    expect(selectPlaylistResults(state([song('high', 0.9)], user))[id]?.brokenRows).toBe(1);
  });

  test('puts a smooth playlist in the measure\'s order, and says when the measure cannot be used', () => {
    const { user, id } = withPlaylist();
    user.playlists[id]!.order = { mode: 'smooth', measureId: 'sim_smooth_flow' };
    user.similarityMeasures = { sim_smooth_flow: { id: 'sim_smooth_flow', name: 'Flow', weights: { energy: 1 } } };
    const songs = [song('a', 0.9), song('b', 0.6), song('c', 0.7), song('d', 0.95)];
    const ok = selectPlaylistResults(state(songs, user))[id];
    expect(ok?.orderProblem).toBeNull();
    expect(ok?.songIds.join()).toSatisfy((got: string) => got === 'b,c,a,d' || got === 'd,a,c,b');
    user.similarityMeasures = {};
    const gone = selectPlaylistResults(state(songs, user))[id];
    expect(gone?.orderProblem).toBe('missing measure');
    expect(gone?.songIds).toHaveLength(4);
  });

  test('gives the same result until something it depends on changes', () => {
    const { user, id } = withPlaylist();
    const first = state([song('high', 0.9)], user);
    const result = selectPlaylistResults(first);
    expect(selectPlaylistResults({ ...first })).toBe(result);
    expect(selectPlaylistResults({ ...first, user: setRow(user, id, 0, []) })).not.toBe(result);
  });

  test('works out 20 playlists over 5,000 songs without noticeable delay', () => {
    let { user } = withPlaylist();
    for (let i = 0; i < 19; i++) user = createPlaylist(user).user;
    for (const playlist of Object.values(user.playlists)) {
      playlist.rules = [[{ field: { kind: 'feature', key: 'energy' }, op: 'gte', value: 0.5 }]];
    }
    const songs = Array.from({ length: 5000 }, (_, i) => song(`s${i}`, (i % 100) / 100));
    const started = performance.now();
    const results = selectPlaylistResults(state(songs, user));
    expect((performance.now() - started) / 1000).toBeLessThan(2);
    expect(Object.keys(results)).toHaveLength(20);
  });
});
