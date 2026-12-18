import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useAppSelector } from '../../app/store';
import { SongPicker } from '../../components/SongPicker';
import { SongTable } from '../../components/SongTable';
import { measureWords } from '../../domain/measures';
import type { SimilarityMeasure, SongId } from '../../domain/types';
import { useSimilar } from './useSimilar';

const DEFAULT_COLUMNS = ['title', 'score', 'artist', 'album', 'energy', 'valence', 'danceability'];

/** A similarity measure as it is used: pick a song and see which songs are most like it. */
export function MeasurePage() {
  const { measureId } = useParams();
  const measure = useAppSelector((state) => state.user.similarityMeasures[measureId ?? '']);
  // This also covers a measure just deleted, or an add that was undone.
  if (!measure) return <Navigate to="/properties" replace />;
  return <MeasureView key={measure.id} measure={measure} />;
}

function MeasureView({ measure }: { measure: SimilarityMeasure }) {
  const [pickedId, setPickedId] = useState<SongId | null>(null);
  const similar = useSimilar(measure, pickedId);
  const anyOn = Object.keys(measure.weights).length > 0;
  const allUnknown = similar !== null && [...similar.scores.values()].every((score) => score === null);

  return (
    <Stack spacing={3}>
      <Box>
        <Button variant="text" component={Link} to="/properties" startIcon={<ArrowBackIcon />}>
          Properties
        </Button>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h1">{measure.name}</Typography>
          <Typography color="text.secondary">
            {anyOn ? measureWords(measure) : 'No features on yet. Edit the measure to turn one on.'}
          </Typography>
        </Box>
        <Button component={Link} to={`/properties/measures/${measure.id}/edit`}>
          Edit
        </Button>
      </Box>

      <Box>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>Songs most like…</Typography>
        <SongPicker label="Song" value={pickedId} onChange={setPickedId} />
      </Box>

      {!pickedId && <Typography color="text.secondary">Pick a song to see the songs most like it.</Typography>}
      {pickedId && !anyOn && <Typography color="text.secondary">Turn a feature on to compare songs.</Typography>}
      {pickedId && anyOn && allUnknown && (
        <Typography color="text.secondary">
          The song you picked has no value for one of the features, so nothing can be compared with it.
        </Typography>
      )}
      {similar && (
        <SongTable
          songIds={similar.songIds}
          viewKey={`measure:${measure.id}`}
          defaultColumns={DEFAULT_COLUMNS}
          searchable
          scores={{ label: 'Similarity', values: similar.scores }}
        />
      )}
    </Stack>
  );
}
