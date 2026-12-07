import { librarySchema } from './schema';
import { SCHEMA_VERSION, type LibraryFile } from './types';

type Step = (library: Record<string, unknown>) => Record<string, unknown>;

/** steps[n] upgrades a version n library to n + 1. Add one whenever the shape changes. */
const steps: Record<number, Step> = {};

export class LibraryFormatError extends Error {}

export function emptyLibrary(): LibraryFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    catalog: { songs: {}, artists: {}, sources: {} },
    user: { properties: {}, tags: {}, moods: {}, similarityMeasures: {}, playlists: {} },
  };
}

/** Upgrades and validates a library from any source (cache, cloud, backup file). */
export function migrate(input: unknown): LibraryFile {
  if (typeof input !== 'object' || input === null || !('schemaVersion' in input)) {
    throw new LibraryFormatError('This is not a Song Psychic library.');
  }
  let library = input as Record<string, unknown>;
  let version = library.schemaVersion;
  if (typeof version !== 'number') throw new LibraryFormatError('This is not a Song Psychic library.');
  if (version > SCHEMA_VERSION) {
    throw new LibraryFormatError('This library was saved by a newer version of Song Psychic.');
  }
  while (version < SCHEMA_VERSION) {
    const step: Step | undefined = steps[version];
    if (!step) throw new LibraryFormatError(`Cannot upgrade a version ${version} library.`);
    version += 1;
    library = { ...step(library), schemaVersion: version };
  }
  const result = librarySchema.safeParse(library);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new LibraryFormatError(`The library is damaged at "${issue?.path.join('.')}": ${issue?.message}`);
  }
  return result.data;
}
