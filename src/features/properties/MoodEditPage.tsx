import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import MinusIcon from '@mui/icons-material/RemoveRounded';
import PlusIcon from '@mui/icons-material/AddRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { useAppSelector } from '../../app/store';
import { EditableTitle } from '../../components/EditableTitle';
import { SongPreview } from '../../components/SongPreview';
import { FormDialog } from '../../components/dialogs';
import { FEATURES, MOOD_FEATURES } from '../../domain/features';
import {
  deleteMood,
  featureState,
  MAX_WEIGHT,
  MIN_WEIGHT,
  renameMood,
  setFeatureState,
  setFeatureWeight,
  type FeatureState,
} from '../../domain/moods';
import type { MoodDef, MoodFeature } from '../../domain/types';
import { selectMoodScores, selectSongIds } from '../../store/selectors';
import { useEditUser } from '../../store/useEditUser';

const STATE_LABELS = (feature: MoodFeature): Record<FeatureState, string> =>
  feature === 'mode' ? { low: 'Minor', off: 'Off', high: 'Major' } : { low: 'Low', off: 'Off', high: 'High' };

const featureLabel = (feature: MoodFeature) => (feature === 'mode' ? 'Mode' : FEATURES[feature].label);

export function MoodEditPage() {
  const { moodId } = useParams();
  const mood = useAppSelector((state) => state.user.moods[moodId ?? '']);
  // This also covers a mood just deleted, or an add that was undone.
  if (!mood) return <Navigate to="/properties" replace />;
  return <MoodEditor key={mood.id} mood={mood} />;
}

function MoodEditor({ mood }: { mood: MoodDef }) {
  const edit = useEditUser();
  const navigate = useNavigate();
  const isNew = (useLocation().state as { isNew?: boolean } | null)?.isNew === true;
  const [deleting, setDeleting] = useState(false);
  const songIds = useAppSelector(selectSongIds);
  const scores = useAppSelector(selectMoodScores)[mood.id];
  const anyOn = MOOD_FEATURES.some((feature) => featureState(mood, feature) !== 'off');

  // Best fit first, so the page shows what the pills do while they are changed.
  const ranked = useMemo(
    () => [...songIds].sort((a, b) => (scores?.get(b) ?? -1) - (scores?.get(a) ?? -1)),
    [songIds, scores],
  );

  return (
    <Stack spacing={3}>
      <Box>
        <Button variant="text" component={Link} to="/properties" startIcon={<ArrowBackIcon />}>
          Properties
        </Button>
      </Box>

      <EditableTitle
        key={mood.name}
        name={mood.name}
        label="Mood name"
        autoFocus={isNew}
        onSave={(name) => edit(`Renamed ${mood.name}`, (user) => renameMood(user, mood.id, name))}
      />

      <Card sx={{ p: 3 }}>
        <Stack spacing={2}>
          {MOOD_FEATURES.map((feature) => {
            const state = featureState(mood, feature);
            const labels = STATE_LABELS(feature);
            const weight = mood.weights[feature] ?? MIN_WEIGHT;
            return (
              <Box key={feature} sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                <Typography sx={{ width: 130, fontWeight: 700 }}>{featureLabel(feature)}</Typography>
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  aria-label={`${featureLabel(feature)} for ${mood.name}`}
                  value={state}
                  onChange={(_event, next: FeatureState | null) =>
                    next &&
                    edit(`Changed ${mood.name}`, (user) => setFeatureState(user, mood.id, feature, next))
                  }
                >
                  {(['low', 'off', 'high'] as const).map((option) => (
                    <ToggleButton key={option} value={option}>
                      {labels[option]}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
                {state !== 'off' && (
                  <Box sx={{ display: 'flex', alignItems: 'center' }} role="group" aria-label={`${featureLabel(feature)} weight`}>
                    <IconButton
                      size="small"
                      aria-label={`Lower the ${featureLabel(feature)} weight`}
                      disabled={weight <= MIN_WEIGHT}
                      onClick={() => edit(`Changed ${mood.name}`, (user) => setFeatureWeight(user, mood.id, feature, weight - 1))}
                    >
                      <MinusIcon fontSize="small" />
                    </IconButton>
                    <Typography sx={{ minWidth: 32, textAlign: 'center' }}>{weight}×</Typography>
                    <IconButton
                      size="small"
                      aria-label={`Raise the ${featureLabel(feature)} weight`}
                      disabled={weight >= MAX_WEIGHT}
                      onClick={() => edit(`Changed ${mood.name}`, (user) => setFeatureWeight(user, mood.id, feature, weight + 1))}
                    >
                      <PlusIcon fontSize="small" />
                    </IconButton>
                  </Box>
                )}
              </Box>
            );
          })}
        </Stack>
      </Card>

      <Box>
        <Typography sx={{ fontWeight: 700, mb: 1 }}>Best fits</Typography>
        {anyOn ? (
          <SongPreview songIds={ranked} scores={scores} emptyText="No songs yet." />
        ) : (
          <Typography color="text.secondary">Turn a feature on above to score your songs for this mood.</Typography>
        )}
      </Box>

      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
        <Button variant="contained" component={Link} to={`/properties/moods/${mood.id}`}>
          Done
        </Button>
        <Button color="error" onClick={() => setDeleting(true)}>
          Delete mood
        </Button>
      </Box>

      {deleting && (
        <FormDialog
          title={`Delete ${mood.name}?`}
          confirmLabel="Delete"
          onClose={() => setDeleting(false)}
          onSubmit={() => {
            const problem = edit(`Deleted mood ${mood.name}`, (user) => deleteMood(user, mood.id));
            if (!problem) void navigate('/properties');
            return problem;
          }}
        >
          <Typography>
            The mood and its scores will be removed. Undo brings it back.
          </Typography>
        </FormDialog>
      )}
    </Stack>
  );
}
