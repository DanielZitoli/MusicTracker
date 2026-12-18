import { describe, expect, test } from 'vitest';
import { makeMetric, similarity, songDistance } from '../../src/domain/metric';
import type { AudioFeatures, MetricFeature, Song } from '../../src/domain/types';

const features = (over: Partial<AudioFeatures> = {}): AudioFeatures => ({
  danceability: 0.5, energy: 0.5, valence: 0.5, speechiness: 0.1, acousticness: 0.1, instrumentalness: 0,
  liveness: 0.1, tempo: 120, loudness: -8, key: 0, mode: 1, timeSignature: 4, ...over,
});

const song = (over: Partial<Song> & { f?: Partial<AudioFeatures> | null } = {}): Song => {
  const { f, ...rest } = over;
  return {
    id: 's', isrc: 'USAAA0000001', title: 'X', artistIds: [], album: '', releaseDate: '2000-05-01', durationMs: 180000,
    features: f === null ? null : features(f), ...rest,
  };
};

const gap = (feature: MetricFeature, a: Partial<AudioFeatures>, b: Partial<AudioFeatures>) =>
  songDistance(song({ f: a }), song({ f: b }), { [feature]: 1 });

describe('songDistance', () => {
  test('0..1 scores use the absolute gap', () => {
    expect(gap('energy', { energy: 0.2 }, { energy: 0.7 })).toBeCloseTo(0.5, 10);
  });

  test('combines features like the mood distance: weighted root of mean squares', () => {
    const d = songDistance(song({ f: { energy: 0.8, valence: 0.4 } }), song({ f: { energy: 1, valence: 1 } }), { energy: 1, valence: 3 });
    expect(d).toBeCloseTo(Math.sqrt(0.28), 10);
  });

  test('loudness gaps are over 40 dB and capped at 1', () => {
    expect(gap('loudness', { loudness: -10 }, { loudness: -30 })).toBeCloseTo(0.5, 10);
    expect(gap('loudness', { loudness: -5 }, { loudness: -60 })).toBe(1);
  });

  test('tempo is a log-scale gap where half and double time are close', () => {
    expect(gap('tempo', { tempo: 120 }, { tempo: 120 })).toBe(0);
    expect(gap('tempo', { tempo: 60 }, { tempo: 120 })).toBeCloseTo(0, 10);
    expect(gap('tempo', { tempo: 80 }, { tempo: 160 })).toBeCloseTo(0, 10);
    // a ratio of sqrt(2) is as far from a doubling as it can be
    expect(gap('tempo', { tempo: 100 }, { tempo: 100 * Math.SQRT2 })).toBeCloseTo(1, 10);
    expect(gap('tempo', { tempo: 100 }, { tempo: 120 })).toBeGreaterThan(gap('tempo', { tempo: 100 }, { tempo: 110 })!);
  });

  test('key counts steps around the circle of fifths, over 6', () => {
    expect(gap('key', { key: 0 }, { key: 7 })).toBeCloseTo(1 / 6, 10); // C and G
    expect(gap('key', { key: 0 }, { key: 5 })).toBeCloseTo(1 / 6, 10); // C and F
    expect(gap('key', { key: 0 }, { key: 6 })).toBe(1); // C and F#
    expect(gap('key', { key: 3 }, { key: 3 })).toBe(0);
  });

  test('a minor key sits at its relative major', () => {
    expect(gap('key', { key: 9, mode: 0 }, { key: 0, mode: 1 })).toBe(0); // A minor and C major
    expect(gap('key', { key: 9, mode: 0 }, { key: 0, mode: 0 })).toBeCloseTo(3 / 6, 10); // A minor and C minor
  });

  test('mode and time signature are equal or not', () => {
    expect(gap('mode', { mode: 1 }, { mode: 0 })).toBe(1);
    expect(gap('mode', { mode: 1 }, { mode: 1 })).toBe(0);
    expect(gap('timeSignature', { timeSignature: 3 }, { timeSignature: 4 })).toBe(1);
  });

  test('year is over 30 years and duration over 5 minutes, both capped', () => {
    const w = { year: 1 };
    expect(songDistance(song({ releaseDate: '2000' }), song({ releaseDate: '2015-06-01' }), w)).toBeCloseTo(0.5, 10);
    expect(songDistance(song({ releaseDate: '1950' }), song({ releaseDate: '2020' }), w)).toBe(1);
    const d = { durationMs: 1 };
    expect(songDistance(song({ durationMs: 60000 }), song({ durationMs: 210000 }), d)).toBeCloseTo(0.5, 10);
    expect(songDistance(song({ durationMs: 10000 }), song({ durationMs: 900000 }), d)).toBe(1);
  });

  test('year and duration work for songs with no audio features', () => {
    expect(songDistance(song({ f: null, releaseDate: '2000' }), song({ f: null, releaseDate: '2003' }), { year: 1 })).toBeCloseTo(0.1, 10);
  });

  test('is null when a weighted value is missing on either side, or nothing is weighted', () => {
    expect(songDistance(song({ f: null }), song(), { energy: 1 })).toBeNull();
    expect(songDistance(song(), song({ f: null }), { energy: 1 })).toBeNull();
    expect(songDistance(song({ releaseDate: '' }), song(), { year: 1 })).toBeNull();
    expect(songDistance(song(), song(), {})).toBeNull();
  });

  test('a key of -1 (none found) counts as missing', () => {
    expect(gap('key', { key: -1 }, { key: 2 })).toBeNull();
  });

  test('ignores a feature that has no weight, and is symmetric', () => {
    const a = song({ f: { energy: 0.1, valence: 0 } });
    const b = song({ f: { energy: 0.9, valence: 1 } });
    expect(songDistance(a, b, { energy: 2 })).toBeCloseTo(0.8, 10);
    expect(songDistance(b, a, { energy: 2, valence: 1 })).toBe(songDistance(a, b, { energy: 2, valence: 1 }));
  });
});

describe('similarity', () => {
  test('is 1 minus the distance, or null', () => {
    expect(similarity(song({ f: { energy: 0.2 } }), song({ f: { energy: 0.7 } }), { energy: 1 })).toBeCloseTo(0.5, 10);
    expect(similarity(song({ f: null }), song(), { energy: 1 })).toBeNull();
  });
});

describe('makeMetric', () => {
  test('returns null when nothing is weighted, and prepares songs once for many comparisons', () => {
    expect(makeMetric({})).toBeNull();
    const metric = makeMetric({ energy: 1, tempo: 1 })!;
    const a = metric.prepare(song({ f: { energy: 0.2, tempo: 100 } }))!;
    const b = metric.prepare(song({ f: { energy: 0.6, tempo: 100 } }))!;
    expect(metric.between(a, b)).toBeCloseTo(Math.sqrt(0.16 / 2), 10);
    expect(metric.prepare(song({ f: null }))).toBeNull();
  });

  test('weights with zero or negative values are ignored', () => {
    expect(makeMetric({ energy: 0 })).toBeNull();
  });
});
