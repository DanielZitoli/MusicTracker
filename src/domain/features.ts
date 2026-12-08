import type { FeatureKey, MoodFeature } from './types';

export interface FeatureInfo {
  label: string;
  /** unit: 0..1 score. number: other scale. category: whole-number code. */
  kind: 'unit' | 'number' | 'category';
}

export const FEATURES: Record<FeatureKey, FeatureInfo> = {
  energy: { label: 'Energy', kind: 'unit' },
  valence: { label: 'Valence', kind: 'unit' },
  danceability: { label: 'Danceability', kind: 'unit' },
  acousticness: { label: 'Acousticness', kind: 'unit' },
  instrumentalness: { label: 'Instrumentalness', kind: 'unit' },
  speechiness: { label: 'Speechiness', kind: 'unit' },
  liveness: { label: 'Liveness', kind: 'unit' },
  tempo: { label: 'Tempo', kind: 'number' },
  loudness: { label: 'Loudness', kind: 'number' },
  key: { label: 'Key', kind: 'category' },
  mode: { label: 'Mode', kind: 'category' },
  timeSignature: { label: 'Time Signature', kind: 'category' },
};

export const FEATURE_KEYS = Object.keys(FEATURES) as FeatureKey[];

/** The ones offered as table columns and filters. The rest are still imported and kept. */
export const SHOWN_FEATURES: readonly FeatureKey[] = ['energy', 'valence', 'danceability', 'tempo', 'key', 'mode'];

/** Only features with two meaningful extremes. */
export const MOOD_FEATURES: readonly MoodFeature[] = [
  'energy',
  'valence',
  'danceability',
  'acousticness',
  'instrumentalness',
  'speechiness',
  'liveness',
  'mode',
];
