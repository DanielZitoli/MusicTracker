import type { MoodDef, MoodFeature, Song } from './types';

export type FeatureValues = Partial<Record<MoodFeature, number>>;
export type MoodWeights = Partial<Record<MoodFeature, number>>;

/**
 * Weighted distance, 0..1: sqrt( Σ w·d² / Σ w ), where each feature's difference d is the gap between two 0..1 values.
 * Null if either side lacks a weighted feature, or nothing is weighted.
 * (Milestone 8 adds the other features' differences: tempo, key, loudness and so on.)
 */
export function distance(a: FeatureValues, b: FeatureValues, weights: MoodWeights): number | null {
  let weighted = 0;
  let total = 0;
  for (const [feature, weight] of Object.entries(weights) as [MoodFeature, number][]) {
    const x = a[feature];
    const y = b[feature];
    if (x === undefined || y === undefined) return null;
    weighted += weight * (x - y) ** 2;
    total += weight;
  }
  return total > 0 ? Math.sqrt(weighted / total) : null;
}

/** 1 minus the distance between a song and the mood's target. Null when the song has no features or the mood uses none. */
export function scoreMood(mood: MoodDef, song: Song): number | null {
  if (!song.features) return null;
  const d = distance(song.features, mood.target, mood.weights);
  return d === null ? null : 1 - d;
}
