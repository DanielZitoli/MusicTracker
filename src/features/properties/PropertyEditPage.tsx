import ArrowBackIcon from '@mui/icons-material/ArrowBackRounded';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useAppSelector } from '../../app/store';
import { FormDialog } from '../../components/dialogs';
import { isBuiltIn } from '../../domain/builtins';
import {
  countAdjusted,
  countMultiValued,
  deleteProperty,
  playlistsUsing,
  renameProperty,
  setMulti,
  setNumberFormat,
} from '../../domain/properties';
import type { PropertyDef } from '../../domain/types';
import { selectSongIds } from '../../store/selectors';
import { useEditUser } from '../../store/useEditUser';
import { TYPE_LABELS } from './NewPropertyDialog';
import { NumberFormatFields, toDraft, toFormat } from './NumberFormatFields';
import { OptionList } from './OptionList';

export function PropertyEditPage() {
  const { propertyId } = useParams();
  const def = useAppSelector((state) => state.user.properties[propertyId ?? '']);
  // Genre is edited on the Properties tab itself. This also covers a property just deleted or undone.
  if (!def || def.type === 'tree') return <Navigate to="/properties" replace />;
  return <PropertyDetails key={def.id} def={def} />;
}

function PropertyDetails({ def }: { def: Exclude<PropertyDef, { type: 'tree' }> }) {
  const edit = useEditUser();
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.user);
  const songIds = useAppSelector(selectSongIds);
  const [deleting, setDeleting] = useState(false);
  const [toSingle, setToSingle] = useState(false);
  const builtIn = isBuiltIn(def.id);
  const tagged = songIds.filter((id) => user.tags[id]?.[def.id] !== undefined).length;
  const playlists = playlistsUsing(user, def.id);

  const changeMulti = (multi: boolean) => {
    if (!multi && countMultiValued(user, def.id, songIds) > 0) setToSingle(true);
    else edit(`Changed ${def.name}`, (u) => setMulti(u, def.id, multi));
  };

  return (
    <Stack spacing={3}>
      <Box>
        <Button variant="text" component={Link} to="/properties" startIcon={<ArrowBackIcon />}>
          Properties
        </Button>
      </Box>
      <Box>
        <Typography variant="h1">{def.name}</Typography>
        <Typography color="text.secondary">
          {TYPE_LABELS[def.type]} · {tagged.toLocaleString()} songs tagged
        </Typography>
      </Box>

      <Card sx={{ p: 3 }}>
        <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
          {!builtIn && <NameField key={def.name} def={def} />}
          {def.type === 'select' && (
            <FormControlLabel
              label="A song can have several"
              control={<Switch checked={def.multi} onChange={(_event, checked) => changeMulti(checked)} />}
            />
          )}
          {def.type === 'number' && <NumberSettings key={`${def.integer}:${def.min}:${def.max}`} def={def} />}
          {def.type === 'boolean' && <Typography color="text.secondary">Songs are tagged Yes or No.</Typography>}
        </Stack>
      </Card>

      {def.type === 'select' && (
        <Card sx={{ p: 3 }}>
          <OptionList propertyId={def.id} />
        </Card>
      )}

      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
        <Button variant="contained" component={Link} to={`/properties/${def.id}`}>
          Done
        </Button>
        {!builtIn && (
          <Button color="error" onClick={() => setDeleting(true)}>
            Delete property
          </Button>
        )}
      </Box>

      {deleting && (
        <FormDialog
          title={`Delete ${def.name}?`}
          confirmLabel="Delete"
          onClose={() => setDeleting(false)}
          onSubmit={() => {
            const problem = edit(`Deleted property ${def.name}`, (u) => deleteProperty(u, def.id));
            if (!problem) void navigate('/properties');
            return problem;
          }}
        >
          <Typography>{tagged.toLocaleString()} tagged songs will lose it.</Typography>
          {playlists.length > 0 && (
            <Alert severity="warning">
              Used by {playlists.map((playlist) => playlist.name).join(', ')}. Those playlists will be empty until fixed.
            </Alert>
          )}
        </FormDialog>
      )}
      {toSingle && (
        <FormDialog
          title="Keep only one value?"
          confirmLabel="Keep the first"
          onClose={() => setToSingle(false)}
          onSubmit={() => edit(`Changed ${def.name}`, (u) => setMulti(u, def.id, false))}
        >
          <Typography>
            {countMultiValued(user, def.id, songIds).toLocaleString()} songs have more than one. Each keeps its first.
          </Typography>
        </FormDialog>
      )}
    </Stack>
  );
}

/** Saves on Enter or when focus leaves, so renaming is a single undo step. */
function NameField({ def }: { def: PropertyDef }) {
  const edit = useEditUser();
  const [name, setName] = useState(def.name);
  const [error, setError] = useState<string | null>(null);
  const save = () => setError(edit(`Renamed ${def.name}`, (u) => renameProperty(u, def.id, name)));

  return (
    <TextField
      label="Name"
      value={name}
      error={error !== null}
      helperText={error}
      onChange={(event) => setName(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Enter') save();
      }}
    />
  );
}

function NumberSettings({ def }: { def: PropertyDef & { type: 'number' } }) {
  const edit = useEditUser();
  const user = useAppSelector((state) => state.user);
  const songIds = useAppSelector(selectSongIds);
  const [draft, setDraft] = useState(() => toDraft(def));
  const [error, setError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState<number | null>(null);

  const format = toFormat(draft);
  const apply = () => edit(`Changed ${def.name}`, (u) => setNumberFormat(u, def.id, format));

  const save = () => {
    const sensible = format.min === null || format.max === null || format.min < format.max;
    const changed = sensible ? countAdjusted(user, def.id, format, songIds) : 0;
    if (changed > 0) setAdjusting(changed);
    else setError(apply());
  };

  return (
    <Box>
      <NumberFormatFields value={draft} onChange={setDraft} />
      <Button onClick={save} sx={{ mt: 2 }}>
        Save
      </Button>
      {error && (
        <Alert severity="error" sx={{ mt: 1 }}>
          {error}
        </Alert>
      )}
      {adjusting !== null && (
        <FormDialog title="Change existing values?" confirmLabel="Change them" onClose={() => setAdjusting(null)} onSubmit={apply}>
          <Typography>
            {adjusting.toLocaleString()} songs have values that no longer fit. They will be rounded or moved to the
            nearest limit.
          </Typography>
        </FormDialog>
      )}
    </Box>
  );
}
