import type { AppStore } from '../app/store';
import { emptyLibrary } from '../domain/migrate';
import { libraryLoaded } from '../store/actions';
import { loadFailed, loadSucceeded, saveFailed } from '../store/uiSlice';
import { loadTableViews, saveTableViews } from './deviceSettings';
import type { LibraryStore } from './libraryStore';

const DEBOUNCE_MS = 1000;

/** Loads the saved library into the Redux store, then saves whatever changes. */
export function startPersistence(store: AppStore, library: LibraryStore) {
  const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; run: () => void }>();
  let writes: Promise<unknown> = Promise.resolve();
  let unsubscribe = () => {};

  const write = (save: () => Promise<void>) => {
    writes = writes.then(save).catch((error: unknown) => {
      store.dispatch(saveFailed(`Could not save on this device: ${(error as Error).message}`));
    });
  };

  const later = (name: string, save: () => Promise<void>) => {
    clearTimeout(pending.get(name)?.timer);
    const run = () => {
      pending.delete(name);
      write(save);
    };
    pending.set(name, { timer: setTimeout(run, DEBOUNCE_MS), run });
  };

  /** Writes anything still waiting. */
  const flush = async () => {
    for (const { timer, run } of [...pending.values()]) {
      clearTimeout(timer);
      run();
    }
    await writes;
  };

  const ready = (async () => {
    try {
      const [saved, views] = await Promise.all([library.load(), loadTableViews()]);
      store.dispatch(libraryLoaded(saved ?? emptyLibrary()));
      store.dispatch(loadSucceeded(views));
    } catch (error) {
      // Do not subscribe: saving now would overwrite the data that failed to load.
      store.dispatch(loadFailed((error as Error).message));
      return;
    }

    let { catalog, user } = store.getState();
    let { tableViews } = store.getState().ui;
    unsubscribe = store.subscribe(() => {
      const state = store.getState();
      if (state.catalog !== catalog) {
        const next = (catalog = state.catalog);
        write(() => library.saveCatalog(next)); // imports are rare: save at once
      }
      if (state.user !== user) {
        const next = (user = state.user);
        later('user', () => library.saveUser(next));
      }
      if (state.ui.tableViews !== tableViews) {
        const next = (tableViews = state.ui.tableViews);
        later('tableViews', () => saveTableViews(next));
      }
    });
  })();

  return { ready, flush, stop: () => unsubscribe() };
}
