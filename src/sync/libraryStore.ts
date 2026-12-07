import type { Catalog, LibraryFile, UserData } from '../domain/types';

/** All library persistence goes through this. The two parts are saved separately. */
export interface LibraryStore {
  /** null when nothing has been saved yet. */
  load(): Promise<LibraryFile | null>;
  saveCatalog(catalog: Catalog): Promise<void>;
  saveUser(user: UserData): Promise<void>;
}
