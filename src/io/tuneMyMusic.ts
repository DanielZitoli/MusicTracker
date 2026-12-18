// The CSV that TuneMyMusic turns into playlists in Spotify. See docs/SPEC.md §6.4.
import Papa from 'papaparse';
import type { Catalog, SongId } from '../domain/types';

export const TUNE_MY_MUSIC_FILENAME = 'song-psychic-playlists.csv';

/** One playlist to export: its name and its songs, already in playlist order. */
export interface ExportedPlaylist {
  name: string;
  songIds: SongId[];
}

/**
 * Title, Artist Name and Playlist name, with a row for every song of every playlist (so a song in two playlists
 * appears twice). TuneMyMusic finds the track from the first two columns and files it under the third.
 * The artist is the first one credited, which is what matches best.
 */
export function tuneMyMusicCsv(catalog: Catalog, playlists: ExportedPlaylist[]): string {
  const rows = playlists.flatMap(({ name, songIds }) =>
    songIds.flatMap((id) => {
      const song = catalog.songs[id];
      if (!song) return [];
      const first = song.artistIds[0];
      return [[song.title, (first && catalog.artists[first]?.name) || '', name]];
    }),
  );
  return Papa.unparse([['Title', 'Artist Name', 'Playlist name'], ...rows], { newline: '\n' }) + '\n';
}
