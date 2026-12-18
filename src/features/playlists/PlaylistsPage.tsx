import AddIcon from '@mui/icons-material/AddRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAppDispatch, useAppSelector } from '../../app/store';
import { FormDialog } from '../../components/dialogs';
import { removeSources } from '../../domain/importMerge';
import { createPlaylist, sortedPlaylists } from '../../domain/playlists';
import type { Source } from '../../domain/types';
import { ExportPlaylistsDialog } from './ExportPlaylistsDialog';
import { sourceRemoved } from '../../store/catalogSlice';
import { selectPlaylistResults } from '../../store/selectors';
import { filtersChanged } from '../../store/uiSlice';
import { useEditUser } from '../../store/useEditUser';

const GRID = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 2 } as const;

export function PlaylistsPage() {
  const catalog = useAppSelector((state) => state.catalog);
  const playlists = useAppSelector((state) => state.user.playlists);
  const results = useAppSelector(selectPlaylistResults);
  const edit = useEditUser();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [removing, setRemoving] = useState<Source | null>(null);
  const [exporting, setExporting] = useState(false);

  const sources = Object.values(catalog.sources).sort((a, b) => a.name.localeCompare(b.name));
  const cards = sortedPlaylists(playlists);

  const addPlaylist = () => {
    let id = '';
    const problem = edit('Added a playlist', (user) => {
      const created = createPlaylist(user);
      id = created.id;
      return created.user;
    });
    if (!problem) void navigate(`/playlists/${id}/edit`, { state: { isNew: true } });
  };

  /** The Song Bank, showing only this source. */
  const openSource = (source: Source) => {
    dispatch(filtersChanged([{ field: { kind: 'meta', key: 'source' }, op: 'anyOf', values: [source.id] }]));
    void navigate('/');
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <section>
        <Typography variant="h2" sx={{ mb: 1.5 }}>
          Sources
        </Typography>
        {sources.length === 0 ? (
          <Typography color="text.secondary">Import your Exportify playlists on the Song Bank to see them here.</Typography>
        ) : (
          <Box sx={GRID}>
            {sources.map((source) => (
              <Card key={source.id} sx={{ display: 'flex', flexDirection: 'column' }}>
                <CardActionArea onClick={() => openSource(source)} sx={{ p: 2.5, flex: 1 }}>
                  <Typography sx={{ fontWeight: 700 }}>{source.name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {source.entries.length.toLocaleString()} songs
                  </Typography>
                </CardActionArea>
                <Box sx={{ px: 1, pb: 0.5 }}>
                  <Button size="small" variant="text" color="error" onClick={() => setRemoving(source)}>
                    Remove
                  </Button>
                </Box>
              </Card>
            ))}
          </Box>
        )}
      </section>

      <section>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
          <Typography variant="h2" sx={{ flex: 1 }}>
            Playlists
          </Typography>
          <Button startIcon={<AddIcon />} onClick={addPlaylist}>
            New playlist
          </Button>
          <Button onClick={() => setExporting(true)} disabled={cards.length === 0}>
            Export playlists
          </Button>
        </Box>
        {cards.length === 0 ? (
          <Typography color="text.secondary">
            A smart playlist picks songs by rules, such as a genre and an energy range. Make one with New playlist.
          </Typography>
        ) : (
          <Box sx={GRID}>
            {cards.map((playlist) => {
              const result = results[playlist.id];
              return (
                <Card key={playlist.id}>
                  <CardActionArea component={Link} to={`/playlists/${playlist.id}`} sx={{ p: 2.5, height: '100%' }}>
                    <Typography sx={{ fontWeight: 700 }}>{playlist.name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {(result?.songIds.length ?? 0).toLocaleString()} songs
                    </Typography>
                    {playlist.description && (
                      <Typography variant="body2" color="text.secondary" noWrap>
                        {playlist.description}
                      </Typography>
                    )}
                    {(result?.brokenRows ?? 0) > 0 && (
                      <Typography variant="body2" color="error">
                        {result?.brokenRows} {result?.brokenRows === 1 ? 'row needs' : 'rows need'} fixing
                      </Typography>
                    )}
                  </CardActionArea>
                </Card>
              );
            })}
          </Box>
        )}
      </section>

      {exporting && <ExportPlaylistsDialog onClose={() => setExporting(false)} />}
      {removing && (
        <RemoveSourceDialog
          source={removing}
          onClose={() => setRemoving(null)}
          onRemove={() => dispatch(sourceRemoved(removing.id))}
        />
      )}
    </Box>
  );
}

function RemoveSourceDialog({ source, onClose, onRemove }: { source: Source; onClose: () => void; onRemove: () => void }) {
  const catalog = useAppSelector((state) => state.catalog);
  const playlists = useAppSelector((state) => state.user.playlists);
  const leaving = Object.keys(catalog.songs).length - Object.keys(removeSources(catalog, [source.id]).songs).length;
  const using = Object.values(playlists).filter((playlist) =>
    playlist.rules.some((row) => row.some((pill) => pill.field.kind === 'meta' && pill.field.key === 'source' && pill.op === 'anyOf' && pill.values.includes(source.id))),
  );
  return (
    <FormDialog
      title={`Remove ${source.name}?`}
      confirmLabel="Remove"
      onClose={onClose}
      onSubmit={() => {
        onRemove();
        return null;
      }}
    >
      <Typography>
        {leaving.toLocaleString()} {leaving === 1 ? 'song' : 'songs'} will leave your library. Their tags are kept. This cannot be
        undone, but importing the file again brings them back.
      </Typography>
      {using.length > 0 && (
        <Alert severity="warning">
          Used by {using.map((playlist) => playlist.name).join(', ')}. Those rows will need fixing.
        </Alert>
      )}
    </FormDialog>
  );
}
