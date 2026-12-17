import { describe, expect, test } from 'vitest';
import { emptyLibrary } from '../../src/domain/migrate';
import type { Catalog, Song } from '../../src/domain/types';
import { filterFields, pickedIn, rangeGroup, rangeIn, summarize, UNTAGGED } from '../../src/features/songBank/filterFields';

const library = emptyLibrary();
const { main, extra } = filterFields(library.catalog, library.user);
const field = (label: string) => [...main, ...extra].find((candidate) => candidate.label === label)!;

describe('filter fields', () => {
  test('offers only the audio features worth filtering on', () => {
    expect(extra.map((f) => f.label)).toEqual([
      'Energy', 'Valence', 'Danceability', 'Tempo', 'Key', 'Mode', 'Year', 'Duration (minutes)', 'Chill', 'Hype',
    ]);
  });

  test('offers each mood as a range, in name order', () => {
    const data = emptyLibrary().user;
    data.moods.mood_a = { id: 'mood_a', name: 'Anthemic', target: { energy: 1 }, weights: { energy: 1 } };
    const labels = filterFields(library.catalog, data).extra.map((f) => f.label);
    expect(labels.slice(-3)).toEqual(['Anthemic', 'Chill', 'Hype']);
    const chill = filterFields(library.catalog, data).extra.find((f) => f.label === 'Chill')!;
    expect(chill).toMatchObject({ kind: 'range', field: { kind: 'mood', id: 'mood_chill' } });
  });

  test('keeps properties, source and artist on the bar', () => {
    expect(main.map((f) => f.label)).toEqual(['Genre', 'Language', 'Source', 'Artist']);
  });

  test('lists artists by how many songs they are on, featured or not, then by name', () => {
    const song = (id: string, artistIds: string[]) => ({ id, artistIds }) as Song;
    const catalog: Catalog = {
      sources: {},
      artists: Object.fromEntries(['Zed', 'Cleo', 'Abe', 'Bo'].map((name) => [name, { id: name, name }])),
      songs: {
        1: song('1', ['Abe', 'Zed']),
        2: song('2', ['Bo', 'Zed']),
        3: song('3', ['Cleo']),
      },
    };
    const artist = filterFields(catalog, library.user).main.find((f) => f.label === 'Artist')!;
    if (artist.kind !== 'choice') throw new Error('expected choices');
    expect(artist.choices.map((c) => c.label)).toEqual(['Zed', 'Abe', 'Bo', 'Cleo']);
  });

  test('turns picks into one group and back', () => {
    const genre = field('Genre');
    if (genre.kind !== 'choice') throw new Error('expected choices');
    const group = genre.toGroup(['node_rock', 'node_pop', UNTAGGED]);
    expect(group.map((c) => c.op)).toEqual(['anyOf', 'empty']);
    expect(pickedIn(group)).toEqual(['node_rock', 'node_pop', UNTAGGED]);
    expect(summarize(genre, group)).toBe('Genre: Rock +2');
    expect(genre.toGroup([])).toEqual([]);
  });

  test('turns a typed range into a condition, in stored units', () => {
    const duration = field('Duration (minutes)');
    const group = rangeGroup(duration.field, { min: '2', max: '', untagged: false }, 60_000);
    expect(group).toEqual([{ field: duration.field, op: 'gte', value: 120_000 }]);
    expect(rangeIn(group, 60_000)).toEqual({ min: '2', max: '', untagged: false });
    expect(summarize(duration, group)).toBe('Duration (minutes): ≥ 2');
  });
});
