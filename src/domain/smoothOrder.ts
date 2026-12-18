// Smooth ordering: a short path through the songs, so each is close to the next under a similarity measure.
// Nearest neighbour from a few starting songs, then 2-opt on the best of them. See docs/SPEC.md §4.
import { makeMetric } from './metric';
import type { Song, SongId, Weights } from './types';

/** 2-opt stops after this many distance calculations, so a huge playlist cannot hang the page. */
const IMPROVE_BUDGET = 30_000_000;

/** How many starting songs to try: more for a short playlist, fewer for a very long one. */
const startsFor = (n: number) => (n <= 1000 ? 8 : 3);

/**
 * Deterministic: songs are sorted by ID first, so the same songs and weights give the same order.
 * Songs missing a weighted value go at the end, by ID. With nothing weighted the order is by ID.
 */
export function smoothOrder(songs: readonly Song[], weights: Weights): SongId[] {
  const sorted = [...songs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const metric = makeMetric(weights);
  if (!metric) return sorted.map((song) => song.id);

  const ids: SongId[] = [];
  const values: Float64Array[] = [];
  const unknown: SongId[] = [];
  for (const song of sorted) {
    const prepared = metric.prepare(song);
    if (prepared) {
      ids.push(song.id);
      values.push(prepared);
    } else {
      unknown.push(song.id);
    }
  }
  const n = ids.length;
  if (n <= 2) return [...ids, ...unknown];

  const dist = (a: number, b: number) => metric.between(values[a] as Float64Array, values[b] as Float64Array);

  /** Nearest neighbour from one starting song. */
  function walk(first: number): number[] {
    const path = [first];
    const left = new Uint8Array(n).fill(1);
    left[first] = 0;
    let at = first;
    for (let step = 1; step < n; step++) {
      let best = -1;
      let bestDist = Infinity;
      for (let j = 0; j < n; j++) {
        if (!left[j]) continue;
        const d = dist(at, j);
        if (d < bestDist) {
          bestDist = d;
          best = j;
        }
      }
      path.push(best);
      left[best] = 0;
      at = best;
    }
    return path;
  }

  const lengthOf = (path: number[]) => {
    let total = 0;
    for (let k = 1; k < n; k++) total += dist(path[k - 1] as number, path[k] as number);
    return total;
  };

  let best: number[] | null = null;
  let bestLength = Infinity;
  const starts = Math.min(n, startsFor(n));
  for (let s = 0; s < starts; s++) {
    const path = walk(Math.floor((s * n) / starts));
    const length = lengthOf(path);
    if (length < bestLength) {
      best = path;
      bestLength = length;
    }
  }
  const path = best as number[];

  // 2-opt on an open path: reverse the stretch i..j when that shortens the two edges it changes.
  // edge[k] is the distance from path[k] to path[k + 1].
  const edge = new Float64Array(n - 1);
  for (let k = 0; k < n - 1; k++) edge[k] = dist(path[k] as number, path[k + 1] as number);
  let budget = IMPROVE_BUDGET;
  let improved = true;
  while (improved && budget > 0) {
    improved = false;
    for (let i = 0; i < n - 1 && budget > 0; i++) {
      for (let j = i + 1; j < n && budget > 0; j++) {
        let delta = 0;
        let newLeft = 0;
        let newRight = 0;
        if (i > 0) {
          newLeft = dist(path[i - 1] as number, path[j] as number);
          delta += newLeft - (edge[i - 1] as number);
          budget--;
        }
        if (j < n - 1) {
          newRight = dist(path[i] as number, path[j + 1] as number);
          delta += newRight - (edge[j] as number);
          budget--;
        }
        if (delta < -1e-12) {
          for (let a = i, b = j; a < b; a++, b--) {
            const swap = path[a] as number;
            path[a] = path[b] as number;
            path[b] = swap;
          }
          // The edges inside the stretch run the other way round now.
          for (let a = i, b = j - 1; a < b; a++, b--) {
            const swap = edge[a] as number;
            edge[a] = edge[b] as number;
            edge[b] = swap;
          }
          if (i > 0) edge[i - 1] = newLeft;
          if (j < n - 1) edge[j] = newRight;
          improved = true;
        }
      }
    }
  }
  return [...path.map((k) => ids[k] as SongId), ...unknown];
}
