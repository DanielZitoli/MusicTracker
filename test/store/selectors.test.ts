import { describe, expect, test } from 'vitest';
import type { RootState } from '../../src/app/store';
import { emptyLibrary } from '../../src/domain/migrate';
import { setFeatureState } from '../../src/domain/moods';
import type { Song } from '../../src/domain/types';
import { selectMoodScores } from '../../src/store/selectors';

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
