import 'fake-indexeddb/auto';
import { clear, get, set } from 'idb-keyval';
import { beforeEach, describe, expect, test } from 'vitest';
import { makeStore } from '../../src/app/store';
import { emptyLibrary } from '../../src/domain/migrate';
import type { Catalog } from '../../src/domain/types';
import { catalogImported } from '../../src/store/catalogSlice';
import { tableViewChanged } from '../../src/store/uiSlice';
import { createIndexedDbStore } from '../../src/sync/indexedDbCache';
import { startPersistence } from '../../src/sync/persistence';

const catalog: Catalog = {
  songs: {},
  artists: {},
  sources: { 'source:a': { id: 'source:a', fileKey: 'a', name: 'A', importedAt: 'now', entries: [] } },
};

async function start(userKey = 'local') {
  const store = makeStore();
  const persistence = startPersistence(store, createIndexedDbStore(userKey));
  await persistence.ready;
  return { store, ...persistence };
}

beforeEach(() => clear());

describe('persistence', () => {
  test('starts ready and empty when nothing is saved', async () => {
    const { store } = await start();
    expect(store.getState().ui.status).toBe('ready');
    expect(store.getState().catalog).toEqual(emptyLibrary().catalog);
  });

  test('keeps an import and column settings across a reload', async () => {
    const first = await start();
    first.store.dispatch(catalogImported(catalog));
    const view = { columnVisibility: { album: false }, columnOrder: ['title'], sorting: [{ id: 'title', desc: true }] };
    first.store.dispatch(tableViewChanged({ viewKey: 'songBank', view }));
    await first.flush();
    first.stop();

    const second = await start();
    expect(second.store.getState().catalog).toEqual(catalog);
    expect(second.store.getState().ui.tableViews.songBank).toEqual(view);
  });

  test('keeps each user key separate', async () => {
    const mine = await start('me');
    mine.store.dispatch(catalogImported(catalog));
    await mine.flush();
    expect((await start('friend')).store.getState().catalog.sources).toEqual({});
  });

  test('never overwrites saved data it could not read', async () => {
    await set('library/local/schemaVersion', 99);
    await set('library/local/catalog', 'from the future');
    const { store, flush } = await start();
    expect(store.getState().ui.status).toBe('failed');
    expect(store.getState().ui.error).toMatch(/newer version/);

    store.dispatch(catalogImported(catalog));
    await flush();
    expect(await get('library/local/catalog')).toBe('from the future');
  });
});
