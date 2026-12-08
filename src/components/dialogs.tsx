import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useState, type ReactNode } from 'react';

interface BaseProps {
  title: string;
  confirmLabel: string;
  onClose: () => void;
}

/** A dialog whose action may be refused with a message; it closes when accepted. */
export function FormDialog({
  title,
  confirmLabel,
  onClose,
  onSubmit,
  disabled,
  children,
}: BaseProps & { onSubmit: () => string | null; disabled?: boolean; children: ReactNode }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const problem = onSubmit();
          if (problem) setError(problem);
          else onClose();
        }}
      >
        <DialogTitle>{title}</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          {children}
          {error && <Alert severity="error">{error}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="text" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={disabled}>
            {confirmLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export function NameDialog({
  initial = '',
  onSubmit,
  ...props
}: BaseProps & { initial?: string; onSubmit: (name: string) => string | null }) {
  const [name, setName] = useState(initial);
  return (
    <FormDialog {...props} onSubmit={() => onSubmit(name)}>
      <TextField autoFocus label="Name" value={name} onChange={(event) => setName(event.target.value)} />
    </FormDialog>
  );
}

export interface Choice {
  id: string;
  label: string;
}

export function PickDialog({
  label,
  choices,
  onSubmit,
  ...props
}: BaseProps & { label: string; choices: Choice[]; onSubmit: (id: string) => string | null }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <FormDialog {...props} disabled={picked === null} onSubmit={() => onSubmit(picked ?? '')}>
      <TextField select label={label} value={picked ?? ''} onChange={(event) => setPicked(event.target.value)}>
        {choices.map((choice) => (
          <MenuItem key={choice.id} value={choice.id}>
            {choice.label}
          </MenuItem>
        ))}
      </TextField>
    </FormDialog>
  );
}
