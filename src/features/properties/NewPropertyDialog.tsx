import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useState } from 'react';
import { FormDialog } from '../../components/dialogs';
import { createProperty, type NewProperty } from '../../domain/properties';
import type { PropertyDef, PropertyId } from '../../domain/types';
import { useEditUser } from '../../store/useEditUser';

/** Trees are not offered: Genre is the only one. */
type CreatableType = Exclude<PropertyDef['type'], 'tree'>;

export const TYPE_LABELS: Record<CreatableType, string> = {
  select: 'List of choices',
  number: 'Number',
  boolean: 'Yes / No',
};

export function NewPropertyDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: PropertyId) => void }) {
  const edit = useEditUser();
  const [name, setName] = useState('');
  const [type, setType] = useState<CreatableType>('select');
  const [multi, setMulti] = useState(true);
  const [range, setRange] = useState({ min: '1', max: '5', step: '1' });

  const submit = () => {
    const options: NewProperty =
      type === 'number'
        ? { type, min: toNumber(range.min), max: toNumber(range.max), step: toNumber(range.step) }
        : type === 'boolean'
          ? { type }
          : { type, multi };
    let id = '';
    const problem = edit(`Added property ${name.trim()}`, (user) => {
      const created = createProperty(user, name, options);
      id = created.id;
      return created.user;
    });
    if (!problem) onCreated(id);
    return problem;
  };

  return (
    <FormDialog title="New property" confirmLabel="Create" onClose={onClose} onSubmit={submit}>
      <TextField autoFocus label="Name" value={name} onChange={(event) => setName(event.target.value)} />
      <TextField select label="Type" value={type} onChange={(e) => setType(e.target.value as CreatableType)}>
        {Object.entries(TYPE_LABELS).map(([value, label]) => (
          <MenuItem key={value} value={value}>
            {label}
          </MenuItem>
        ))}
      </TextField>
      {type === 'select' && (
        <FormControlLabel
          label="A song can have several"
          control={<Checkbox checked={multi} onChange={(_event, checked) => setMulti(checked)} />}
        />
      )}
      {type === 'number' && (
        <Box sx={{ display: 'flex', gap: 1 }}>
          {(['min', 'max', 'step'] as const).map((key) => (
            <TextField
              key={key}
              type="number"
              label={{ min: 'Minimum', max: 'Maximum', step: 'Step' }[key]}
              value={range[key]}
              onChange={(event) => setRange({ ...range, [key]: event.target.value })}
              slotProps={{ htmlInput: { step: 'any' } }}
            />
          ))}
        </Box>
      )}
    </FormDialog>
  );
}

/** A blank box is not zero. */
const toNumber = (text: string) => (text.trim() ? Number(text) : Number.NaN);
