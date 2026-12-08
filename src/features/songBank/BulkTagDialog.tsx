import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useAppSelector } from '../../app/store';
import { FormDialog } from '../../components/dialogs';
import { NumberValueField } from '../../components/NumberValueField';
import { TagValueInput } from '../../components/TagValueInput';
import { GENRE_ID } from '../../domain/builtins';
import { editTags, valueChoices, type TagEdit } from '../../domain/tags';
import type { PropertyDef, SongId, TagValue } from '../../domain/types';
import { useEditUser } from '../../store/useEditUser';

type Mode = 'add' | 'remove' | 'replace' | 'set' | 'clear';

const LABELS: Record<Mode, string> = { add: 'Add', remove: 'Remove', replace: 'Replace all', set: 'Set', clear: 'Clear' };

const isMulti = (def: PropertyDef) => (def.type === 'select' || def.type === 'tree') && def.multi;
const modesFor = (def: PropertyDef): Mode[] => (isMulti(def) ? ['add', 'remove', 'replace'] : ['set', 'clear']);

export function BulkTagDialog({ songIds, onClose }: { songIds: SongId[]; onClose: () => void }) {
  const edit = useEditUser();
  const properties = useAppSelector((state) => state.user.properties);
  const tags = useAppSelector((state) => state.user.tags);
  const [propertyId, setPropertyId] = useState(GENRE_ID);
  const [mode, setMode] = useState<Mode>(() => modesFor(properties[GENRE_ID]!)[0]!);
  const [value, setValue] = useState<TagValue | undefined>(undefined);
  const [numberText, setNumberText] = useState('');
  const def = properties[propertyId];
  if (!def) return null;

  const choose = (id: string) => {
    setPropertyId(id);
    setMode(modesFor(properties[id]!)[0]!);
    setValue(undefined);
    setNumberText('');
  };

  const change = (): TagEdit | null => {
    if (mode === 'clear') return { type: 'clear' };
    if (value === undefined || (Array.isArray(value) && value.length === 0)) return null;
    if (mode === 'set') return { type: 'set', value };
    return Array.isArray(value) ? { type: mode, values: value } : null;
  };

  const submit = () => {
    const wanted = change();
    if (!wanted) return 'Choose a value.';
    return edit(`Tagged ${songIds.length.toLocaleString()} songs`, (user) => editTags(user, songIds, def.id, wanted));
  };

  return (
    <FormDialog
      title={`Tag ${songIds.length.toLocaleString()} ${songIds.length === 1 ? 'song' : 'songs'}`}
      confirmLabel="Apply"
      onClose={onClose}
      onSubmit={submit}
    >
      <TextField select label="Property" value={def.id} onChange={(event) => choose(event.target.value)}>
        {Object.values(properties).map((property) => (
          <MenuItem key={property.id} value={property.id}>
            {property.name}
          </MenuItem>
        ))}
      </TextField>

      <Current def={def} values={songIds.map((id) => tags[id]?.[def.id])} />

      <ToggleButtonGroup
        exclusive
        size="small"
        value={mode}
        onChange={(_event, next: Mode | null) => next && setMode(next)}
      >
        {modesFor(def).map((option) => (
          <ToggleButton key={option} value={option}>
            {LABELS[option]}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {mode !== 'clear' &&
        (def.type === 'number' ? (
          <NumberValueField
            def={def}
            value={numberText}
            onChange={(text) => {
              setNumberText(text);
              setValue(text.trim() ? Number(text) : undefined);
            }}
          />
        ) : (
          <TagValueInput
            key={def.id}
            def={def}
            value={value}
            onChange={(next) => setValue(next.type === 'set' ? next.value : undefined)}
          />
        ))}
    </FormDialog>
  );
}

/** What the selected songs have now, noting values only some of them have. */
function Current({ def, values }: { def: PropertyDef; values: (TagValue | undefined)[] }) {
  const labels = new Map(valueChoices(def).map((choice) => [choice.id, choice.label]));
  const counts = new Map<string, number>();
  for (const value of values) {
    if (value === undefined) continue;
    const entries = Array.isArray(value)
      ? value.map((id) => labels.get(id) ?? '')
      : [typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)];
    for (const entry of entries.filter(Boolean)) counts.set(entry, (counts.get(entry) ?? 0) + 1);
  }
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);

  if (sorted.length === 0) {
    return <Typography color="text.secondary">None of them are tagged yet.</Typography>;
  }
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
      {sorted.slice(0, 12).map(([label, count]) => (
        <Chip
          key={label}
          size="small"
          variant={count === values.length ? 'filled' : 'outlined'}
          label={count === values.length ? `${label} · all` : `${label} · ${count} of ${values.length}`}
        />
      ))}
      {sorted.length > 12 && <Typography variant="body2">and {sorted.length - 12} more</Typography>}
    </Box>
  );
}
