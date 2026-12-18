import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useAppSelector } from '../../app/store';
import { SongTable } from '../../components/SongTable';
import { GENRE_ID, LANGUAGE_ID } from '../../domain/builtins';
import type { SongId } from '../../domain/types';
import { selectSongIds } from '../../store/selectors';
import { BulkTagDialog } from './BulkTagDialog';
import { ExportTagsDialog } from './ExportTagsDialog';
import { FilterBar } from './FilterBar';
import { ImportExportCards } from './ImportExportCards';
import { ImportExportHelp } from './ImportExportHelp';
import { ImportTagsDialog } from './ImportTagsDialog';
import { PlaylistPickDialog } from './PlaylistPickDialog';
import { UploadArea } from './UploadArea';
import { useFilteredSongs } from './useFilteredSongs';
import { useImport } from './useImport';

const DEFAULT_COLUMNS = ['title', 'artist', GENRE_ID, LANGUAGE_ID, 'dateAdded', 'energy'];

export function SongBankPage() {
  const songIds = useAppSelector(selectSongIds);
  const importer = useImport();
  const filtered = useFilteredSongs();
  const [selected, setSelected] = useState<SongId[]>([]);
  const [tagging, setTagging] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importingTags, setImportingTags] = useState(false);
  const [playlistAction, setPlaylistAction] = useState<'add' | 'remove' | null>(null);
  const hasPlaylists = useAppSelector((state) => Object.keys(state.user.playlists).length > 0);

  return (
    <Stack spacing={3}>
      {importer.errors.map((error) => (
        <Alert key={error.filename} severity="error">
          {error.filename}: {error.message}
        </Alert>
      ))}

      {songIds.length === 0 ? (
        <UploadArea onChoose={importer.chooseFiles} onDrop={(files) => void importer.readFiles(files)} />
      ) : (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Typography variant="h2">Import / Export</Typography>
            <ImportExportHelp />
          </Box>
          <ImportExportCards
            onImportLibrary={importer.chooseFiles}
            onExportTags={() => setExporting(true)}
            onImportTags={() => setImportingTags(true)}
          />
          <Typography variant="h2">Song Bank</Typography>
          <FilterBar />
          {selected.length > 0 && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Typography sx={{ fontWeight: 700 }}>{selected.length.toLocaleString()} selected</Typography>
              <Button variant="contained" onClick={() => setTagging(true)}>
                Bulk tag
              </Button>
              {hasPlaylists && (
                <>
                  <Button onClick={() => setPlaylistAction('add')}>Add to playlist…</Button>
                  <Button onClick={() => setPlaylistAction('remove')}>Remove from playlist…</Button>
                </>
              )}
            </Box>
          )}
          <SongTable
            songIds={filtered.songIds}
            viewKey="songBank"
            defaultColumns={DEFAULT_COLUMNS}
            searchable
            selectable
            onSelectionChange={setSelected}
            dateAddedSourceId={filtered.sourceId}
          />
        </>
      )}
      {tagging && <BulkTagDialog songIds={selected} onClose={() => setTagging(false)} />}
      {exporting && <ExportTagsDialog selectedIds={selected} onClose={() => setExporting(false)} />}
      {importingTags && <ImportTagsDialog onClose={() => setImportingTags(false)} />}
      {playlistAction && <PlaylistPickDialog mode={playlistAction} songIds={selected} onClose={() => setPlaylistAction(null)} />}
      {importer.elements}
    </Stack>
  );
}
