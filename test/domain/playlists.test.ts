import { describe, expect, test } from 'vitest';
import { emptyLibrary } from '../../src/domain/migrate';
import * as edit from '../../src/domain/playlists';
import { EditError } from '../../src/domain/properties';
import { librarySchema } from '../../src/domain/schema';
import type { Condition, UserData } from '../../src/domain/types';

const make = () => edit.createPlaylist(emptyLibrary().user);
const pill: Condition = { field: { kind: 'feature', key: 'energy' }, op: 'gte', value: 0.5 };

describe('createPlaylist', () => {
  test('starts with one empty row and newest-first order', () => {
    const { user, id } = make();
    expect(user.playlists[id]).toMatchObject({
      name: 'New playlist', description: '', rules: [[]], include: [], exclude: [], order: edit.DEFAULT_ORDER,
    });
  });

  test('picks a free name and a fresh id each time', () => {
    const first = make();
    const second = edit.createPlaylist(first.user);
    const third = edit.createPlaylist(second.user);
    expect(second.user.playlists[second.id]?.name).toBe('New playlist 2');
    expect(third.user.playlists[third.id]?.name).toBe('New playlist 3');
    expect(new Set([first.id, second.id, third.id]).size).toBe(3);
  });
});

describe('renamePlaylist and deletePlaylist', () => {
  test('renames, tidying spaces, and refuses a name another playlist has', () => {
    const { user, id } = make();
    const two = edit.createPlaylist(user);
    expect(edit.renamePlaylist(two.user, id, '  Road   trip ').playlists[id]?.name).toBe('Road trip');
    expect(() => edit.renamePlaylist(two.user, id, 'new playlist 2')).toThrow(EditError);
    expect(() => edit.renamePlaylist(two.user, id, '')).toThrow(EditError);
    expect(() => edit.renamePlaylist(two.user, id, 'a;b')).toThrow(EditError);
  });

  test('keeping the same name changes nothing', () => {
    const { user, id } = make();
    expect(edit.renamePlaylist(user, id, 'New playlist')).toBe(user);
  });

  test('a playlist may share a name with a property or mood', () => {
    const { user, id } = make();
    expect(edit.renamePlaylist(user, id, 'Genre').playlists[id]?.name).toBe('Genre');
    expect(edit.renamePlaylist(user, id, 'Chill').playlists[id]?.name).toBe('Chill');
  });

  test('deletes', () => {
    const { user, id } = make();
    expect(edit.deletePlaylist(user, id).playlists).not.toHaveProperty(id);
    expect(() => edit.deletePlaylist(user, 'nope')).toThrow(EditError);
  });

  test('sets the description', () => {
    const { user, id } = make();
    expect(edit.setDescription(user, id, 'Loud').playlists[id]?.description).toBe('Loud');
    expect(edit.setDescription(user, id, '')).toBe(user);
  });
});

describe('rows', () => {
  test('adds, sets and removes rows', () => {
    const { user, id } = make();
    let next = edit.addRow(user, id);
    expect(next.playlists[id]?.rules).toEqual([[], []]);
    next = edit.setRow(next, id, 1, [pill]);
    expect(next.playlists[id]?.rules).toEqual([[], [pill]]);
    next = edit.removeRow(next, id, 0);
    expect(next.playlists[id]?.rules).toEqual([[pill]]);
  });

  test('refuses a row that is not there', () => {
    const { user, id } = make();
    expect(() => edit.setRow(user, id, 5, [])).toThrow(EditError);
    expect(() => edit.removeRow(user, id, -1)).toThrow(EditError);
  });
});

describe('order', () => {
  test('sets the order, and a repeat changes nothing', () => {
    const { user, id } = make();
    const order = { mode: 'sort', by: { kind: 'meta', key: 'title' }, dir: 'asc' } as const;
    const next = edit.setOrder(user, id, order);
    expect(next.playlists[id]?.order).toEqual(order);
    expect(edit.setOrder(next, id, { ...order })).toBe(next);
  });
});

describe('adding and removing songs by hand', () => {
  const byRules = new Set(['r1', 'r2']);
  const start = (): { user: UserData; id: string } => make();

  test('a song the rules do not pick is added by hand', () => {
    const { user, id } = start();
    const next = edit.addSongs(user, id, ['x', 'r1'], byRules);
    expect(next.playlists[id]).toMatchObject({ include: ['x'], exclude: [] });
  });

  test('a song the rules pick is removed by hand', () => {
    const { user, id } = start();
    const next = edit.removeSongs(user, id, ['r1', 'x'], byRules);
    expect(next.playlists[id]).toMatchObject({ include: [], exclude: ['r1'] });
  });

  test('adding a removed song takes it off the removed list', () => {
    const { user, id } = start();
    const removed = edit.removeSongs(user, id, ['r1'], byRules);
    const back = edit.addSongs(removed, id, ['r1'], byRules);
    expect(back.playlists[id]).toMatchObject({ include: [], exclude: [] });
  });

  test('removing a song added by hand takes it off the added list', () => {
    const { user, id } = start();
    const added = edit.addSongs(user, id, ['x'], byRules);
    const gone = edit.removeSongs(added, id, ['x'], byRules);
    expect(gone.playlists[id]).toMatchObject({ include: [], exclude: [] });
  });

  test('the two lists never overlap and never repeat a song', () => {
    const { user: begin, id } = start();
    let user = begin;
    user = edit.addSongs(user, id, ['x', 'x', 'y'], byRules);
    user = edit.removeSongs(user, id, ['r1', 'r1', 'r2'], byRules);
    user = edit.addSongs(user, id, ['r2'], byRules);
    const playlist = user.playlists[id]!;
    expect(playlist.include).toEqual(['x', 'y']);
    expect(playlist.exclude).toEqual(['r1']);
  });

  test('reset clears both lists', () => {
    const { user: begin, id } = start();
    let user = begin;
    user = edit.removeSongs(edit.addSongs(user, id, ['x'], byRules), id, ['r1'], byRules);
    expect(edit.resetManualChanges(user, id).playlists[id]).toMatchObject({ include: [], exclude: [] });
    const clean = start();
    expect(edit.resetManualChanges(clean.user, clean.id)).toBe(clean.user);
  });
});

describe('the result', () => {
  test('stays a library the schema accepts', () => {
    const { user: begin, id } = make();
    let user = begin;
    user = edit.setRow(user, id, 0, [pill, { ...pill, field: { kind: 'mood', id: 'mood_chill' }, orUntagged: true }]);
    user = edit.addRow(user, id);
    user = edit.addSongs(user, id, ['spotify:track:x'], new Set());
    expect(librarySchema.safeParse({ ...emptyLibrary(), user }).success).toBe(true);
  });

  test('lists playlists by name', () => {
    const first = make();
    const second = edit.renamePlaylist(edit.createPlaylist(first.user).user, first.id, 'Zed');
    expect(edit.sortedPlaylists(second.playlists).map((p) => p.name)).toEqual(['New playlist 2', 'Zed']);
  });
});
