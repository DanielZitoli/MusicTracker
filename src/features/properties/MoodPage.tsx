import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import MinusIcon from '@mui/icons-material/RemoveRounded';
import PlusIcon from '@mui/icons-material/AddRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { useAppSelector } from '../../app/store';
import { SongTable } from '../../components/SongTable';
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

export function MoodPage() {
  const { moodId } = useParams();
  const mood = useAppSelector((state) => state.user.moods[moodId ?? '']);
  // This also covers a mood just deleted, or an add that was undone.
  if (!mood) return <Navigate to="/properties" replace />;
  return <MoodDetails key={mood.id} mood={mood} />;
}

function MoodDetails({ mood }: { mood: MoodDef }) {
  const edit = useEditUser();
  const navigate = useNavigate();
  const isNew = (useLocation().state as { isNew?: boolean } | null)?.isNew === true;
  const [deleting, setDeleting] = useState(false);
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

      <NameField key={mood.name} mood={mood} autoFocus={isNew} />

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

      {anyOn ? (
        <Typography color="text.secondary">Every song, best fit first. Songs without audio features have no score.</Typography>
      ) : (
        <Typography color="text.secondary">Turn a feature on above to score your songs for this mood.</Typography>
      )}
      <SongTable songIds={ranked} viewKey={`mood:${mood.id}`} defaultColumns={defaultColumns} searchable />

      <Box>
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

/** The title, edited in place. Saves on Enter or when focus leaves, so a rename is one undo step. */
function NameField({ mood, autoFocus }: { mood: MoodDef; autoFocus: boolean }) {
  const edit = useEditUser();
  const [name, setName] = useState(mood.name);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const save = () => setError(edit(`Renamed ${mood.name}`, (user) => renameMood(user, mood.id, name)));
  // A new mood opens with its name selected, ready to be typed over.
  useEffect(() => {
    if (!autoFocus) return;
    input.current?.focus();
    input.current?.select();
  }, [autoFocus]);

  return (
    <TextField
      variant="standard"
      value={name}
      error={error !== null}
      helperText={error}
      inputRef={input}
      onChange={(event) => setName(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
      }}
      slotProps={{
        htmlInput: { 'aria-label': 'Mood name', style: { fontSize: '2rem', fontWeight: 700 } },
      }}
      sx={{ alignSelf: 'flex-start', minWidth: 300 }}
    />
  );
}
