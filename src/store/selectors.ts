import { createSelector } from '@reduxjs/toolkit';
import type { RootState } from '../app/store';
import { brokenRows } from '../domain/conditions';
import { scoreMood } from '../domain/distance';
import { evaluatePlaylist, orderProblem, rulesPick } from '../domain/playlistEngine';
import type { MoodId, PlaylistId, SongId } from '../domain/types';

export const selectCatalog = (state: RootState) => state.catalog;

export const selectSongIds = createSelector([(state: RootState) => state.catalog.songs], (songs) =>
  Object.keys(songs),
);

/** Earliest "added at" across sources. */
export const selectDateAdded = createSelector([(state: RootState) => state.catalog.sources], (sources) => {
  const dates = new Map<SongId, string>();
  for (const source of Object.values(sources)) {
    for (const { songId, addedAt } of source.entries) {
      const current = dates.get(songId);
      if (addedAt && (!current || addedAt < current)) dates.set(songId, addedAt);
    }
  }
  return dates;
});

/** Every mood's score for every song (null when unknown). Never stored: worked out again when a mood or the songs change. */
export const selectMoodScores = createSelector(
  [(state: RootState) => state.catalog.songs, (state: RootState) => state.user.moods],
  (songs, moods) => {
    const scores: Record<MoodId, Map<SongId, number | null>> = {};
    const list = Object.values(songs);
    for (const mood of Object.values(moods)) {
      scores[mood.id] = new Map(list.map((song) => [song.id, scoreMood(mood, song)]));
    }
    return scores;
  },
);

export interface PlaylistResult {
  /** In the playlist's order. */
  songIds: SongId[];
  /** The songs its rules pick alone, before anything added or removed by hand. */
  byRules: ReadonlySet<SongId>;
  /** Rows with a pill that points at something since deleted. */
  brokenRows: number;
  /** A smooth order that cannot be used (its measure is gone, or uses no feature), so newest first is shown. */
  orderProblem: ReturnType<typeof orderProblem>;
}

/** Every playlist's songs. Never stored: worked out again when a rule, a tag, a mood or the songs change. */
export const selectPlaylistResults = createSelector(
  [(state: RootState) => state.catalog, (state: RootState) => state.user, selectMoodScores],
  (catalog, user, moodScores) => {
    const context = {
      catalog,
      user,
      now: new Date(),
      moodScore: (moodId: MoodId, songId: SongId) => moodScores[moodId]?.get(songId) ?? null,
    };
    const results: Record<PlaylistId, PlaylistResult> = {};
    for (const playlist of Object.values(user.playlists)) {
      const byRules = rulesPick(playlist, context);
      results[playlist.id] = {
        songIds: evaluatePlaylist(playlist, context, byRules),
        byRules,
        brokenRows: brokenRows(playlist.rules, context),
        orderProblem: orderProblem(playlist, user),
      };
    }
    return results;
  },
);
