import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import AddIcon from '@mui/icons-material/AddRounded';
import CloseIcon from '@mui/icons-material/CloseRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { useAppSelector } from '../../app/store';
import { EditableTitle } from '../../components/EditableTitle';
import { FormDialog } from '../../components/dialogs';
import { SongTable } from '../../components/SongTable';
import { isBroken } from '../../domain/conditions';
import {
  addRow,
  deletePlaylist,
  removeRow,
  removeSongs,
  renamePlaylist,
  resetManualChanges,
  setDescription,
  setOrder,
  setRow,
} from '../../domain/playlists';
import type { SmartPlaylist, SongId } from '../../domain/types';
import { selectPlaylistResults } from '../../store/selectors';
import { useEditUser } from '../../store/useEditUser';
import { FilterRow } from '../songBank/FilterBar';
import { orderFields } from './orderFields';

const DEFAULT_COLUMNS = ['position', 'title', 'artist', 'album', 'dateAdded', 'energy'];

export function PlaylistPage() {
  const { playlistId } = useParams();
  const playlist = useAppSelector((state) => state.user.playlists[playlistId ?? '']);
  // This also covers a playlist just deleted, or an add that was undone.
  if (!playlist) return <Navigate to="/playlists" replace />;
  return <PlaylistDetails key={playlist.id} playlist={playlist} />;
}

function PlaylistDetails({ playlist }: { playlist: SmartPlaylist }) {
  const edit = useEditUser();
  const navigate = useNavigate();
  const isNew = (useLocation().state as { isNew?: boolean } | null)?.isNew === true;
  const catalog = useAppSelector((state) => state.catalog);
  const user = useAppSelector((state) => state.user);
  const result = useAppSelector(selectPlaylistResults)[playlist.id];
  const [selected, setSelected] = useState<SongId[]>([]);
  const [deleting, setDeleting] = useState(false);

  const change = (label: string, fn: Parameters<typeof edit>[1]) => edit(`${label} ${playlist.name}`, fn);
  const context = useMemo(() => ({ catalog, user, now: new Date() }), [catalog, user]);
  const added = useMemo(() => new Set(playlist.include), [playlist.include]);
  const songIds = result?.songIds ?? [];
  const brokenRows = result?.brokenRows ?? 0;
  const orders = useMemo(() => orderFields(user), [user]);
  const order = playlist.order.mode === 'sort' ? playlist.order : null;

  return (
    <Stack spacing={3}>
      <Box>
        <Button variant="text" component={Link} to="/playlists" startIcon={<ArrowBackIcon />}>
          Playlists
        </Button>
      </Box>

      <EditableTitle
        key={playlist.name}
        name={playlist.name}
        label="Playlist name"
        autoFocus={isNew}
        onSave={(name) => edit(`Renamed ${playlist.name}`, (u) => renamePlaylist(u, playlist.id, name))}
      />
      <TextField
        key={playlist.description}
        label="Description"
        defaultValue={playlist.description}
        onBlur={(event) => change('Changed', (u) => setDescription(u, playlist.id, event.target.value))}
        slotProps={{ htmlInput: { maxLength: 300 } }}
        sx={{ maxWidth: 600 }}
      />

      <Card sx={{ p: 3 }}>
        <Typography sx={{ fontWeight: 700 }}>Rules</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          A song joins the playlist if it matches every filter in at least one row.
        </Typography>
        <Stack spacing={1.5}>
          {playlist.rules.map((row, index) => (
            // Rows have no identity of their own, so the index is the key.
            <Box key={index}>
              {index > 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 700, mb: 1 }}>
                  or
                </Typography>
              )}
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                <Box sx={{ flex: 1 }}>
                  <FilterRow
                    row={row}
                    isBroken={(pill) => isBroken(pill, context)}
                    onChange={(next) => change('Changed', (u) => setRow(u, playlist.id, index, next))}
                  />
                  {row.length === 0 && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      This row is empty, so it matches no songs. Add a filter.
                    </Typography>
                  )}
                </Box>
                <IconButton size="small" aria-label={`Remove row ${index + 1}`} onClick={() => change('Changed', (u) => removeRow(u, playlist.id, index))}>
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Box>
            </Box>
          ))}
        </Stack>
        <Button startIcon={<AddIcon />} onClick={() => change('Changed', (u) => addRow(u, playlist.id))} sx={{ mt: 2 }}>
          Add another row
        </Button>
        {brokenRows > 0 && (
          <Typography color="error" sx={{ mt: 1 }}>
            {brokenRows} {brokenRows === 1 ? 'row needs' : 'rows need'} fixing: a filter in red points at something that was
            deleted. That row matches no songs until you fix or remove the filter.
          </Typography>
        )}
      </Card>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography sx={{ fontWeight: 700 }}>Order</Typography>
        {order && (
          <>
            <TextField
              select
              size="small"
              label="By"
              value={JSON.stringify(order.by)}
              onChange={(event) =>
                change('Reordered', (u) =>
                  setOrder(u, playlist.id, { mode: 'sort', by: JSON.parse(event.target.value), dir: order.dir }),
                )
              }
              sx={{ minWidth: 180 }}
            >
              {orders.map((option) => (
                <MenuItem key={JSON.stringify(option.field)} value={JSON.stringify(option.field)}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
            <ToggleButtonGroup
              exclusive
              size="small"
              aria-label="Direction"
              value={order.dir}
              onChange={(_event, dir: 'asc' | 'desc' | null) =>
                dir && change('Reordered', (u) => setOrder(u, playlist.id, { mode: 'sort', by: order.by, dir }))
              }
            >
              <ToggleButton value="asc">Ascending</ToggleButton>
              <ToggleButton value="desc">Descending</ToggleButton>
            </ToggleButtonGroup>
          </>
        )}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography sx={{ fontWeight: 700 }}>{songIds.length.toLocaleString()} songs</Typography>
        {(playlist.include.length > 0 || playlist.exclude.length > 0) && (
          <>
            <Typography color="text.secondary">
              Manual changes: {playlist.include.length.toLocaleString()} added, {playlist.exclude.length.toLocaleString()} removed
            </Typography>
            <Button variant="text" onClick={() => change('Reset', (u) => resetManualChanges(u, playlist.id))}>
              Reset
            </Button>
          </>
        )}
        {selected.length > 0 && (
          <Button
            variant="contained"
            onClick={() =>
              change('Removed songs from', (u) => removeSongs(u, playlist.id, selected, result?.byRules ?? new Set()))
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

      <Box>
        <Button color="error" onClick={() => setDeleting(true)}>
          Delete playlist
        </Button>
      </Box>

      {deleting && (
        <FormDialog
          title={`Delete ${playlist.name}?`}
          confirmLabel="Delete"
          onClose={() => setDeleting(false)}
          onSubmit={() => {
            const problem = edit(`Deleted playlist ${playlist.name}`, (u) => deletePlaylist(u, playlist.id));
            if (!problem) void navigate('/playlists');
            return problem;
          }}
        >
          <Typography>The playlist and its rules will be removed. Your songs are not touched. Undo brings it back.</Typography>
        </FormDialog>
      )}
    </Stack>
  );
}
