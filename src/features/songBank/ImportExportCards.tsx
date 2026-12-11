import HelpOutlineIcon from '@mui/icons-material/HelpOutlineRounded';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';

interface Props {
  onImportLibrary: () => void;
  onExportTags: () => void;
  onImportTags: () => void;
}

export function ImportExportCards({ onImportLibrary, onExportTags, onImportTags }: Props) {
  const cards = [
    {
      title: 'Import Library',
      subtitle: 'Exportify zip or CSV',
      help: 'Add songs from an Exportify zip or CSV files.',
      onClick: onImportLibrary,
    },
    {
      title: 'Export Tags',
      subtitle: 'CSV and prompt for an AI',
      help: 'Download a CSV and copy a prompt to give to an AI assistant.',
      onClick: onExportTags,
    },
    {
      title: 'Import Tags',
      subtitle: 'CSV from your AI',
      help: 'Load the tags the AI assistant sends back.',
      onClick: onImportTags,
    },
    { title: 'Export Playlists', help: 'Download a TuneMyMusic CSV to recreate playlists in Spotify.' },
  ];

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
      {cards.map((card) => (
        <Card key={card.title} sx={{ position: 'relative' }}>
          <CardActionArea disabled={!card.onClick} onClick={card.onClick} sx={{ p: 2.5, height: '100%' }}>
            <Typography sx={{ fontWeight: 700, pr: 3 }} color={card.onClick ? 'text.primary' : 'text.secondary'}>
              {card.title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {card.subtitle ?? 'Coming later'}
            </Typography>
          </CardActionArea>
          <Tooltip title={card.help}>
            <IconButton size="small" aria-label={`About ${card.title}`} sx={{ position: 'absolute', top: 8, right: 8 }}>
              <HelpOutlineIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Card>
      ))}
    </Box>
  );
}
