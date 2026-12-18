import { useMemo } from 'react';
import { useAppSelector } from '../../app/store';
import { rankBySimilarity } from '../../domain/measures';
import type { SimilarityMeasure, SongId } from '../../domain/types';
import { selectSongIds } from '../../store/selectors';

/** The songs ranked by similarity to a picked song, best first. */
export function useSimilar(measure: SimilarityMeasure, pickedId: SongId | null) {
  const songs = useAppSelector((state) => state.catalog.songs);
  const songIds = useAppSelector(selectSongIds);
  return useMemo(
    () => (pickedId ? rankBySimilarity(songs, songIds, pickedId, measure.weights) : null),
    [songs, songIds, pickedId, measure.weights],
  );
}
