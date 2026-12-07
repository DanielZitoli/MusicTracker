import { getMany, setMany } from 'idb-keyval';
import { emptyLibrary, migrate } from '../domain/migrate';
import { SCHEMA_VERSION } from '../domain/types';
import type { LibraryStore } from './libraryStore';

/** The local working copy. Keyed by user so accounts on one browser never mix. */
export function createIndexedDbStore(userKey: string): LibraryStore {
  const key = (part: 'catalog' | 'user' | 'schemaVersion') => `library/${userKey}/${part}`;

  return {
    async load() {
      const [catalog, user, schemaVersion] = await getMany([key('catalog'), key('user'), key('schemaVersion')]);
      if (schemaVersion === undefined) return null;
      const empty = emptyLibrary();
      const library = migrate({ schemaVersion, catalog: catalog ?? empty.catalog, user: user ?? empty.user });
      if (library.schemaVersion !== schemaVersion) {
        await setMany([
          [key('catalog'), library.catalog],
          [key('user'), library.user],
          [key('schemaVersion'), SCHEMA_VERSION],
        ]);
      }
      return library;
    },
    saveCatalog: (catalog) =>
      setMany([
        [key('catalog'), catalog],
        [key('schemaVersion'), SCHEMA_VERSION],
      ]),
    saveUser: (user) =>
      setMany([
        [key('user'), user],
        [key('schemaVersion'), SCHEMA_VERSION],
      ]),
  };
}
