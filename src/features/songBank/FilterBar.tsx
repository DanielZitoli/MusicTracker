import AddIcon from '@mui/icons-material/AddRounded';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDownRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Popover from '@mui/material/Popover';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/store';
import type { Condition } from '../../domain/types';
import { filtersChanged } from '../../store/uiSlice';
import {
  filterFields,
  isExcluded,
  pickedIn,
  pillOf,
  rangeCondition,
  rangeIn,
  summarize,
  withPill,
  type FilterField,
} from './filterFields';

/** Long lists (artists) show this many; searching finds the rest. */
const SHOWN = 100;

const keyOf = (field: FilterField['field']) => JSON.stringify(field);

/** The Song Bank's filter: one unsaved row of pills. */
export function FilterBar() {
  const dispatch = useAppDispatch();
  const filters = useAppSelector((state) => state.ui.songBankFilters);
  return <FilterRow row={filters} onChange={(row) => dispatch(filtersChanged(row))} />;
}

/** A row of pills, one per field, that a song must all match. Used by the Song Bank and by playlist rules. */
export function FilterRow({
  row,
  onChange,
  isBroken,
}: {
  row: Condition[];
  onChange: (row: Condition[]) => void;
  /** Pills that point at something since deleted are shown in red. */
  isBroken?: (pill: Condition) => boolean;
}) {
  const catalog = useAppSelector((state) => state.catalog);
  const user = useAppSelector((state) => state.user);
  const { main, extra } = useMemo(() => filterFields(catalog, user), [catalog, user]);
  const [open, setOpen] = useState<{ key: string; anchor: HTMLElement } | null>(null);
  const [adding, setAdding] = useState<HTMLElement | null>(null);

  const offered = [...main, ...extra];
  const shown = [...main, ...extra.filter((field) => pillOf(row, field.field))];
  // A pill on a property or mood that has since been deleted has no field to show it under.
  const orphans = row.filter((pill) => !offered.some((field) => keyOf(field.field) === keyOf(pill.field)));
  const current = [...main, ...extra].find((field) => keyOf(field.field) === open?.key);
  const change = (field: FilterField, pill: Condition | null) => onChange(withPill(row, field.field, pill));

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
      {shown.map((field) => {
        const pill = pillOf(row, field.field);
        return (
          <Button
            key={keyOf(field.field)}
            size="small"
            variant={pill ? 'contained' : 'outlined'}
            color={pill && isBroken?.(pill) ? 'error' : 'primary'}
            endIcon={<ArrowDropDownIcon />}
            onClick={(event) => setOpen({ key: keyOf(field.field), anchor: event.currentTarget })}
          >
            {summarize(field, pill)}
          </Button>
        );
      })}
      {orphans.map((pill) => (
        <Button
          key={keyOf(pill.field)}
          size="small"
          variant="contained"
          color="error"
          title="This filter points at something that was deleted. Click to remove it."
          onClick={() => onChange(row.filter((other) => other !== pill))}
        >
          Deleted filter ✕
        </Button>
      ))}
      <Button size="small" startIcon={<AddIcon />} onClick={(event) => setAdding(event.currentTarget)}>
        Add filter
      </Button>
      {row.length > 0 && (
        <Button size="small" onClick={() => onChange([])}>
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
            <ChoiceFilter field={current} pill={pillOf(row, current.field)} onChange={(pill) => change(current, pill)} />
          ) : (
            <RangeFilter
              field={current}
              pill={pillOf(row, current.field)}
              onChange={(pill) => {
                change(current, pill);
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
  pill: Condition | undefined;
  onChange: (pill: Condition | null) => void;
}

function ExcludeSwitch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <FormControlLabel
      label="Exclude these"
      control={<Switch size="small" checked={checked} onChange={(_event, on) => onChange(on)} />}
    />
  );
}

function ChoiceFilter({ field, pill, onChange }: FilterProps<FilterField & { kind: 'choice' }>) {
  const [search, setSearch] = useState('');
  const picked = pickedIn(pill);
  const excluded = isExcluded(pill);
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
                    field.toCondition(
                      checked ? [...picked, choice.id] : picked.filter((id) => id !== choice.id),
                      excluded,
                    ),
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
      <ExcludeSwitch checked={excluded} onChange={(exclude) => onChange(field.toCondition(picked, exclude))} />
    </Box>
  );
}

function RangeFilter({ field, pill, onChange }: FilterProps<FilterField & { kind: 'range' }>) {
  const [range, setRange] = useState(() => rangeIn(pill, field.scale));
  const [exclude, setExclude] = useState(isExcluded(pill));
  return (
    <Box
      component="form"
      onSubmit={(event) => {
        event.preventDefault();
        onChange(rangeCondition(field.field, range, field.scale, exclude));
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
      <ExcludeSwitch checked={exclude} onChange={setExclude} />
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 1.5 }}>
        <Button size="small" variant="text" onClick={() => onChange(null)}>
          Remove
        </Button>
        <Button size="small" type="submit" variant="contained">
          Apply
        </Button>
      </Box>
    </Box>
  );
}
