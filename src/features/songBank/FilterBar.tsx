import AddIcon from '@mui/icons-material/AddRounded';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDownRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Popover from '@mui/material/Popover';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/store';
import type { Condition } from '../../domain/types';
import { filterChanged, filtersCleared } from '../../store/uiSlice';
import {
  filterFields,
  pickedIn,
  rangeGroup,
  rangeIn,
  summarize,
  type FilterField,
} from './filterFields';

/** Long lists (artists) show this many; searching finds the rest. */
const SHOWN = 100;

const keyOf = (field: FilterField['field']) => JSON.stringify(field);

export function FilterBar() {
  const dispatch = useAppDispatch();
  const catalog = useAppSelector((state) => state.catalog);
  const user = useAppSelector((state) => state.user);
  const filters = useAppSelector((state) => state.ui.songBankFilters);
  const { main, extra } = useMemo(() => filterFields(catalog, user), [catalog, user]);
  const [open, setOpen] = useState<{ key: string; anchor: HTMLElement } | null>(null);
  const [adding, setAdding] = useState<HTMLElement | null>(null);

  const groupOf = (field: FilterField) =>
    filters.find((group) => group[0] && keyOf(group[0].field) === keyOf(field.field)) ?? [];
  const shown = [...main, ...extra.filter((field) => groupOf(field).length > 0)];
  const current = [...main, ...extra].find((field) => keyOf(field.field) === open?.key);
  const change = (field: FilterField, group: Condition[]) => dispatch(filterChanged({ field: field.field, group }));

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
      {shown.map((field) => {
        const group = groupOf(field);
        return (
          <Button
            key={keyOf(field.field)}
            size="small"
            variant={group.length > 0 ? 'contained' : 'outlined'}
            endIcon={<ArrowDropDownIcon />}
            onClick={(event) => setOpen({ key: keyOf(field.field), anchor: event.currentTarget })}
          >
            {summarize(field, group)}
          </Button>
        );
      })}
      <Button size="small" startIcon={<AddIcon />} onClick={(event) => setAdding(event.currentTarget)}>
        Add filter
      </Button>
      {filters.length > 0 && (
        <Button size="small" onClick={() => dispatch(filtersCleared())}>
          Clear filters
        </Button>
      )}

      <Menu anchorEl={adding} open={adding !== null} onClose={() => setAdding(null)}>
        {extra.map((field) => (
          <MenuItem
            key={keyOf(field.field)}
            onClick={() => {
              if (adding) setOpen({ key: keyOf(field.field), anchor: adding });
              setAdding(null);
            }}
          >
            {field.label}
          </MenuItem>
        ))}
      </Menu>

      {open && current && (
        <Popover
          open
          anchorEl={open.anchor}
          onClose={() => setOpen(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          slotProps={{ paper: { variant: 'outlined', sx: { p: 2, width: 300 } } }}
        >
          {current.kind === 'choice' ? (
            <ChoiceFilter field={current} group={groupOf(current)} onChange={(group) => change(current, group)} />
          ) : (
            <RangeFilter
              field={current}
              group={groupOf(current)}
              onChange={(group) => {
                change(current, group);
                setOpen(null);
              }}
            />
          )}
        </Popover>
      )}
    </Box>
  );
}

interface FilterProps<T> {
  field: T;
  group: Condition[];
  onChange: (group: Condition[]) => void;
}

function ChoiceFilter({ field, group, onChange }: FilterProps<FilterField & { kind: 'choice' }>) {
  const [search, setSearch] = useState('');
  const picked = pickedIn(group);
  const wanted = search.trim().toLowerCase();
  const matching = field.choices.filter((choice) => choice.label.toLowerCase().includes(wanted));

  return (
    <Box>
      {field.choices.length > 8 && (
        <TextField
          autoFocus
          fullWidth
          size="small"
          type="search"
          placeholder={`Search ${field.label.toLowerCase()}`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          sx={{ mb: 1 }}
        />
      )}
      <Box sx={{ maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {matching.slice(0, SHOWN).map((choice) => (
          <FormControlLabel
            key={choice.id}
            label={choice.label}
            control={
              <Checkbox
                size="small"
                checked={picked.includes(choice.id)}
                onChange={(_event, checked) =>
                  onChange(
                    field.toGroup(checked ? [...picked, choice.id] : picked.filter((id) => id !== choice.id)),
                  )
                }
              />
            }
          />
        ))}
      </Box>
      {matching.length > SHOWN && (
        <Typography variant="body2" color="text.secondary">
          {matching.length - SHOWN} more: search to find them.
        </Typography>
      )}
    </Box>
  );
}

function RangeFilter({ field, group, onChange }: FilterProps<FilterField & { kind: 'range' }>) {
  const [range, setRange] = useState(() => rangeIn(group, field.scale));
  return (
    <Box
      component="form"
      onSubmit={(event) => {
        event.preventDefault();
        onChange(rangeGroup(field.field, range, field.scale));
      }}
    >
      <Typography sx={{ fontWeight: 700, mb: 1.5 }}>{field.label}</Typography>
      <Box sx={{ display: 'flex', gap: 1 }}>
        {(['min', 'max'] as const).map((end) => (
          <TextField
            key={end}
            autoFocus={end === 'min'}
            type="number"
            size="small"
            label={end === 'min' ? 'From' : 'To'}
            value={range[end]}
            onChange={(event) => setRange({ ...range, [end]: event.target.value })}
            slotProps={{ htmlInput: { step: 'any' } }}
          />
        ))}
      </Box>
      {field.allowUntagged && (
        <FormControlLabel
          label="Include untagged"
          control={
            <Checkbox
              size="small"
              checked={range.untagged}
              onChange={(_event, untagged) => setRange({ ...range, untagged })}
            />
          }
        />
      )}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 1.5 }}>
        <Button size="small" variant="text" onClick={() => onChange([])}>
          Remove
        </Button>
        <Button size="small" type="submit" variant="contained">
          Apply
        </Button>
      </Box>
    </Box>
  );
}
