import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useAppSelector } from '../../app/store';
import { SongTable } from '../../components/SongTable';
import { removeSongs, resetManualChanges } from '../../domain/playlists';
import type { SmartPlaylist, SongId } from '../../domain/types';
import { selectPlaylistResults } from '../../store/selectors';
import { useEditUser } from '../../store/useEditUser';
import { describeRules } from './describeRules';
import { orderFields, orderProblemText } from './orderFields';

const DEFAULT_COLUMNS = ['position', 'title', 'artist', 'album', 'dateAdded', 'energy'];

/** A playlist as it is used: what it holds, in order. Songs can still be removed by hand here. */
export function PlaylistPage() {
  const { playlistId } = useParams();
  const playlist = useAppSelector((state) => state.user.playlists[playlistId ?? '']);
  // This also covers a playlist just deleted, or an add that was undone.
  if (!playlist) return <Navigate to="/playlists" replace />;
  return <PlaylistView key={playlist.id} playlist={playlist} />;
}

function PlaylistView({ playlist }: { playlist: SmartPlaylist }) {
  const edit = useEditUser();
  const catalog = useAppSelector((state) => state.catalog);
  const user = useAppSelector((state) => state.user);
  const result = useAppSelector(selectPlaylistResults)[playlist.id];
  const [selected, setSelected] = useState<SongId[]>([]);

  const lines = useMemo(() => describeRules(playlist, { catalog, user, now: new Date() }), [playlist, catalog, user]);
  const added = useMemo(() => new Set(playlist.include), [playlist.include]);
  const songIds = result?.songIds ?? [];
  const brokenRows = result?.brokenRows ?? 0;
  const { order: chosen } = playlist;
  const order =
    chosen.mode === 'sort'
      ? `${orderFields(user).find((option) => JSON.stringify(option.field) === JSON.stringify(chosen.by))?.label ?? 'Date Added'}, ${chosen.dir === 'asc' ? 'ascending' : 'descending'}`
      : `Smooth by ${user.similarityMeasures[chosen.measureId]?.name ?? '(deleted measure)'}`;
  const orderWarning = orderProblemText(result?.orderProblem ?? null);

  return (
    <Stack spacing={3}>
      <Box>
        <Button variant="text" component={Link} to="/playlists" startIcon={<ArrowBackIcon />}>
          Playlists
        </Button>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h1">{playlist.name}</Typography>
          {playlist.description && <Typography color="text.secondary">{playlist.description}</Typography>}
        </Box>
        <Button component={Link} to={`/playlists/${playlist.id}/edit`}>
          Edit
        </Button>
      </Box>

      <Card sx={{ p: 3 }}>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>Rules</Typography>
        <Stack spacing={0.5}>
          {lines.map((line, index) => (
            <Box key={index}>
              {index > 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 700 }}>
                  or
                </Typography>
              )}
              <Typography color={line.broken ? 'error' : 'text.primary'}>{line.text}</Typography>
            </Box>
          ))}
          {lines.length === 0 && <Typography color="text.secondary">No rules. Only songs you add by hand are in it.</Typography>}
        </Stack>
        {brokenRows > 0 && (
          <Typography color="error" sx={{ mt: 1 }}>
            {brokenRows} {brokenRows === 1 ? 'row needs' : 'rows need'} fixing. Edit the playlist to repair or remove it.
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          Order: {order}
        </Typography>
        {orderWarning && (
          <Typography color="error" sx={{ mt: 0.5 }}>
            {orderWarning} Edit the playlist to fix it.
          </Typography>
        )}
      </Card>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography sx={{ fontWeight: 700 }}>{songIds.length.toLocaleString()} songs</Typography>
        {(playlist.include.length > 0 || playlist.exclude.length > 0) && (
          <>
            <Typography color="text.secondary">
              Manual changes: {playlist.include.length.toLocaleString()} added, {playlist.exclude.length.toLocaleString()} removed
            </Typography>
            <Button variant="text" onClick={() => edit(`Reset ${playlist.name}`, (u) => resetManualChanges(u, playlist.id))}>
              Reset
            </Button>
          </>
        )}
        {selected.length > 0 && (
          <Button
            variant="contained"
            onClick={() =>
              edit(`Removed songs from ${playlist.name}`, (u) =>
                removeSongs(u, playlist.id, selected, result?.byRules ?? new Set()),
              )
            }
          >
            Remove {selected.length.toLocaleString()} from playlist
          </Button>
        )}
      </Box>

      <SongTable
        songIds={songIds}
        viewKey={`playlist:${playlist.id}`}
        defaultColumns={DEFAULT_COLUMNS}
        searchable
        selectable
        onSelectionChange={setSelected}
        showPosition
        markedIds={added}
      />
    </Stack>
  );
}
