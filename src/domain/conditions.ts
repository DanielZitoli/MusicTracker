// Decides whether a song meets conditions. Used by the Song Bank filter (one row of pills) and smart playlists
// (rows that are OR'd). See SPEC §4 "Smart playlists" for the rules.
import { ancestorsOf } from './tree';
import type {
  Catalog,
  Condition,
  FieldRef,
  MoodId,
  Song,
  SongId,
  SourceId,
  TagValue,
  UserData,
} from './types';

export interface MatchContext {
  catalog: Catalog;
  user: UserData;
  /** Needed by "in the last N days". */
  now: Date;
  /** A song's score for a mood; without this every score is unknown. */
  moodScore?: (moodId: MoodId, songId: SongId) => number | null;
}

export type Membership = Map<SongId, { addedAt: string; sourceIds: SourceId[] }>;

export function membership(catalog: Catalog): Membership {
  const result: Membership = new Map();
  for (const source of Object.values(catalog.sources)) {
    for (const { songId, addedAt } of source.entries) {
      const entry = result.get(songId) ?? { addedAt: '', sourceIds: [] };
      if (addedAt && (!entry.addedAt || addedAt < entry.addedAt)) entry.addedAt = addedAt;
      entry.sourceIds.push(source.id);
      result.set(songId, entry);
    }
  }
  return result;
}

/** A condition that points at a deleted property, value, mood or source. */
export function isBroken(condition: Condition, { catalog, user }: MatchContext): boolean {
  const { field } = condition;
  if (field.kind === 'mood') return !user.moods[field.id];
  if (field.kind === 'property') {
    const def = user.properties[field.id];
    if (!def) return true;
    if (condition.op !== 'anyOf') return false;
    if (def.type === 'tree') return condition.values.some((id) => !def.nodes[String(id)]);
    if (def.type === 'select') return condition.values.some((id) => !def.options.some((option) => option.id === id));
    return true;
  }
  if (field.kind === 'meta' && field.key === 'source' && condition.op === 'anyOf') {
    return condition.values.some((id) => !catalog.sources[String(id)]);
  }
  return false;
}

export type Value = string | number | boolean | (string | number)[] | undefined;

/** The song's value for a field; undefined means it has none. */
export function valueOf(field: FieldRef, song: Song, members: Membership, context: MatchContext): Value {
  switch (field.kind) {
    case 'feature':
      return song.features?.[field.key];
    case 'mood':
      return context.moodScore?.(field.id, song.id) ?? undefined;
    case 'property': {
      const value: TagValue | undefined = context.user.tags[song.id]?.[field.id];
      const def = context.user.properties[field.id];
      // A song tagged "Indie Rock" also matches "Rock".
      if (def?.type === 'tree' && Array.isArray(value)) {
        return value.flatMap((id) => [id, ...ancestorsOf(def.nodes, id)]);
      }
      return value;
    }
    case 'meta':
      switch (field.key) {
        case 'title':
          return song.title;
        case 'album':
          return song.album || undefined;
        case 'artist':
          return song.artistIds.length > 0 ? song.artistIds : undefined;
        case 'source':
          return members.get(song.id)?.sourceIds;
        case 'year':
          return song.releaseDate ? Number(song.releaseDate.slice(0, 4)) : undefined;
        case 'durationMs':
          return song.durationMs;
        case 'addedAt':
          return members.get(song.id)?.addedAt || undefined;
      }
  }
}

function test(condition: Condition, value: Exclude<Value, undefined>, now: Date): boolean {
  switch (condition.op) {
    case 'is':
    case 'contains': {
      const text = String(value).toLowerCase();
      return condition.values.some((wanted) =>
        condition.op === 'is' ? text === wanted.toLowerCase() : text.includes(wanted.toLowerCase()),
      );
    }
    case 'anyOf': {
      const have = Array.isArray(value) ? value : [value];
      return condition.values.some((wanted) => (have as unknown[]).includes(wanted));
    }
    case 'gte':
      return typeof value === 'number' && value >= condition.value;
    case 'lte':
      return typeof value === 'number' && value <= condition.value;
    case 'between':
      return typeof value === 'number' && value >= condition.min && value <= condition.max;
    case 'before':
      return String(value).slice(0, 10) < condition.date;
    case 'after':
      return String(value).slice(0, 10) > condition.date;
    case 'inLastDays':
      return new Date(String(value)).getTime() >= now.getTime() - condition.days * 86_400_000;
    case 'equals':
      return value === condition.value;
    case 'empty':
      return false;
  }
}

/**
 * Missing values never match, negated or not; only "empty" asks about them, and "or untagged" lets a pill
 * take them too (but not when the pill is excluded).
 */
function matches(condition: Condition, song: Song, members: Membership, context: MatchContext): boolean {
  const value = valueOf(condition.field, song, members, context);
  if (condition.op === 'empty') return (value === undefined) !== (condition.negate ?? false);
  if (value === undefined) return !condition.negate && (condition.orUntagged ?? false);
  return test(condition, value, context.now) !== (condition.negate ?? false);
}

const rowBroken = (row: Condition[], context: MatchContext) => row.some((pill) => isBroken(pill, context));

/** The songs meeting every pill of one row (no pills: all of them). A broken pill leaves nothing. */
export function filterSongs(songIds: SongId[], row: Condition[], context: MatchContext): SongId[] {
  if (row.length === 0) return songIds;
  if (rowBroken(row, context)) return [];
  const members = membership(context.catalog);
  return songIds.filter((id) => {
    const song = context.catalog.songs[id];
    return song !== undefined && row.every((pill) => matches(pill, song, members, context));
  });
}

/**
 * The songs a playlist's rules pick: those meeting any row, where meeting a row means meeting all its pills.
 * A row with no pills matches nothing, and a row with a broken pill matches nothing while the others keep working.
 */
export function matchRules(songIds: SongId[], rows: Condition[][], context: MatchContext): SongId[] {
  const live = rows.filter((row) => row.length > 0 && !rowBroken(row, context));
  if (live.length === 0) return [];
  const members = membership(context.catalog);
  return songIds.filter((id) => {
    const song = context.catalog.songs[id];
    return (
      song !== undefined && live.some((row) => row.every((pill) => matches(pill, song, members, context)))
    );
  });
}

/** How many rows have a pill that points at something since deleted. */
export const brokenRows = (rows: Condition[][], context: MatchContext): number =>
  rows.filter((row) => rowBroken(row, context)).length;
