import { describe, expect, test } from 'vitest';
import { makeStore } from '../../src/app/store';
import { emptyLibrary } from '../../src/domain/migrate';
import { createProperty } from '../../src/domain/properties';
import type { UserData } from '../../src/domain/types';
import { libraryLoaded } from '../../src/store/actions';
import { redo, undo, userEdited } from '../../src/store/undo';

function start() {
  const store = makeStore();
  store.dispatch(libraryLoaded(emptyLibrary()));
  const add = (name: string) =>
    store.dispatch(
      userEdited({ user: createProperty(store.getState().user, name, { type: 'boolean' }).user, label: `Added ${name}` }),
    );
  const names = (user: UserData = store.getState().user) => Object.values(user.properties).map((p) => p.name);
  return { store, add, names };
}

describe('undo history', () => {
  test('undoes and redoes exact snapshots', () => {
    const { store, add, names } = start();
    const original = store.getState().user;
    add('A');
    const withA = store.getState().user;
    add('B');

    store.dispatch(undo());
    expect(store.getState().user).toBe(withA);
    store.dispatch(undo());
    expect(store.getState().user).toBe(original);
    store.dispatch(undo()); // nothing left
    expect(store.getState().user).toBe(original);

    store.dispatch(redo());
    store.dispatch(redo());
    expect(names()).toEqual(['Genre', 'Language', 'A', 'B']);
  });

  test('a new change clears what could be redone', () => {
    const { store, add, names } = start();
    add('A');
    store.dispatch(undo());
    add('B');
    store.dispatch(redo());
    expect(names()).toEqual(['Genre', 'Language', 'B']);
  });

  test('keeps at most 50 steps', () => {
    const { store, add } = start();
    for (let i = 0; i < 60; i += 1) add(`P${i}`);
    expect(store.getState().history.past).toHaveLength(50);
  });

  test('loading a library clears the history', () => {
    const { store, add } = start();
    add('A');
    store.dispatch(libraryLoaded(emptyLibrary()));
    expect(store.getState().history).toEqual({ past: [], future: [], notice: null });
  });
});
