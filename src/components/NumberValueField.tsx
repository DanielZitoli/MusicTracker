import TextField from '@mui/material/TextField';
import { describeNumber } from '../domain/tags';
import type { PropertyDef } from '../domain/types';

interface Props {
  def: PropertyDef & { type: 'number' };
  /** Kept as text so that half-typed decimals survive. */
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}

/** The box for tagging a song with a number. */
export function NumberValueField({ def, value, onChange, autoFocus }: Props) {
  return (
    <TextField
      autoFocus={autoFocus}
      fullWidth
      type="number"
      size="small"
      label={def.name}
      helperText={describeNumber(def)}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{
        htmlInput: { min: def.min ?? undefined, max: def.max ?? undefined, step: def.integer ? 1 : 'any' },
      }}
    />
  );
}
