import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useMemo } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useAppSelector } from '../../app/store';
import { SongTable } from '../../components/SongTable';
import { featureState, moodRecipe } from '../../domain/moods';
import { MOOD_FEATURES } from '../../domain/features';
import type { MoodDef } from '../../domain/types';
import { selectMoodScores, selectSongIds } from '../../store/selectors';

/** A mood as it is used: its recipe, and every song ranked by how well it fits. */
export function MoodPage() {
  const { moodId } = useParams();
  const mood = useAppSelector((state) => state.user.moods[moodId ?? '']);
  // This also covers a mood just deleted, or an add that was undone.
  if (!mood) return <Navigate to="/properties" replace />;
  return <MoodView key={mood.id} mood={mood} />;
}

function MoodView({ mood }: { mood: MoodDef }) {
  const songIds = useAppSelector(selectSongIds);
  const scores = useAppSelector(selectMoodScores)[mood.id];
  const anyOn = MOOD_FEATURES.some((feature) => featureState(mood, feature) !== 'off');

  // Best fit first. The table's own sorting can change it, and a third click on a header brings it back.
  const ranked = useMemo(
    () => [...songIds].sort((a, b) => (scores?.get(b) ?? -1) - (scores?.get(a) ?? -1)),
    [songIds, scores],
  );
  const defaultColumns = useMemo(() => ['title', mood.id, 'artist', 'album', 'energy', 'valence', 'danceability'], [mood.id]);

  return (
    <Stack spacing={3}>
      <Box>
        <Button variant="text" component={Link} to="/properties" startIcon={<ArrowBackIcon />}>
          Properties
        </Button>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h1">{mood.name}</Typography>
          <Typography color="text.secondary">
            {anyOn ? moodRecipe(mood) : 'No features on yet. Edit the mood to turn one on.'}
          </Typography>
        </Box>
        <Button component={Link} to={`/properties/moods/${mood.id}/edit`}>
          Edit
        </Button>
      </Box>

      <Typography color="text.secondary">Every song, best fit first. Songs without audio features have no score.</Typography>
      <SongTable songIds={ranked} viewKey={`mood:${mood.id}`} defaultColumns={defaultColumns} searchable />
    </Stack>
  );
}
