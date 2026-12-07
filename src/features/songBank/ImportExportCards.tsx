import HelpOutlineIcon from '@mui/icons-material/HelpOutlineRounded';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';

const CARDS = [
  { title: 'Import Library', help: 'Add songs from an Exportify zip or CSV files.' },
  { title: 'Export Tags', help: 'Download a CSV and tagging guide to give to an AI assistant.' },
  { title: 'Import Tags', help: 'Load the tags the AI assistant sends back.' },
  { title: 'Export Playlists', help: 'Download a TuneMyMusic CSV to recreate playlists in Spotify.' },
];

export function ImportExportCards({ onImportLibrary }: { onImportLibrary: () => void }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
      {CARDS.map((card, index) => {
        const available = index === 0;
        return (
          <Card key={card.title} sx={{ position: 'relative' }}>
            <CardActionArea disabled={!available} onClick={onImportLibrary} sx={{ p: 2.5, height: '100%' }}>
              <Typography sx={{ fontWeight: 700, pr: 3 }} color={available ? 'text.primary' : 'text.secondary'}>
                {card.title}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {available ? 'Exportify zip or CSV' : 'Coming later'}
              </Typography>
            </CardActionArea>
            <Tooltip title={card.help}>
              <IconButton size="small" aria-label={`About ${card.title}`} sx={{ position: 'absolute', top: 8, right: 8 }}>
                <HelpOutlineIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Card>
        );
      })}
    </Box>
  );
}
