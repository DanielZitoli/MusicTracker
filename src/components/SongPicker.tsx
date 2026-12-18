import Autocomplete, { createFilterOptions } from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';
import { useMemo } from 'react';
import { useAppSelector } from '../app/store';
import type { SongId } from '../domain/types';
import { selectSongIds } from '../store/selectors';

interface Option {
  id: SongId;
  title: string;
  artist: string;
}

// Ignores case and accents, as the table's search does. Thousands of songs, so only the first few matches are drawn.
const filter = createFilterOptions<Option>({ limit: 30, ignoreAccents: true, stringify: (option) => `${option.title} ${option.artist}` });

/** Search the library by title or artist and pick one song. */
export function SongPicker({ value, onChange, label }: { value: SongId | null; onChange: (id: SongId | null) => void; label: string }) {
  const songs = useAppSelector((state) => state.catalog.songs);
  const artists = useAppSelector((state) => state.catalog.artists);
  const songIds = useAppSelector(selectSongIds);
  const options = useMemo<Option[]>(
    () =>
      songIds.flatMap((id) => {
        const song = songs[id];
        if (!song) return [];
        return [{ id, title: song.title, artist: song.artistIds.map((artistId) => artists[artistId]?.name).filter(Boolean).join(', ') }];
      }),
    [songIds, songs, artists],
  );
  const picked = options.find((option) => option.id === value) ?? null;

  return (
    <Autocomplete
      options={options}
      value={picked}
      onChange={(_event, option) => onChange(option?.id ?? null)}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      getOptionLabel={(option) => (option.artist ? `${option.title} · ${option.artist}` : option.title)}
      getOptionKey={(option) => option.id}
      filterOptions={filter}
      renderInput={(params) => <TextField {...params} label={label} placeholder="Search title or artist" />}
      sx={{ maxWidth: 520 }}
    />
  );
}
