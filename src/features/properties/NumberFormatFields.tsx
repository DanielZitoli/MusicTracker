import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import type { NumberFormat } from '../../domain/properties';

export interface NumberDraft {
  integer: boolean;
  min: string;
  max: string;
}

/** A blank limit means no limit. */
const limit = (text: string) => (text.trim() ? Number(text) : null);

export const toFormat = ({ integer, min, max }: NumberDraft): NumberFormat => ({
  integer,
  min: limit(min),
  max: limit(max),
});

export const toDraft = ({ integer, min, max }: NumberFormat): NumberDraft => ({
  integer,
  min: min === null ? '' : String(min),
  max: max === null ? '' : String(max),
});

/** Whole or decimal numbers, with optional limits. */
export function NumberFormatFields({ value, onChange }: { value: NumberDraft; onChange: (value: NumberDraft) => void }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
      <ToggleButtonGroup
        exclusive
        size="small"
        aria-label="Kind of number"
        value={value.integer}
        onChange={(_event, integer: boolean | null) => {
          if (integer !== null) onChange({ ...value, integer });
        }}
      >
        <ToggleButton value={true}>Whole numbers</ToggleButton>
        <ToggleButton value={false}>Decimals</ToggleButton>
      </ToggleButtonGroup>
      <Box sx={{ display: 'flex', gap: 1 }}>
        {(['min', 'max'] as const).map((end) => (
          <TextField
            key={end}
            type="number"
            size="small"
            label={end === 'min' ? 'Lowest (optional)' : 'Highest (optional)'}
            value={value[end]}
            onChange={(event) => onChange({ ...value, [end]: event.target.value })}
            slotProps={{ htmlInput: { step: 'any' } }}
          />
        ))}
      </Box>
    </Box>
  );
}
