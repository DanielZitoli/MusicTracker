import { builtInProperties, GENRE_ID, starterMeasures, starterMoods } from './builtins';
import { librarySchema } from './schema';
import { flattenTree, pathLabel, type Nodes } from './tree';
import { SCHEMA_VERSION, type LibraryFile } from './types';

type Step = (library: Record<string, unknown>) => Record<string, unknown>;

/** steps[n] upgrades a version n library to n + 1. Add one whenever the shape changes. */
const steps: Record<number, Step> = {
  // 2 adds the built-in Genre and Language properties.
  1: (library) => {
    const user = (library.user ?? {}) as { properties?: object };
    return { ...library, user: { ...user, properties: { ...builtInProperties(), ...user.properties } } };
  },
  // 3 makes Genre the only tree (others become flat lists of paths, and tags keep their IDs),
  // and replaces a number property's "step" with whole-or-decimal.
  2: (library) => {
    const user = (library.user ?? {}) as { properties?: Record<string, Record<string, unknown>> };
    const properties = Object.fromEntries(
      Object.entries(user.properties ?? {}).map(([id, def]) => {
        if (def.type === 'number') {
          const { step, ...rest } = def;
          return [id, { ...rest, integer: Number.isInteger(step) }];
        }
        if (id === GENRE_ID || def.type !== 'tree') return [id, def];
        const { nodes, ...rest } = def as { nodes: Nodes };
        const options = flattenTree(nodes).map(({ node }) => ({ id: node.id, label: pathLabel(nodes, node.id) }));
        return [id, { ...rest, type: 'select', options }];
      }),
    );
    return { ...library, user: { ...user, properties } };
  },
  // 4 adds the starter moods (and moods can only use Energy, Valence, Danceability and Mode).
  3: (library) => {
    const user = (library.user ?? {}) as { moods?: object };
    return { ...library, user: { ...user, moods: { ...starterMoods(), ...user.moods } } };
  },
  // 5 lets a condition carry "or untagged", and makes a playlist's rules rows that are OR'd. No playlists
  // existed before it, so no data changes.
  4: (library) => library,
  // 6 adds the starter similarity measure to a library that has none, and a smooth order no longer has a start song.
  5: (library) => {
    const user = (library.user ?? {}) as { similarityMeasures?: object };
    const has = Object.keys(user.similarityMeasures ?? {}).length > 0;
    return { ...library, user: { ...user, similarityMeasures: has ? user.similarityMeasures : starterMeasures() } };
  },
};

export class LibraryFormatError extends Error {}

export function emptyLibrary(): LibraryFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    catalog: { songs: {}, artists: {}, sources: {} },
    user: { properties: builtInProperties(), tags: {}, moods: starterMoods(), similarityMeasures: starterMeasures(), playlists: {} },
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
