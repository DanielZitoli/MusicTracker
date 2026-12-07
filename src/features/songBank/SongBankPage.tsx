import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useAppSelector } from '../../app/store';
import { selectSongIds } from '../../store/selectors';
import { ImportExportCards } from './ImportExportCards';
import { UploadArea } from './UploadArea';
import { useImport } from './useImport';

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
          <Typography variant="h1">Song Bank</Typography>
          <Typography color="text.secondary">{songIds.length.toLocaleString()} songs</Typography>
        </>
      )}
      {importer.elements}
    </Stack>
  );
}
