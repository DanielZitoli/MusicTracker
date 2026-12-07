import { LibraryFormatError, migrate } from '../domain/migrate';
import type { LibraryFile } from '../domain/types';

export const BACKUP_FILENAME = 'library.json';

export const serializeLibrary = (library: LibraryFile): string => JSON.stringify(library);

/** Reads a backup, throwing LibraryFormatError with a message fit to show. */
export function parseLibraryFile(content: string): LibraryFile {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    throw new LibraryFormatError('This is not a Song Psychic backup: it is not valid JSON.');
  }
  return migrate(data);
}
