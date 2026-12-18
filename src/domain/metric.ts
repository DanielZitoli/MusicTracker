// The distance between two real songs under a set of weights (moods compare a song with a target in distance.ts).
// Each feature's difference is 0..1 against a fixed scale, as in docs/SPEC.md §4 "Distance".
import type { MetricFeature, Song, Weights } from './types';

type Gap = (a: number, b: number) => number;

const capped = (span: number): Gap => (a, b) => Math.min(1, Math.abs(a - b) / span);
const equal: Gap = (a, b) => (a === b ? 0 : 1);
const absolute: Gap = (a, b) => Math.abs(a - b);

/** Gap between two positions on a circle of 12, as steps over 6. */
const circle: Gap = (a, b) => {
  const steps = Math.abs(a - b) % 12;
  return Math.min(steps, 12 - steps) / 6;
};

/** Values are log2(tempo): a whole number of octaves (half or double time) is no gap at all. */
const tempoGap: Gap = (a, b) => {
  const fraction = Math.abs(a - b) % 1;
  return 2 * Math.min(fraction, 1 - fraction);
};

const GAPS: Record<MetricFeature, Gap> = {
  energy: absolute,
  valence: absolute,
  danceability: absolute,
  acousticness: absolute,
  instrumentalness: absolute,
  speechiness: absolute,
  liveness: absolute,
  tempo: tempoGap,
  loudness: capped(40),
  key: circle,
  mode: equal,
  timeSignature: equal,
  year: capped(30),
  durationMs: capped(5 * 60 * 1000),
};

/** A song's value for a feature, in the form its gap compares, or undefined when it has none. */
function valueOf(song: Song, feature: MetricFeature): number | undefined {
  if (feature === 'year') return song.releaseDate ? Number(song.releaseDate.slice(0, 4)) || undefined : undefined;
  if (feature === 'durationMs') return song.durationMs;
  const f = song.features;
  if (!f) return undefined;
  switch (feature) {
    case 'tempo':
      return f.tempo > 0 ? Math.log2(f.tempo) : undefined;
    case 'key': {
      if (f.key < 0) return undefined;
      // A minor key sits at its relative major (three semitones up), then position on the circle of fifths.
      const major = f.mode === 0 ? (f.key + 3) % 12 : f.key;
      return (major * 7) % 12;
    }
    default:
      return f[feature];
  }
}

export interface Metric {
  /** A song's values for the weighted features, or null when it lacks one. Do this once per song. */
  prepare(song: Song): Float64Array | null;
  /** 0..1 between two prepared songs. */
  between(a: Float64Array, b: Float64Array): number;
}

/** Null when no feature has a positive weight. */
export function makeMetric(weights: Weights): Metric | null {
  const used = (Object.entries(weights) as [MetricFeature, number][]).filter(([, weight]) => weight > 0);
  if (used.length === 0) return null;
  const features = used.map(([feature]) => feature);
  const gaps = features.map((feature) => GAPS[feature]);
  const w = Float64Array.from(used.map(([, weight]) => weight));
  const total = w.reduce((sum, weight) => sum + weight, 0);

  return {
    prepare(song) {
      const values = new Float64Array(features.length);
      for (let i = 0; i < features.length; i++) {
        const value = valueOf(song, features[i] as MetricFeature);
        if (value === undefined) return null;
        values[i] = value;
      }
      return values;
    },
    between(a, b) {
      let sum = 0;
      for (let i = 0; i < w.length; i++) {
        const d = (gaps[i] as Gap)(a[i] as number, b[i] as number);
        sum += (w[i] as number) * d * d;
      }
      return Math.sqrt(sum / total);
    },
  };
}

/** Weighted distance between two songs, 0..1. Null if either lacks a weighted value, or nothing is weighted. */
export function songDistance(a: Song, b: Song, weights: Weights): number | null {
  const metric = makeMetric(weights);
  if (!metric) return null;
  const x = metric.prepare(a);
  const y = metric.prepare(b);
  return x && y ? metric.between(x, y) : null;
}

/** 1 minus the distance, so 1 is identical. */
export function similarity(a: Song, b: Song, weights: Weights): number | null {
  const d = songDistance(a, b, weights);
  return d === null ? null : 1 - d;
}
