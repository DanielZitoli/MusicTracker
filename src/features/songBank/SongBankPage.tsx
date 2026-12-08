import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useAppSelector } from '../../app/store';
import { SongTable } from '../../components/SongTable';
import { GENRE_ID, LANGUAGE_ID } from '../../domain/builtins';
import { selectSongIds } from '../../store/selectors';
import { ImportExportCards } from './ImportExportCards';
import { UploadArea } from './UploadArea';
import { useImport } from './useImport';

const DEFAULT_COLUMNS = ['title', 'artist', GENRE_ID, LANGUAGE_ID, 'dateAdded', 'energy'];

export function SongBankPage() {
  const songIds = useAppSelector(selectSongIds);
  const importer = useImport();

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
          <Typography variant="h2">Import / Export</Typography>
          <ImportExportCards onImportLibrary={importer.chooseFiles} />
          <Typography variant="h2">Song Bank</Typography>
          <SongTable songIds={songIds} viewKey="songBank" defaultColumns={DEFAULT_COLUMNS} />
        </>
      )}
      {importer.elements}
    </Stack>
  );
}
