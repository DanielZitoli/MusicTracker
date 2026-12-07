import { createSelector } from '@reduxjs/toolkit';
import type { RootState } from '../app/store';
import type { SongId } from '../domain/types';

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
