import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

interface Props {
  onChoose: () => void;
  onDrop: (files: File[]) => void;
}

/** Shown while the library is empty. */
export function UploadArea({ onChoose, onDrop }: Props) {
  return (
    <Box
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onDrop([...event.dataTransfer.files]);
      }}
      sx={{ border: '2px dashed', borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper', p: 6, textAlign: 'center' }}
    >
      <Typography variant="h2">Add your songs</Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
        Export your playlists from Exportify, then drop the zip or CSV files here.
      </Typography>
      <Button variant="contained" onClick={onChoose}>
        Choose files
      </Button>
    </Box>
  );
}
