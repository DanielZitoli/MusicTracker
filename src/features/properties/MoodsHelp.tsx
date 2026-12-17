import HelpOutlineIcon from '@mui/icons-material/HelpOutlineRounded';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';

/** The (?) beside the "Moods" header. */
export function MoodsHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton size="small" aria-label="How moods work" onClick={() => setOpen(true)}>
        <HelpOutlineIcon fontSize="small" />
      </IconButton>
      {open && (
        <Dialog open onClose={() => setOpen(false)} fullWidth maxWidth="sm">
          <DialogTitle>How moods work</DialogTitle>
          <DialogContent>
            <Stack spacing={2}>
              <Typography>
                A mood gives every song a score from 0 to 1 for how well it fits. Nothing is tagged by hand: the score
                comes from Spotify's audio features for the song (Energy, Valence, Danceability and Mode).
              </Typography>
              <Typography>
                You say which way each feature should lean. Chill, for example, is Low energy and Low danceability.
                A song with low energy and low danceability scores close to 1; a loud, danceable one scores close to
                0. A weight from 1× to 5× says how much a feature counts: Low danceability ×2 counts twice as much as
                Low energy.
              </Typography>
              <Typography>
                Moods have no cut-off. Sort by a mood to see the best fits first, or filter to a range such as 0.7 and
                up. Songs without audio features have no score and show a dash.
              </Typography>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button variant="text" onClick={() => setOpen(false)}>
              Close
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}
