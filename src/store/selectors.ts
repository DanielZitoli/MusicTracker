import { createSelector } from '@reduxjs/toolkit';
import type { RootState } from '../app/store';
import { scoreMood } from '../domain/distance';
import type { MoodId, SongId } from '../domain/types';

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
