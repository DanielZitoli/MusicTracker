import { describe, expect, test } from 'vitest';
import { emptyLibrary } from '../../src/domain/migrate';
import type { Catalog, Song } from '../../src/domain/types';
import {
  filterFields, isExcluded, pickedIn, pillOf, rangeCondition, rangeIn, summarize, UNTAGGED, withPill,
} from '../../src/features/songBank/filterFields';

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

  test('turns picks into one pill and back', () => {
    const genre = field('Genre');
    if (genre.kind !== 'choice') throw new Error('expected choices');
    const pill = genre.toCondition(['node_rock', 'node_pop', UNTAGGED], false)!;
    expect(pill).toEqual({ field: genre.field, op: 'anyOf', values: ['node_rock', 'node_pop'], orUntagged: true });
    expect(pickedIn(pill)).toEqual(['node_rock', 'node_pop', UNTAGGED]);
    expect(summarize(genre, pill)).toBe('Genre: Rock +2');
    expect(genre.toCondition([], false)).toBeNull();
    expect(genre.toCondition([UNTAGGED], false)).toEqual({ field: genre.field, op: 'empty' });
  });

  test('an excluded pill is negated, and "or untagged" has no meaning on it', () => {
    const genre = field('Genre');
    if (genre.kind !== 'choice') throw new Error('expected choices');
    const pill = genre.toCondition(['node_rock', UNTAGGED], true)!;
    expect(pill).toEqual({ field: genre.field, op: 'anyOf', values: ['node_rock'], negate: true });
    expect(isExcluded(pill)).toBe(true);
    expect(summarize(genre, pill)).toBe('Not Genre: Rock');
  });

  test('turns yes / no picks on a yes-or-no property into one pill', () => {
    const data = emptyLibrary().user;
    data.properties.prop_seen = { id: 'prop_seen', name: 'Seen', type: 'boolean' };
    const seen = filterFields(library.catalog, data).main.find((f) => f.label === 'Seen')!;
    if (seen.kind !== 'choice') throw new Error('expected choices');
    const f = seen.field;
    expect(seen.toCondition(['true'], false)).toEqual({ field: f, op: 'equals', value: true });
    expect(seen.toCondition(['false', UNTAGGED], false)).toEqual({ field: f, op: 'equals', value: false, orUntagged: true });
    expect(seen.toCondition(['true', 'false'], false)).toEqual({ field: f, op: 'empty', negate: true });
    expect(pickedIn(seen.toCondition(['false', UNTAGGED], false)!)).toEqual(['false', UNTAGGED]);
  });

  test('turns a typed range into a pill, in stored units', () => {
    const duration = field('Duration (minutes)');
    const pill = rangeCondition(duration.field, { min: '2', max: '', untagged: false }, 60_000)!;
    expect(pill).toEqual({ field: duration.field, op: 'gte', value: 120_000 });
    expect(rangeIn(pill, 60_000)).toEqual({ min: '2', max: '', untagged: false });
    expect(summarize(duration, pill)).toBe('Duration (minutes): ≥ 2');
    expect(rangeCondition(duration.field, { min: '', max: '', untagged: false }, 60_000)).toBeNull();
  });

  test('a range can include untagged songs, or be only untagged', () => {
    const energy = field('Energy');
    const both = rangeCondition(energy.field, { min: '0.5', max: '0.9', untagged: true }, 1)!;
    expect(both).toEqual({ field: energy.field, op: 'between', min: 0.5, max: 0.9, orUntagged: true });
    expect(rangeIn(both, 1)).toEqual({ min: '0.5', max: '0.9', untagged: true });
    expect(rangeCondition(energy.field, { min: '', max: '', untagged: true }, 1)).toEqual({ field: energy.field, op: 'empty' });
  });

  test('a row holds one pill per field', () => {
    const genre = field('Genre');
    const energy = field('Energy');
    const a = rangeCondition(energy.field, { min: '0.5', max: '', untagged: false }, 1)!;
    const b = rangeCondition(energy.field, { min: '0.7', max: '', untagged: false }, 1)!;
    let row = withPill([], energy.field, a);
    row = withPill(row, genre.field, { field: genre.field, op: 'empty' });
    expect(row).toHaveLength(2);
    row = withPill(row, energy.field, b);
    expect(row).toHaveLength(2);
    expect(pillOf(row, energy.field)).toEqual(b);
    expect(withPill(row, energy.field, null).map((p) => p.field)).toEqual([genre.field]);
  });
});
