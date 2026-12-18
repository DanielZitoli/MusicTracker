import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useAppSelector } from '../../app/store';
import { sortedPlaylists } from '../../domain/playlists';
import type { PlaylistId } from '../../domain/types';
import { downloadText } from '../../io/download';
import { TUNE_MY_MUSIC_FILENAME, tuneMyMusicCsv } from '../../io/tuneMyMusic';
import { selectPlaylistResults } from '../../store/selectors';

const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'song' : 'songs'}`;

/** Choose playlists, then download one CSV for TuneMyMusic. */
export function ExportPlaylistsDialog({ onClose }: { onClose: () => void }) {
  const catalog = useAppSelector((state) => state.catalog);
  const playlists = sortedPlaylists(useAppSelector((state) => state.user.playlists));
  const results = useAppSelector(selectPlaylistResults);
  const sizeOf = (id: PlaylistId) => results[id]?.songIds.length ?? 0;
  // Everything with songs starts ticked; an empty playlist cannot be exported.
  const [ticked, setTicked] = useState<ReadonlySet<PlaylistId>>(
    () => new Set(playlists.filter((playlist) => sizeOf(playlist.id) > 0).map((playlist) => playlist.id)),
  );
  const chosen = playlists.filter((playlist) => ticked.has(playlist.id));

  const download = () => {
    const text = tuneMyMusicCsv(
      catalog,
      chosen.map((playlist) => ({ name: playlist.name, songIds: results[playlist.id]?.songIds ?? [] })),
    );
    downloadText(TUNE_MY_MUSIC_FILENAME, text, 'text/csv;charset=utf-8');
    onClose();
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Export Playlists</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {playlists.length === 0 ? (
          <Typography color="text.secondary">You have no playlists yet.</Typography>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column' }}>
            {playlists.map((playlist) => {
              const size = sizeOf(playlist.id);
              return (
                <Box key={playlist.id} sx={{ display: 'flex', alignItems: 'center' }}>
                  <FormControlLabel
                    sx={{ flex: 1, mr: 0 }}
                    disabled={size === 0}
                    label={playlist.name}
                    control={
                      <Checkbox
                        size="small"
                        checked={ticked.has(playlist.id)}
                        onChange={(_event, on) => {
                          const next = new Set(ticked);
                          if (on) next.add(playlist.id);
                          else next.delete(playlist.id);
                          setTicked(next);
                        }}
                      />
                    }
                  />
                  <Typography color="text.secondary">{size === 0 ? 'empty' : count(size)}</Typography>
                </Box>
              );
            })}
          </Box>
        )}
        <Alert severity="info">
          Upload the file to TuneMyMusic to create these playlists in Spotify. Uploading again creates them a second
          time, so delete the old copies in Spotify first.
        </Alert>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="text" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="contained" disabled={chosen.length === 0} onClick={download}>
          Export {chosen.length === 1 ? '1 playlist' : `${chosen.length} playlists`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
