import HelpOutlineIcon from '@mui/icons-material/HelpOutlineRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import { useState, type ReactNode } from 'react';

/** The (?) beside the "Import / Export" header. */
export function ImportExportHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton size="small" aria-label="How importing and exporting works" onClick={() => setOpen(true)}>
        <HelpOutlineIcon fontSize="small" />
      </IconButton>
      {open && (
        <Dialog
          open
          onClose={() => setOpen(false)}
          fullWidth
          maxWidth="sm"
          scroll="paper"
          slotProps={{ paper: { sx: { height: 560, maxHeight: '90vh' } } }}
        >
          <DialogTitle>How importing and exporting works</DialogTitle>
          <DialogContent dividers>
            <Section title="1. Bring in your library">
              <Steps>
                <li>Use Exportify, a free website that exports your Spotify playlists, and log in with Spotify.</li>
                <li>Choose the playlists you want, including Liked Songs, and export them as a zip.</li>
                <li>Drop the zip onto Import Library. Each playlist file becomes a source in your library.</li>
              </Steps>
              <Typography>
                Importing again with the same playlist names updates those sources. You see a preview before
                anything changes.
              </Typography>
            </Section>

            <Section title="2. Tag with an AI assistant">
              <Steps>
                <li>
                  Open Export Tags and choose the songs: all of them, the ones you selected in the Song Bank, or the
                  ones missing a property.
                </li>
                <li>
                  For each property choose Fill in (the assistant fills it), Reference only (it can see your tags for
                  context) or Not included.
                </li>
                <li>Download the CSV and copy the prompt.</li>
                <li>
                  In the AI assistant you like, upload the CSV and paste the prompt. A smaller batch, such as a few
                  hundred songs, gives better results than your whole library at once.
                </li>
              </Steps>
              <Typography>
                Exporting sends your song list to whichever assistant you paste it into. Only use one you are happy
                to share it with.
              </Typography>
            </Section>

            <Section title="3. Bring the tags back">
              <Steps>
                <li>The prompt asks the assistant for a new CSV file. Download it.</li>
                <li>Open Import Tags and choose that file.</li>
                <li>
                  Check the summary. For each property, choose to skip it, fill blanks only (keeps tags you already
                  have) or overwrite your tags with the file's.
                </li>
                <li>Press Apply. Undo reverses the whole import in one step.</li>
              </Steps>
              <Typography>
                Values that are not in your lists are skipped and shown in the summary. Add them to the property and
                import the file again to take them.
              </Typography>
            </Section>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button variant="contained" onClick={() => setOpen(false)}>
              Close
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box sx={{ '&:not(:last-child)': { mb: 3 }, display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
      {children}
    </Box>
  );
}

function Steps({ children }: { children: ReactNode }) {
  return (
    <Box component="ol" sx={{ m: 0, pl: 2.5, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {children}
    </Box>
  );
}
