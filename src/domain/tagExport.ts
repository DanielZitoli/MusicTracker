// What goes into the tag CSV that is handed to an LLM. See docs/SPEC.md §6.2.
import { sortedProperties } from './builtins';
import { pathOf } from './tree';
import type { Catalog, PropertyDef, PropertyId, SongId, TagValue, UserData } from './types';

/** Not included: no column. Reference only: shown for context. Fill in: the LLM is asked to fill it. */
export type ColumnRole = 'none' | 'reference' | 'fill';

export type SongChoice =
  | { kind: 'all' }
  | { kind: 'selected'; songIds: SongId[] }
  | { kind: 'missing'; propertyId: PropertyId };

/** Always present, always reference only. */
export const TAG_FIXED_COLUMNS = [
  'song_id', 'title', 'artist', 'album', 'year', 'energy', 'valence', 'danceability', 'tempo',
] as const;

/** Between the values of a multi-value cell. */
export const VALUE_SEPARATOR = '; ';
/** Between the steps of a genre path. */
export const PATH_SEPARATOR = ' > ';

/** Everything but number properties starts on Fill in: an LLM cannot know a personal rating. */
export function defaultRoles(user: UserData): Record<PropertyId, ColumnRole> {
  return Object.fromEntries(
    Object.values(user.properties).map((def) => [def.id, def.type === 'number' ? 'none' : 'fill']),
  );
}

export function songsFor(catalog: Catalog, user: UserData, choice: SongChoice): SongId[] {
  if (choice.kind === 'selected') return choice.songIds.filter((id) => id in catalog.songs);
  const all = Object.keys(catalog.songs);
  if (choice.kind === 'all') return all;
  return all.filter((id) => user.tags[id]?.[choice.propertyId] === undefined);
}

/** One tag as it is written in the CSV. Untagged is blank. */
export function encodeTag(def: PropertyDef, value: TagValue | undefined): string {
  if (value === undefined) return '';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return String(value);
  if (def.type === 'select') {
    const labels = new Map(def.options.map((option) => [option.id, option.label]));
    return value.flatMap((id) => labels.get(id) ?? []).join(VALUE_SEPARATOR);
  }
  if (def.type === 'tree') {
    return value
      .filter((id) => id in def.nodes)
      .map((id) => pathOf(def.nodes, id).join(PATH_SEPARATOR))
      .join(VALUE_SEPARATOR);
  }
  return '';
}

export interface TagTable {
  header: string[];
  rows: string[][];
}

export function tagTable(
  catalog: Catalog,
  user: UserData,
  songIds: SongId[],
  roles: Record<PropertyId, ColumnRole>,
): TagTable {
  const properties = sortedProperties(user).filter((def) => (roles[def.id] ?? 'none') !== 'none');
  const header = [...TAG_FIXED_COLUMNS, ...properties.map((def) => def.name)];
  const number = (value: number | undefined) => (value === undefined ? '' : String(value));

  const rows = songIds.flatMap((id) => {
    const song = catalog.songs[id];
    if (!song) return [];
    const artists = song.artistIds.map((artistId) => catalog.artists[artistId]?.name ?? '').filter(Boolean);
    return [
      [
        song.id,
        song.title,
        artists.join(VALUE_SEPARATOR),
        song.album,
        song.releaseDate.slice(0, 4),
        number(song.features?.energy),
        number(song.features?.valence),
        number(song.features?.danceability),
        number(song.features?.tempo),
        ...properties.map((def) => encodeTag(def, user.tags[id]?.[def.id])),
      ],
    ];
  });
  return { header, rows };
}
