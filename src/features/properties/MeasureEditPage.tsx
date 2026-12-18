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
import Alert from '@mui/material/Alert';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { useAppSelector } from '../../app/store';
import { EditableTitle } from '../../components/EditableTitle';
import { SongPicker } from '../../components/SongPicker';
import { SongPreview } from '../../components/SongPreview';
import { FormDialog } from '../../components/dialogs';
import { MEASURE_FEATURES, METRIC_LABELS } from '../../domain/features';
import { deleteMeasure, playlistsUsingMeasure, renameMeasure, setWeight } from '../../domain/measures';
import { MAX_WEIGHT, MIN_WEIGHT } from '../../domain/moods';
import type { SimilarityMeasure, SongId } from '../../domain/types';
import { useEditUser } from '../../store/useEditUser';
import { useSimilar } from './useSimilar';

export function MeasureEditPage() {
  const { measureId } = useParams();
  const measure = useAppSelector((state) => state.user.similarityMeasures[measureId ?? '']);
  // This also covers a measure just deleted, or an add that was undone.
  if (!measure) return <Navigate to="/properties" replace />;
  return <MeasureEditor key={measure.id} measure={measure} />;
}

function MeasureEditor({ measure }: { measure: SimilarityMeasure }) {
  const edit = useEditUser();
  const navigate = useNavigate();
  const isNew = (useLocation().state as { isNew?: boolean } | null)?.isNew === true;
  const user = useAppSelector((state) => state.user);
  const [deleting, setDeleting] = useState(false);
  const [pickedId, setPickedId] = useState<SongId | null>(null);
  const similar = useSimilar(measure, pickedId);
  const anyOn = Object.keys(measure.weights).length > 0;
  const using = playlistsUsingMeasure(user, measure.id);
  const change = (fn: (u: typeof user) => typeof user) => edit(`Changed ${measure.name}`, fn);

  return (
    <Stack spacing={3}>
      <Box>
        <Button variant="text" component={Link} to="/properties" startIcon={<ArrowBackIcon />}>
          Properties
        </Button>
      </Box>

      <EditableTitle
        key={measure.name}
        name={measure.name}
        label="Measure name"
        autoFocus={isNew}
        onSave={(name) => edit(`Renamed ${measure.name}`, (u) => renameMeasure(u, measure.id, name))}
      />

      <Card sx={{ p: 3 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Choose what makes two songs alike. A higher weight counts for more.
        </Typography>
        <Stack spacing={2}>
          {MEASURE_FEATURES.map((feature) => {
            const label = METRIC_LABELS[feature];
            const weight = measure.weights[feature];
            const on = weight !== undefined;
            return (
              <Box key={feature} sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                <Typography sx={{ width: 130, fontWeight: 700 }}>{label}</Typography>
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  aria-label={`${label} for ${measure.name}`}
                  value={on ? 'on' : 'off'}
                  onChange={(_event, next: 'on' | 'off' | null) =>
                    next && change((u) => setWeight(u, measure.id, feature, next === 'on' ? MIN_WEIGHT : null))
                  }
                >
                  <ToggleButton value="off">Off</ToggleButton>
                  <ToggleButton value="on">On</ToggleButton>
                </ToggleButtonGroup>
                {on && (
                  <Box sx={{ display: 'flex', alignItems: 'center' }} role="group" aria-label={`${label} weight`}>
                    <IconButton
                      size="small"
                      aria-label={`Lower the ${label} weight`}
                      disabled={weight <= MIN_WEIGHT}
                      onClick={() => change((u) => setWeight(u, measure.id, feature, weight - 1))}
                    >
                      <MinusIcon fontSize="small" />
                    </IconButton>
                    <Typography sx={{ minWidth: 32, textAlign: 'center' }}>{weight}×</Typography>
                    <IconButton
                      size="small"
                      aria-label={`Raise the ${label} weight`}
                      disabled={weight >= MAX_WEIGHT}
                      onClick={() => change((u) => setWeight(u, measure.id, feature, weight + 1))}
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
        <Typography sx={{ fontWeight: 700, mb: 1 }}>Try it: songs most like…</Typography>
        <SongPicker label="Song" value={pickedId} onChange={setPickedId} />
        <Box sx={{ mt: 2 }}>
          {!pickedId && <Typography color="text.secondary">Pick a song to see its closest matches while you change the weights.</Typography>}
          {pickedId && !anyOn && <Typography color="text.secondary">Turn a feature on to compare songs.</Typography>}
          {pickedId && anyOn && similar && (
            <SongPreview songIds={similar.songIds} scores={similar.scores} emptyText="No other songs." />
          )}
        </Box>
      </Box>

      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
        <Button variant="contained" component={Link} to={`/properties/measures/${measure.id}`}>
          Done
        </Button>
        <Button color="error" onClick={() => setDeleting(true)}>
          Delete measure
        </Button>
      </Box>

      {deleting && (
        <FormDialog
          title={`Delete ${measure.name}?`}
          confirmLabel="Delete"
          onClose={() => setDeleting(false)}
          onSubmit={() => {
            const problem = edit(`Deleted measure ${measure.name}`, (u) => deleteMeasure(u, measure.id));
            if (!problem) void navigate('/properties');
            return problem;
          }}
        >
          <Typography>The measure will be removed. Undo brings it back.</Typography>
          {using.length > 0 && (
            <Alert severity="warning">
              Used by {using.map((playlist) => playlist.name).join(', ')}. Those playlists show newest first until you pick another measure.
            </Alert>
          )}
        </FormDialog>
      )}
    </Stack>
  );
}
