// Changes to smart playlists. Every function returns new user data, and throws EditError with a message fit to show.
import { newId } from './ids';
import { cleanName, nameProblem, sameName } from './names';
import { EditError } from './properties';
import type { Condition, PlaylistId, PlaylistOrder, SmartPlaylist, SongId, UserData } from './types';

export const NEW_PLAYLIST_NAME = 'New playlist';

/** Newest first, until the user says otherwise. */
export const DEFAULT_ORDER: PlaylistOrder = { mode: 'sort', by: { kind: 'meta', key: 'addedAt' }, dir: 'desc' };

/** Names a playlist must differ from: the other playlists (the export groups songs by name). */
export const takenPlaylistNames = (user: UserData, except?: PlaylistId): string[] =>
  Object.values(user.playlists).filter((playlist) => playlist.id !== except).map((playlist) => playlist.name);

function get(user: UserData, id: PlaylistId): SmartPlaylist {
  const playlist = user.playlists[id];
  if (!playlist) throw new EditError('That playlist no longer exists.');
  return playlist;
}

const put = (user: UserData, playlist: SmartPlaylist): UserData => ({
  ...user,
  playlists: { ...user.playlists, [playlist.id]: playlist },
});

/** "New playlist", or "New playlist 2", "New playlist 3" … when that is taken. */
function freshName(user: UserData): string {
  const taken = takenPlaylistNames(user);
  for (let n = 1; ; n++) {
    const name = n === 1 ? NEW_PLAYLIST_NAME : `${NEW_PLAYLIST_NAME} ${n}`;
    if (!taken.some((other) => sameName(other, name))) return name;
  }
}

/** A playlist with one empty row, which matches nothing until a pill is added. */
export function createPlaylist(user: UserData): { user: UserData; id: PlaylistId } {
  const playlist: SmartPlaylist = {
    id: newId('pl'),
    name: freshName(user),
    description: '',
    rules: [[]],
    include: [],
    exclude: [],
    order: DEFAULT_ORDER,
  };
  return { user: put(user, playlist), id: playlist.id };
}

export function renamePlaylist(user: UserData, id: PlaylistId, name: string): UserData {
  const playlist = get(user, id);
  const problem = nameProblem(name, takenPlaylistNames(user, id));
  if (problem) throw new EditError(problem);
  return cleanName(name) === playlist.name ? user : put(user, { ...playlist, name: cleanName(name) });
}

export function setDescription(user: UserData, id: PlaylistId, description: string): UserData {
  const playlist = get(user, id);
  return description === playlist.description ? user : put(user, { ...playlist, description });
}

export function deletePlaylist(user: UserData, id: PlaylistId): UserData {
  get(user, id);
  const playlists = { ...user.playlists };
  delete playlists[id];
  return { ...user, playlists };
}

export function addRow(user: UserData, id: PlaylistId): UserData {
  const playlist = get(user, id);
  return put(user, { ...playlist, rules: [...playlist.rules, []] });
}

export function removeRow(user: UserData, id: PlaylistId, index: number): UserData {
  const playlist = get(user, id);
  if (index < 0 || index >= playlist.rules.length) throw new EditError('That row no longer exists.');
  return put(user, { ...playlist, rules: playlist.rules.filter((_, i) => i !== index) });
}

export function setRow(user: UserData, id: PlaylistId, index: number, row: Condition[]): UserData {
  const playlist = get(user, id);
  if (index < 0 || index >= playlist.rules.length) throw new EditError('That row no longer exists.');
  return put(user, { ...playlist, rules: playlist.rules.map((other, i) => (i === index ? row : other)) });
}

export function setOrder(user: UserData, id: PlaylistId, order: PlaylistOrder): UserData {
  const playlist = get(user, id);
  return JSON.stringify(order) === JSON.stringify(playlist.order) ? user : put(user, { ...playlist, order });
}

/**
 * Makes these songs part of the playlist. `byRules` holds the songs its rules already pick: those only need to
 * leave the removed list, while others join the added list. The two lists never overlap.
 */
export function addSongs(user: UserData, id: PlaylistId, songIds: SongId[], byRules: ReadonlySet<SongId>): UserData {
  const playlist = get(user, id);
  const wanted = new Set(songIds);
  const exclude = playlist.exclude.filter((song) => !wanted.has(song));
  const include = [...new Set([...playlist.include, ...songIds.filter((song) => !byRules.has(song))])];
  return put(user, { ...playlist, include, exclude });
}

/** Makes these songs leave the playlist, as `addSongs` does in reverse. */
export function removeSongs(user: UserData, id: PlaylistId, songIds: SongId[], byRules: ReadonlySet<SongId>): UserData {
  const playlist = get(user, id);
  const wanted = new Set(songIds);
  const include = playlist.include.filter((song) => !wanted.has(song));
  const exclude = [...new Set([...playlist.exclude, ...songIds.filter((song) => byRules.has(song))])];
  return put(user, { ...playlist, include, exclude });
}

/** Drops every manual addition and removal, so the rules alone decide. */
export function resetManualChanges(user: UserData, id: PlaylistId): UserData {
  const playlist = get(user, id);
  if (playlist.include.length === 0 && playlist.exclude.length === 0) return user;
  return put(user, { ...playlist, include: [], exclude: [] });
}

export const sortedPlaylists = (playlists: Record<PlaylistId, SmartPlaylist>): SmartPlaylist[] =>
  Object.values(playlists).sort((a, b) => a.name.localeCompare(b.name));
