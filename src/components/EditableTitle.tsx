import TextField from '@mui/material/TextField';
import { useEffect, useRef, useState } from 'react';

/**
 * A page title edited in place. Saves on Enter or when focus leaves, so a rename is one undo step.
 * `onSave` returns why the name was refused, or null. A new item opens with its name selected.
 */
export function EditableTitle({
  name,
  label,
  autoFocus,
  onSave,
}: {
  name: string;
  label: string;
  autoFocus: boolean;
  onSave: (name: string) => string | null;
}) {
  const [text, setText] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!autoFocus) return;
    input.current?.focus();
    input.current?.select();
  }, [autoFocus]);

  return (
    <TextField
      variant="standard"
      value={text}
      error={error !== null}
      helperText={error}
      inputRef={input}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => setError(onSave(text))}
      onKeyDown={(event) => {
        if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
      }}
      slotProps={{ htmlInput: { 'aria-label': label, style: { fontSize: '2rem', fontWeight: 700 } } }}
      sx={{ alignSelf: 'flex-start', minWidth: 300 }}
    />
  );
}
