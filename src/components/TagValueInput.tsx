import Autocomplete, { type AutocompleteRenderInputParams } from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { useState } from 'react';
import { valueChoices, type TagEdit } from '../domain/tags';
import type { PropertyDef, TagValue } from '../domain/types';

interface Props {
  def: Exclude<PropertyDef, { type: 'number' }>;
  value: TagValue | undefined;
  onChange: (edit: TagEdit) => void;
  autoFocus?: boolean;
}

/** Picks the value of a list, tree or yes/no property. */
export function TagValueInput({ def, value, onChange, autoFocus }: Props) {
  // In the pop-up editor the list is open from the start.
  const [open, setOpen] = useState(autoFocus ?? false);
  if (def.type === 'boolean') {
    return (
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          aria-label={def.name}
          value={typeof value === 'boolean' ? value : null}
          onChange={(_event, next: boolean | null) =>
            onChange(next === null ? { type: 'clear' } : { type: 'set', value: next })
          }
        >
          <ToggleButton value={true}>Yes</ToggleButton>
          <ToggleButton value={false}>No</ToggleButton>
        </ToggleButtonGroup>
        <Button variant="text" onClick={() => onChange({ type: 'clear' })}>
          Clear
        </Button>
      </Box>
    );
  }

  const choices = valueChoices(def);
  const chosen = choices.filter((choice) => Array.isArray(value) && value.includes(choice.id));
  const input = (params: AutocompleteRenderInputParams) => (
    <TextField {...params} label={def.name} autoFocus={autoFocus} />
  );
  const shared = {
    options: choices,
    open,
    onOpen: () => setOpen(true),
    onClose: () => setOpen(false),
    openOnFocus: true,
    size: 'small' as const,
    isOptionEqualToValue: (a: { id: string }, b: { id: string }) => a.id === b.id,
  };

  return def.multi ? (
    <Autocomplete
      {...shared}
      multiple
      disableCloseOnSelect
      value={chosen}
      onChange={(_event, next) => onChange({ type: 'set', value: next.map((choice) => choice.id) })}
      renderInput={input}
    />
  ) : (
    <Autocomplete
      {...shared}
      value={chosen[0] ?? null}
      onChange={(_event, next) => onChange(next ? { type: 'set', value: [next.id] } : { type: 'clear' })}
      renderInput={input}
    />
  );
}
