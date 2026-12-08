import { describe, expect, test } from 'vitest';
import { emptyLibrary } from '../../src/domain/migrate';
import * as edit from '../../src/domain/properties';
import { librarySchema } from '../../src/domain/schema';
import type { UserData } from '../../src/domain/types';

const GENRE = 'prop_genre';

// Rock > (Indie > Shoegaze, Punk), Pop > Indie
function user(): UserData {
  const data = emptyLibrary().user;
  const node = (id: string, label: string, parentId: string | null) => ({ id, label, parentId });
  data.properties[GENRE] = {
    id: GENRE, name: 'Genre', type: 'tree', multi: true,
    nodes: {
      rock: node('rock', 'Rock', null), indie: node('indie', 'Indie', 'rock'),
      shoegaze: node('shoegaze', 'Shoegaze', 'indie'), punk: node('punk', 'Punk', 'rock'),
      pop: node('pop', 'Pop', null), popIndie: node('popIndie', 'Indie', 'pop'),
    },
  };
  data.tags = { a: { [GENRE]: ['indie'] }, b: { [GENRE]: ['shoegaze', 'punk'] }, c: { [GENRE]: ['popIndie'] } };
  data.playlists.p = {
    id: 'p', name: 'P', description: '', include: [], exclude: [],
    rules: [[{ field: { kind: 'property', id: GENRE }, op: 'anyOf', values: ['rock', 'punk'] }]],
    order: { mode: 'sort', by: { kind: 'meta', key: 'title' }, dir: 'asc' },
  };
  return data;
}

const nodesOf = (data: UserData) => {
  const def = data.properties[GENRE]!;
  return def.type === 'tree' ? def.nodes : {};
};
const tagsOf = (data: UserData, song: string) => data.tags[song]?.[GENRE];
const ruleValues = (data: UserData) => {
  const condition = data.playlists.p!.rules[0]![0]!;
  return condition.op === 'anyOf' ? condition.values : [];
};
const isValid = (data: UserData) => librarySchema.safeParse({ ...emptyLibrary(), user: data }).success;

describe('properties', () => {
  test('creates and renames, enforcing unique names', () => {
    const created = edit.createProperty(user(), ' My  Rating ', { type: 'number', integer: true, min: 1, max: 5 });
    expect(created.user.properties[created.id]?.name).toBe('My Rating');
    expect(isValid(created.user)).toBe(true);
    expect(() => edit.createProperty(created.user, 'my rating', { type: 'boolean' })).toThrow(/already used/);
    expect(() => edit.createProperty(user(), 'Title', { type: 'boolean' })).toThrow(/already used/);
    expect(() => edit.renameProperty(user(), GENRE, 'Style')).toThrow(/cannot be renamed/);
    expect(() => edit.deleteProperty(user(), GENRE)).toThrow(/cannot be deleted/);
    const number = (integer: boolean, min: number | null, max: number | null) =>
      edit.createProperty(user(), 'N', { type: 'number', integer, min, max });
    expect(() => number(true, 5, 5)).toThrow(/highest/);
    expect(() => number(true, 0.5, 5)).toThrow(/whole limits/);
    expect(isValid(number(false, null, null).user)).toBe(true);
  });

  test('deleting a property drops its tags and leaves rules for the playlist to flag', () => {
    const created = edit.createProperty(user(), 'Seen', { type: 'boolean' });
    const tagged = { ...created.user, tags: { a: { [created.id]: true } } };
    const next = edit.deleteProperty(tagged, created.id);
    expect(next.properties[created.id]).toBeUndefined();
    expect(next.tags).toEqual({});
  });

  test('checks value names among siblings only', () => {
    expect(() => edit.addValue(user(), GENRE, 'indie', 'rock')).toThrow(/already used/);
    expect(edit.addValue(user(), GENRE, 'Punk', 'pop').user).toBeTruthy();
    expect(() => edit.renameValue(user(), GENRE, 'punk', 'Indie')).toThrow(/already used/);
  });

  test('merging a node retags songs, brings children along and updates rules', () => {
    const next = edit.mergeValue(user(), GENRE, 'rock', 'pop');
    expect(nodesOf(next).rock).toBeUndefined();
    expect(nodesOf(next).indie).toBeUndefined(); // merged into Pop > Indie
    expect(nodesOf(next).shoegaze?.parentId).toBe('popIndie');
    expect(nodesOf(next).punk?.parentId).toBe('pop');
    expect(tagsOf(next, 'a')).toEqual(['popIndie']);
    expect(ruleValues(next)).toEqual(['pop', 'punk']);
    expect(() => edit.mergeValue(user(), GENRE, 'rock', 'indie')).toThrow(/own children/);
  });

  test('delete "keep" moves children and songs up', () => {
    const next = edit.deleteValue(user(), GENRE, 'indie', 'keep');
    expect(nodesOf(next).shoegaze?.parentId).toBe('rock');
    expect(tagsOf(next, 'a')).toEqual(['rock']);
    expect(tagsOf(next, 'b')).toEqual(['shoegaze', 'punk']);
    expect(isValid(next)).toBe(true);
  });

  test('delete "keep" on a top-level node untags direct songs only', () => {
    const data = { ...user(), tags: { a: { [GENRE]: ['rock'] }, b: { [GENRE]: ['punk'] } } };
    const next = edit.deleteValue(data, GENRE, 'rock', 'keep');
    expect(nodesOf(next).indie?.parentId).toBeNull();
    expect(next.tags).toEqual({ b: { [GENRE]: ['punk'] } });
  });

  test('delete "branch" removes the node, everything under it and their tags', () => {
    const next = edit.deleteValue(user(), GENRE, 'rock', 'branch');
    expect(Object.keys(nodesOf(next)).sort()).toEqual(['pop', 'popIndie']);
    expect(Object.keys(next.tags)).toEqual(['c']);
  });

  test('moving a node keeps tags and re-applies the most-specific rule', () => {
    const next = edit.moveNode(user(), GENRE, 'punk', 'shoegaze');
    expect(tagsOf(next, 'b')).toEqual(['punk']);
    expect(() => edit.moveNode(user(), GENRE, 'rock', 'shoegaze')).toThrow(/inside itself/);
    expect(() => edit.moveNode(user(), GENRE, 'popIndie', 'rock')).toThrow(/already used/);
  });

  test('switching to single-value keeps the first value', () => {
    expect(edit.countMultiValued(user(), GENRE, ['a', 'b', 'c'])).toBe(1);
    expect(tagsOf(edit.setMulti(user(), GENRE, false), 'b')).toEqual(['shoegaze']);
  });

  test('changing a number format rounds and clamps existing values', () => {
    const created = edit.createProperty(user(), 'Rating', { type: 'number', integer: false, min: null, max: null });
    const data = { ...created.user, tags: { a: { [created.id]: 9 }, b: { [created.id]: 2.4 }, c: { [created.id]: 3 } } };
    const format = { integer: true, min: null, max: 5 };
    expect(edit.countAdjusted(data, created.id, format, ['a', 'b', 'c'])).toBe(2);
    const next = edit.setNumberFormat(data, created.id, format);
    expect(['a', 'b', 'c'].map((song) => next.tags[song]?.[created.id])).toEqual([5, 2, 3]);
    expect(edit.setNumberFormat(next, created.id, format)).toBe(next);
  });
});
