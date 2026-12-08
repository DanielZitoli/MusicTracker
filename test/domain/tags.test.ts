import { describe, expect, test } from 'vitest';
import { emptyLibrary } from '../../src/domain/migrate';
import { editTags, valueCounts, type TagEdit } from '../../src/domain/tags';
import { descendantsOf, flattenTree, mostSpecific, pathLabel, resolvePath, type Nodes } from '../../src/domain/tree';
import type { UserData } from '../../src/domain/types';

const nodes: Nodes = {
  rock: { id: 'rock', label: 'Rock', parentId: null },
  indie: { id: 'indie', label: 'Indie', parentId: 'rock' },
  shoegaze: { id: 'shoegaze', label: 'Shoegaze', parentId: 'indie' },
  punk: { id: 'punk', label: 'Punk', parentId: 'rock' },
  pop: { id: 'pop', label: 'Pop', parentId: null },
  popIndie: { id: 'popIndie', label: 'Indie', parentId: 'pop' },
};

describe('tree helpers', () => {
  test('walks up and down the tree', () => {
    expect(descendantsOf(nodes, 'rock').sort()).toEqual(['indie', 'punk', 'shoegaze']);
    expect(pathLabel(nodes, 'shoegaze')).toBe('Rock › Indie › Shoegaze');
    expect(flattenTree(nodes).map(({ node, depth }) => `${depth}:${node.id}`)).toEqual([
      '0:pop', '1:popIndie', '0:rock', '1:indie', '2:shoegaze', '1:punk',
    ]);
  });

  test('resolves paths, and bare names only when unique', () => {
    expect(resolvePath(nodes, 'rock > indie')).toBe('indie');
    expect(resolvePath(nodes, 'Shoegaze')).toBe('shoegaze');
    expect(resolvePath(nodes, 'Indie')).toBeNull();
    expect(resolvePath(nodes, 'Rock > Nope')).toBeNull();
  });

  test('keeps only the most specific nodes', () => {
    expect(mostSpecific(nodes, ['rock', 'shoegaze', 'punk', 'punk'])).toEqual(['shoegaze', 'punk']);
  });

  test('does not hang on a loop', () => {
    const loop: Nodes = { a: { id: 'a', label: 'A', parentId: 'b' }, b: { id: 'b', label: 'B', parentId: 'a' } };
    expect(pathLabel(loop, 'a')).toBe('B › A');
  });
});

function user(): UserData {
  const base = emptyLibrary().user;
  base.properties = {
    genre: { id: 'genre', name: 'Genre', type: 'tree', multi: true, nodes },
    one: { id: 'one', name: 'One', type: 'select', multi: false, options: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }] },
    rating: { id: 'rating', name: 'Rating', type: 'number', integer: true, min: 1, max: 5 },
    score: { id: 'score', name: 'Score', type: 'number', integer: false, min: null, max: null },
    seen: { id: 'seen', name: 'Seen', type: 'boolean' },
  };
  return base;
}

const apply = (data: UserData, property: string, ...edits: TagEdit[]) =>
  edits.reduce((current, edit) => editTags(current, ['s1'], property, edit), data);
const value = (data: UserData, property: string) => data.tags.s1?.[property];

describe('editTags', () => {
  test('a descendant replaces its ancestor; an ancestor adds nothing; siblings coexist', () => {
    let data = apply(user(), 'genre', { type: 'add', values: ['rock'] }, { type: 'add', values: ['indie'] });
    expect(value(data, 'genre')).toEqual(['indie']);
    expect(apply(data, 'genre', { type: 'add', values: ['rock'] })).toBe(data);
    data = apply(data, 'genre', { type: 'add', values: ['punk'] });
    expect(value(data, 'genre')).toEqual(['indie', 'punk']);
  });

  test('removing a node removes what is under it, and the last value leaves no entry', () => {
    const data = apply(user(), 'genre', { type: 'add', values: ['shoegaze', 'popIndie'] });
    const removed = apply(data, 'genre', { type: 'remove', values: ['rock'] });
    expect(value(removed, 'genre')).toEqual(['popIndie']);
    expect(apply(removed, 'genre', { type: 'remove', values: ['pop'] }).tags).toEqual({});
  });

  test('single-value properties hold one item', () => {
    const data = apply(user(), 'one', { type: 'add', values: ['x'] }, { type: 'add', values: ['y'] });
    expect(value(data, 'one')).toEqual(['y']);
    expect(apply(data, 'one', { type: 'clear' }).tags).toEqual({});
  });

  test('clamps numbers, keeps false distinct from untagged, ignores unknown values', () => {
    expect(value(apply(user(), 'rating', { type: 'set', value: 9 }), 'rating')).toBe(5);
    expect(value(apply(user(), 'rating', { type: 'set', value: 2.6 }), 'rating')).toBe(3);
    expect(value(apply(user(), 'score', { type: 'set', value: -12.75 }), 'score')).toBe(-12.75);
    expect(value(apply(user(), 'seen', { type: 'set', value: false }), 'seen')).toBe(false);
    const data = user();
    expect(apply(data, 'genre', { type: 'add', values: ['nope'] })).toBe(data);
  });

  test('counts songs under a node once', () => {
    let data = editTags(user(), ['s1'], 'genre', { type: 'add', values: ['shoegaze', 'punk'] });
    data = editTags(data, ['s2'], 'genre', { type: 'add', values: ['rock'] });
    const counts = valueCounts(data, 'genre', ['s1', 's2', 's3']);
    expect(counts.get('rock')).toBe(2);
    expect(counts.get('indie')).toBe(1);
    expect(counts.get('pop')).toBeUndefined();
  });
});
