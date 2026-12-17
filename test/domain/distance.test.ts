import { describe, expect, test } from 'vitest';
import { distance, scoreMood } from '../../src/domain/distance';
import type { AudioFeatures, MoodDef, Song } from '../../src/domain/types';

const features = (over: Partial<AudioFeatures> = {}): AudioFeatures => ({
  danceability: 0.5,
  energy: 0.5,
  valence: 0.5,
  speechiness: 0.1,
  acousticness: 0.1,
  instrumentalness: 0,
  liveness: 0.1,
  tempo: 120,
  loudness: -8,
  key: 0,
  mode: 1,
  timeSignature: 4,
  ...over,
});

const song = (f: AudioFeatures | null): Song => ({
  id: 'spotify:track:x',
  isrc: 'USAAA0000001',
  title: 'X',
  artistIds: [],
  album: '',
  releaseDate: '',
  durationMs: 1000,
  features: f,
});

const mood = (target: MoodDef['target'], weights: MoodDef['weights']): MoodDef => ({
  id: 'mood_t',
  name: 'T',
  target,
  weights,
});

describe('distance', () => {
  test('is the weighted root of the mean squared gaps', () => {
    // gaps 0.2 (weight 1) and 0.6 (weight 3): sqrt((0.04 + 3 * 0.36) / 4) = sqrt(0.28)
    const d = distance({ energy: 0.8, valence: 0.4 }, { energy: 1, valence: 1 }, { energy: 1, valence: 3 });
    expect(d).toBeCloseTo(Math.sqrt(0.28), 10);
  });

  test('is 0 for identical values and 1 for opposite ends', () => {
    expect(distance({ energy: 0.3 }, { energy: 0.3 }, { energy: 2 })).toBe(0);
    expect(distance({ energy: 0 }, { energy: 1 }, { energy: 2 })).toBe(1);
  });

  test('is null when a weighted feature is missing on either side, or nothing is weighted', () => {
    expect(distance({ energy: 0.5 }, { energy: 1, valence: 1 }, { energy: 1, valence: 1 })).toBeNull();
    expect(distance({ energy: 0.5, valence: 0 }, { energy: 1 }, { energy: 1, valence: 1 })).toBeNull();
    expect(distance({ energy: 0.5 }, { energy: 1 }, {})).toBeNull();
  });

  test('ignores a feature that has no weight', () => {
    expect(distance({ energy: 0.5, valence: 0 }, { energy: 0.5, valence: 1 }, { energy: 1 })).toBe(0);
  });
});

describe('scoreMood', () => {
  test('is 1 minus the distance to the target', () => {
    const chill = mood({ energy: 0, danceability: 0 }, { energy: 1, danceability: 2 });
    // gaps 0.2 and 0.4: sqrt((0.04 + 2 * 0.16) / 3) = sqrt(0.12)
    const score = scoreMood(chill, song(features({ energy: 0.2, danceability: 0.4 })));
    expect(score).toBeCloseTo(1 - Math.sqrt(0.12), 10);
  });

  test('a song at the target scores 1, and the opposite scores 0', () => {
    const hype = mood({ energy: 1 }, { energy: 1 });
    expect(scoreMood(hype, song(features({ energy: 1 })))).toBe(1);
    expect(scoreMood(hype, song(features({ energy: 0 })))).toBe(0);
  });

  test('mode counts as 0 minor and 1 major', () => {
    const major = mood({ mode: 1 }, { mode: 1 });
    expect(scoreMood(major, song(features({ mode: 1 })))).toBe(1);
    expect(scoreMood(major, song(features({ mode: 0 })))).toBe(0);
  });

  test('a stronger weight pulls the score toward that feature', () => {
    const f = features({ energy: 1, danceability: 0 });
    const light = scoreMood(mood({ energy: 1, danceability: 1 }, { energy: 1, danceability: 1 }), song(f))!;
    const heavy = scoreMood(mood({ energy: 1, danceability: 1 }, { energy: 1, danceability: 4 }), song(f))!;
    expect(heavy).toBeLessThan(light);
  });

  test('is null for a song without features', () => {
    expect(scoreMood(mood({ energy: 1 }, { energy: 1 }), song(null))).toBeNull();
  });

  test('is null for a mood with every feature Off', () => {
    expect(scoreMood(mood({}, {}), song(features()))).toBeNull();
  });
});
