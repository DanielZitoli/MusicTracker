// Works out the songs of a smart playlist, in order. See SPEC §4 "Smart playlists".
import { matchRules, membership, valueOf, type MatchContext } from './conditions';
import type { FieldRef, SmartPlaylist, SongId } from './types';

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

type SortValue = string | number | undefined;

/** What a song is sorted on; undefined means it has none and goes last. */
function sortValue(field: FieldRef, id: SongId, context: MatchContext, members: ReturnType<typeof membership>): SortValue {
  const song = context.catalog.songs[id];
  if (!song) return undefined;
  if (field.kind === 'meta' && field.key === 'artist') {
    const first = song.artistIds[0];
    return first ? (context.catalog.artists[first]?.name ?? undefined) : undefined;
  }
  const value = valueOf(field, song, members, context);
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}

/** Songs in the order the field gives, ties broken by title. Songs without a value go last in either direction. */
function sortIds(ids: SongId[], field: FieldRef, dir: 'asc' | 'desc', context: MatchContext): SongId[] {
  const members = membership(context.catalog);
  const sign = dir === 'asc' ? 1 : -1;
  const keyed = ids.map((id) => ({ id, value: sortValue(field, id, context, members), title: context.catalog.songs[id]?.title ?? '' }));
  keyed.sort((a, b) => {
    if (a.value === undefined || b.value === undefined) {
      return Number(a.value === undefined) - Number(b.value === undefined) || collator.compare(a.title, b.title);
    }
    const order =
      typeof a.value === 'number' && typeof b.value === 'number'
        ? a.value - b.value
        : collator.compare(String(a.value), String(b.value));
    return sign * order || collator.compare(a.title, b.title) || (a.id < b.id ? -1 : 1);
  });
  return keyed.map((entry) => entry.id);
}

const NEWEST_FIRST: FieldRef = { kind: 'meta', key: 'addedAt' };

/** The songs the rules alone pick, before any manual removal or addition. */
export const rulesPick = (playlist: SmartPlaylist, context: MatchContext): Set<SongId> =>
  new Set(matchRules(Object.keys(context.catalog.songs), playlist.rules, context));

/**
 * The rules' songs, minus `exclude`, plus `include` (when they are in the catalog), in the playlist's order.
 * Smooth ordering arrives in milestone 8; until then it falls back to newest first.
 */
export function evaluatePlaylist(playlist: SmartPlaylist, context: MatchContext, picked = rulesPick(playlist, context)): SongId[] {
  const excluded = new Set(playlist.exclude);
  const chosen = new Set([...picked].filter((id) => !excluded.has(id)));
  for (const id of playlist.include) if (id in context.catalog.songs) chosen.add(id);
  const ids = [...chosen];
  return playlist.order.mode === 'sort'
    ? sortIds(ids, playlist.order.by, playlist.order.dir, context)
    : sortIds(ids, NEWEST_FIRST, 'desc', context);
}
