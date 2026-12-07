import MusicNoteRounded from '@mui/icons-material/MusicNoteRounded';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

/** "Song Psychic" with the "i" drawn as a music note. */
export function Logo() {
  return (
    <Typography
      component="span"
      role="img"
      aria-label="Song Psychic"
      sx={{ fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}
    >
      Song Psych
      <Box
        component={MusicNoteRounded}
        aria-hidden
        sx={{ color: 'primary.main', fontSize: '1.2em', verticalAlign: '-0.2em', mx: '-0.22em' }}
      />
      c
    </Typography>
  );
}
