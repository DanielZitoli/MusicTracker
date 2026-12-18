import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useAppSelector } from '../app/store';
import type { SongId } from '../domain/types';

/** The first few songs of a list, so an edit page shows what its changes do. */
export function SongPreview({
  songIds,
  scores,
  limit = 5,
  emptyText,
}: {
  songIds: SongId[];
  /** Shown beside each song, e.g. a mood score. */
  scores?: Map<SongId, number | null>;
  limit?: number;
  emptyText: string;
}) {
  const songs = useAppSelector((state) => state.catalog.songs);
  const artists = useAppSelector((state) => state.catalog.artists);
  const shown = songIds.slice(0, limit);

  if (shown.length === 0) return <Typography color="text.secondary">{emptyText}</Typography>;
  return (
    <Box component="ol" sx={{ m: 0, pl: 3 }}>
      {shown.map((id) => {
        const song = songs[id];
        const artist = song?.artistIds.map((artistId) => artists[artistId]?.name).filter(Boolean).join(', ');
        const score = scores?.get(id);
        return (
          <li key={id}>
            <Typography component="span">{song?.title}</Typography>
            <Typography component="span" color="text.secondary">
              {artist ? ` · ${artist}` : ''}
              {score !== undefined && score !== null ? ` · ${score.toFixed(2)}` : ''}
            </Typography>
          </li>
        );
      })}
    </Box>
  );
}
