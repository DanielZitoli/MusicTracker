// Reading the tag CSV an LLM sends back. See docs/SPEC.md §6.3.
import { sortedProperties } from './builtins';
import { cleanName, sameName } from './names';
import { fitNumber, tidyValues } from './tags';
import { TAG_FIXED_COLUMNS } from './tagExport';
import { resolvePath } from './tree';
import type { Catalog, PropertyDef, PropertyId, SongId, TagValue, UserData } from './types';

/** A parsed CSV: every row has a cell for every field, keyed by the header as written. */
export interface ReplyTable {
  fields: string[];
  rows: Record<string, string>[];
}

export interface Reply {
  /** The property columns in the file, in file order. */
  columns: { propertyId: PropertyId; header: string }[];
  /** Columns that are neither a song column nor one of the user's properties. */
  ignored: string[];
  /** Rows that matched no song. `row` counts like a spreadsheet: the header is row 1. */
  unmatched: { row: number; label: string }[];
  /** What the file says for each matched song. Blank and unusable cells are left out. */
  songs: Record<SongId, Record<PropertyId, TagValue>>;
  /** Values that are not in the property's list, with the number of songs that have them. */
  unknown: { propertyId: PropertyId; value: string; songs: number }[];
  /** Cells that could not be read at all, such as text in a number column. */
  unreadable: { propertyId: PropertyId; row: number; text: string }[];
}

type Cell = { value?: TagValue; unknown: string[]; unreadable: boolean };

const parts = (text: string) => text.split(';').map(cleanName).filter(Boolean);

function readCell(def: PropertyDef, text: string): Cell {
  if (def.type === 'boolean') {
    const word = text.toLowerCase();
    return word === 'true' || word === 'false'
      ? { value: word === 'true', unknown: [], unreadable: false }
      : { unknown: [], unreadable: true };
  }
  if (def.type === 'number') {
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)) return { unknown: [], unreadable: true };
    return { value: fitNumber(def, Number(text)), unknown: [], unreadable: false };
  }

  const ids: string[] = [];
  const unknown: string[] = [];
  for (const part of parts(text)) {
    const id =
      def.type === 'tree'
        ? resolvePath(def.nodes, part.replace(/›/g, '>'))
        : def.options.find((option) => sameName(option.label, part))?.id;
    if (id) ids.push(id);
    else unknown.push(part);
  }
  const tidy = tidyValues(def, ids);
  return { value: tidy.length > 0 ? tidy : undefined, unknown, unreadable: false };
}

const norm = (text: string) => cleanName(text).toLowerCase();
const column = (fields: string[], name: string) => fields.find((field) => norm(field) === name);

export function readReply(table: ReplyTable, catalog: Catalog, user: UserData): Reply {
  const { fields } = table;
  const fixed = new Set<string>(TAG_FIXED_COLUMNS);
  const properties = sortedProperties(user);

  const columns: Reply['columns'] = [];
  for (const header of fields) {
    const def = properties.find((candidate) => sameName(candidate.name, header));
    if (def && !columns.some((found) => found.propertyId === def.id)) columns.push({ propertyId: def.id, header });
  }
  const ignored = fields.filter(
    (header) => !fixed.has(norm(header)) && !columns.some((found) => found.header === header),
  );

  const idColumn = column(fields, 'song_id');
  const titleColumn = column(fields, 'title');
  const artistColumn = column(fields, 'artist');

  // Title and first artist find songs whose ID was lost or damaged. A pair two songs share finds none.
  const byName = new Map<string, SongId[]>();
  for (const song of Object.values(catalog.songs)) {
    const artist = catalog.artists[song.artistIds[0] ?? '']?.name ?? '';
    const key = `${norm(song.title)}|${norm(artist)}`;
    byName.set(key, [...(byName.get(key) ?? []), song.id]);
  }
  const findSong = (row: Record<string, string>): SongId | null => {
    const id = idColumn ? (row[idColumn] ?? '') : '';
    if (id in catalog.songs) return id;
    const title = titleColumn ? (row[titleColumn] ?? '') : '';
    if (!title) return null;
    const artist = parts(artistColumn ? (row[artistColumn] ?? '') : '')[0] ?? '';
    const found = byName.get(`${norm(title)}|${norm(artist)}`);
    return found?.length === 1 ? found[0]! : null;
  };

  const reply: Reply = { columns, ignored, unmatched: [], songs: {}, unknown: [], unreadable: [] };
  const unknownSongs = new Map<string, { propertyId: PropertyId; value: string; songs: Set<SongId> }>();

  table.rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const songId = findSong(row);
    if (!songId) {
      const label = (titleColumn ? row[titleColumn] : '') || (idColumn ? row[idColumn] : '') || `row ${rowNumber}`;
      reply.unmatched.push({ row: rowNumber, label: label ?? '' });
      return;
    }
    for (const { propertyId, header } of columns) {
      const text = cleanName(row[header] ?? '');
      const def = user.properties[propertyId];
      if (!text || !def) continue;
      const cell = readCell(def, text);
      if (cell.unreadable) reply.unreadable.push({ propertyId, row: rowNumber, text });
      for (const value of cell.unknown) {
        const key = `${propertyId}\u0000${norm(value)}`;
        const entry = unknownSongs.get(key) ?? { propertyId, value, songs: new Set<SongId>() };
        entry.songs.add(songId);
        unknownSongs.set(key, entry);
      }
      if (cell.value !== undefined) reply.songs[songId] = { ...reply.songs[songId], [propertyId]: cell.value };
    }
  });

  reply.unknown = [...unknownSongs.values()].map(({ propertyId, value, songs }) => ({
    propertyId,
    value,
    songs: songs.size,
  }));
  return reply;
}

/**
 * What to do with one property's column: take nothing, set it only on songs that have no value for it,
 * or replace what is there.
 */
export type ImportChoice = 'skip' | 'fill' | 'overwrite';

export interface TagPlan {
  user: UserData;
  songsChanged: number;
  /** How many songs get a new value for each property. */
  perProperty: Record<PropertyId, number>;
}

const sameTag = (a: TagValue | undefined, b: TagValue | undefined) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What applying the reply would do. Blank cells never erase a tag, because the reply holds no entry for them.
 * Returns `user` itself when nothing changes.
 */
export function planTagImport(reply: Reply, user: UserData, choices: Record<PropertyId, ImportChoice>): TagPlan {
  const tags = { ...user.tags };
  const perProperty: Record<PropertyId, number> = {};
  let songsChanged = 0;

  for (const [songId, values] of Object.entries(reply.songs)) {
    let song = tags[songId];
    let changed = false;
    for (const [propertyId, value] of Object.entries(values)) {
      const choice = choices[propertyId] ?? 'skip';
      if (choice === 'skip' || !(propertyId in user.properties)) continue;
      const current = song?.[propertyId];
      if (choice === 'fill' && current !== undefined) continue;
      if (sameTag(current, value)) continue;
      song = { ...song, [propertyId]: value };
      changed = true;
      perProperty[propertyId] = (perProperty[propertyId] ?? 0) + 1;
    }
    if (changed && song) {
      tags[songId] = song;
      songsChanged += 1;
    }
  }
  return songsChanged > 0 ? { user: { ...user, tags }, songsChanged, perProperty } : { user, songsChanged: 0, perProperty };
}
