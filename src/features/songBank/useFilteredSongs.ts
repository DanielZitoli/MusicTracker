import { useMemo } from 'react';
import { useAppSelector } from '../../app/store';
import { filterSongs, isBroken } from '../../domain/conditions';
import { selectSongIds } from '../../store/selectors';

/** The songs that pass the filter bar, and the source picked if there is exactly one. */
export function useFilteredSongs() {
  const songIds = useAppSelector(selectSongIds);
  const catalog = useAppSelector((state) => state.catalog);
  const user = useAppSelector((state) => state.user);
  const filters = useAppSelector((state) => state.ui.songBankFilters);

  const filtered = useMemo(() => {
    const context = { catalog, user, now: new Date() };
    // Unlike a playlist's rules, a filter on something since deleted is just dropped.
    const rules = filters
      .map((group) => group.filter((condition) => !isBroken(condition, context)))
      .filter((group) => group.length > 0);
    return filterSongs(songIds, rules, context);
  }, [songIds, catalog, user, filters]);

  const source = filters
    .flat()
    .find((condition) => condition.field.kind === 'meta' && condition.field.key === 'source');
  const sourceId = source?.op === 'anyOf' && source.values.length === 1 ? String(source.values[0]) : undefined;

  return { songIds: filtered, sourceId };
}
