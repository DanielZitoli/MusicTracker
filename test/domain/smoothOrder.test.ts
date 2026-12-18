import { describe, expect, test } from 'vitest';
import { makeMetric } from '../../src/domain/metric';
import { smoothOrder } from '../../src/domain/smoothOrder';
import type { AudioFeatures, Song } from '../../src/domain/types';

const song = (id: string, energy: number | null, valence = 0.5): Song => ({
  id, isrc: 'USAAA0000001', title: id, artistIds: [], album: '', releaseDate: '2000', durationMs: 1000,
  features: energy === null ? null : ({ energy, valence } as AudioFeatures),
});

const W = { energy: 1 };

/** Total distance along the order. */
function length(songs: Song[], order: string[], weights = W) {
  const metric = makeMetric(weights)!;
  const byId = new Map(songs.map((s) => [s.id, metric.prepare(s)!]));
  let total = 0;
  for (let i = 1; i < order.length; i++) total += metric.between(byId.get(order[i - 1]!)!, byId.get(order[i]!)!);
  return total;
}

// A small seeded generator, so the "random" songs are the same every run.
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe('smoothOrder', () => {
  test('puts songs on one scale in a line, whichever way round', () => {
    const songs = [song('c', 0.5), song('a', 0.9), song('e', 0.1), song('b', 0.7), song('d', 0.3)];
    const order = smoothOrder(songs, W);
    expect(order).toHaveLength(5);
    const ascending = ['e', 'd', 'c', 'b', 'a'];
    expect(order.join()).toSatisfy((got: string) => got === ascending.join() || got === [...ascending].reverse().join());
  });

  test('gives the same order whatever order the songs arrive in', () => {
    const rand = seeded(7);
    const songs = Array.from({ length: 40 }, (_, i) => song(`s${String(i).padStart(2, '0')}`, rand(), rand()));
    const weights = { energy: 1, valence: 2 };
    expect(smoothOrder([...songs].reverse(), weights)).toEqual(smoothOrder(songs, weights));
    expect(smoothOrder(songs, weights)).toEqual(smoothOrder(songs, weights));
  });

  test('uses every song exactly once', () => {
    const rand = seeded(3);
    const songs = Array.from({ length: 100 }, (_, i) => song(`s${i}`, rand(), rand()));
    const order = smoothOrder(songs, { energy: 1, valence: 1 });
    expect([...order].sort()).toEqual(songs.map((s) => s.id).sort());
  });

  test('puts songs with a missing weighted value at the end, by id', () => {
    const songs = [song('z', null), song('a', 0.2), song('m', null), song('b', 0.3)];
    const order = smoothOrder(songs, W);
    expect(order.slice(2)).toEqual(['m', 'z']);
    expect(order.slice(0, 2).sort()).toEqual(['a', 'b']);
  });

  test('handles no songs, one song, two songs, and nothing weighted', () => {
    expect(smoothOrder([], W)).toEqual([]);
    expect(smoothOrder([song('a', 0.1)], W)).toEqual(['a']);
    expect(smoothOrder([song('b', 0.1), song('a', 0.9)], W)).toEqual(['a', 'b']);
    expect(smoothOrder([song('b', 0.1), song('a', 0.9)], {})).toEqual(['a', 'b']);
  });

  test('is close to the best possible path on one scale, where the best is sorted', () => {
    const rand = seeded(11);
    const songs = Array.from({ length: 80 }, (_, i) => song(`s${String(i).padStart(2, '0')}`, rand()));
    const sorted = [...songs].sort((a, b) => a.features!.energy - b.features!.energy).map((s) => s.id);
    expect(length(songs, smoothOrder(songs, W))).toBeLessThanOrEqual(length(songs, sorted) * 1.15);
  });

  test('beats the order the songs came in', () => {
    const rand = seeded(5);
    const songs = Array.from({ length: 200 }, (_, i) => song(`s${String(i).padStart(3, '0')}`, rand(), rand()));
    const weights = { energy: 1, valence: 1 };
    expect(length(songs, smoothOrder(songs, weights), weights)).toBeLessThan(length(songs, songs.map((s) => s.id), weights) / 3);
  });

  test('orders 5,000 songs in a few seconds', () => {
    const rand = seeded(42);
    const songs = Array.from({ length: 5000 }, (_, i) => song(`s${String(i).padStart(4, '0')}`, rand(), rand()));
    const start = performance.now();
    const order = smoothOrder(songs, { energy: 1, valence: 1 });
    const seconds = (performance.now() - start) / 1000;
    expect(order).toHaveLength(5000);
    expect(seconds).toBeLessThan(5);
    console.info(`smoothOrder of 5,000 songs took ${seconds.toFixed(2)}s`);
  }, 20000);
});
