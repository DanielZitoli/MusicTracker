import { describe, expect, test } from 'vitest';
import { emptyLibrary } from '../../src/domain/migrate';
import { filterFields, pickedIn, rangeGroup, rangeIn, summarize, UNTAGGED } from '../../src/features/songBank/filterFields';

const library = emptyLibrary();
const { main, extra } = filterFields(library.catalog, library.user);
const field = (label: string) => [...main, ...extra].find((candidate) => candidate.label === label)!;

describe('filter fields', () => {
  test('offers only the audio features worth filtering on', () => {
    expect(extra.map((f) => f.label)).toEqual([
      'Energy', 'Valence', 'Danceability', 'Tempo', 'Key', 'Mode', 'Year', 'Duration (minutes)',
    ]);
  });

  test('keeps properties, source and artist on the bar', () => {
    expect(main.map((f) => f.label)).toEqual(['Genre', 'Language', 'Source', 'Artist']);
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
