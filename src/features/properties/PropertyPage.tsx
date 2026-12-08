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
import { TreeEditor } from '../../components/TreeEditor';
import { isBuiltIn } from '../../domain/builtins';
import {
  countMultiValued,
  countOutside,
  deleteProperty,
  playlistsUsing,
  renameProperty,
  setMulti,
  setRange,
  type NumberRange,
} from '../../domain/properties';
import type { PropertyDef } from '../../domain/types';
import { selectSongIds } from '../../store/selectors';
import { useEditUser } from '../../store/useEditUser';
import { TYPE_LABELS } from './NewPropertyDialog';
import { OptionList } from './OptionList';

export function PropertyPage() {
  const { propertyId } = useParams();
  const def = useAppSelector((state) => state.user.properties[propertyId ?? '']);
  // Also covers a property that was just deleted, or removed by undo.
  if (!def) return <Navigate to="/properties" replace />;
  return <PropertyDetails key={def.id} def={def} />;
}

function PropertyDetails({ def }: { def: PropertyDef }) {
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
        <Button component={Link} to="/properties" startIcon={<ArrowBackIcon />}>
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
          {(def.type === 'select' || def.type === 'tree') && (
            <FormControlLabel
              label="A song can have several"
              control={<Switch checked={def.multi} onChange={(_event, checked) => changeMulti(checked)} />}
            />
          )}
          {def.type === 'number' && <RangeFields key={`${def.min}:${def.max}:${def.step}`} def={def} />}
          {def.type === 'boolean' && <Typography color="text.secondary">Songs are tagged Yes or No.</Typography>}
        </Stack>
      </Card>

      {def.type === 'select' && (
        <Card sx={{ p: 3 }}>
          <OptionList propertyId={def.id} />
        </Card>
      )}
      {def.type === 'tree' && (
        <Card sx={{ p: 3 }}>
          <TreeEditor propertyId={def.id} />
        </Card>
      )}

      {!builtIn && (
        <Box>
          <Button color="error" onClick={() => setDeleting(true)}>
            Delete property
          </Button>
        </Box>
      )}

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

function RangeFields({ def }: { def: PropertyDef & { type: 'number' } }) {
  const edit = useEditUser();
  const user = useAppSelector((state) => state.user);
  const songIds = useAppSelector(selectSongIds);
  const [text, setText] = useState({ min: String(def.min), max: String(def.max), step: String(def.step) });
  const [error, setError] = useState<string | null>(null);
  const [clamping, setClamping] = useState<number | null>(null);

  const toNumber = (value: string) => (value.trim() ? Number(value) : Number.NaN);
  const range: NumberRange = { min: toNumber(text.min), max: toNumber(text.max), step: toNumber(text.step) };
  const apply = () => edit(`Changed ${def.name}`, (u) => setRange(u, def.id, range));

  const save = () => {
    const outside = range.min < range.max ? countOutside(user, def.id, range, songIds) : 0;
    if (outside > 0) setClamping(outside);
    else setError(apply());
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
        {(['min', 'max', 'step'] as const).map((key) => (
          <TextField
            key={key}
            type="number"
            label={{ min: 'Minimum', max: 'Maximum', step: 'Step' }[key]}
            value={text[key]}
            onChange={(event) => setText({ ...text, [key]: event.target.value })}
            slotProps={{ htmlInput: { step: 'any' } }}
            sx={{ width: 130 }}
          />
        ))}
        <Button variant="outlined" onClick={save}>
          Save range
        </Button>
      </Box>
      {error && (
        <Alert severity="error" sx={{ mt: 1 }}>
          {error}
        </Alert>
      )}
      {clamping !== null && (
        <FormDialog title="Narrow the range?" confirmLabel="Narrow it" onClose={() => setClamping(null)} onSubmit={apply}>
          <Typography>{clamping.toLocaleString()} songs have values outside it. They move to the nearest end.</Typography>
        </FormDialog>
      )}
    </Box>
  );
}
