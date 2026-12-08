import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Popover from '@mui/material/Popover';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useAppSelector } from '../app/store';
import { editTags, type TagEdit } from '../domain/tags';
import type { PropertyId, SongId } from '../domain/types';
import { useEditUser } from '../store/useEditUser';
import { TagValueInput } from './TagValueInput';

interface Props {
  songId: SongId;
  propertyId: PropertyId;
  position: { top: number; left: number };
  onClose: () => void;
}

/** The pop-up for one song's value of one property. */
export function TagEditor({ songId, propertyId, position, onClose }: Props) {
  const edit = useEditUser();
  const def = useAppSelector((state) => state.user.properties[propertyId]);
  const value = useAppSelector((state) => state.user.tags[songId]?.[propertyId]);
  const title = useAppSelector((state) => state.catalog.songs[songId]?.title ?? '');

  if (!def) return null;
  const apply = (change: TagEdit) => {
    edit(`Changed ${def.name} of "${title}"`, (user) => editTags(user, [songId], propertyId, change));
  };

  return (
    <Popover
      open
      onClose={onClose}
      anchorReference="anchorPosition"
      anchorPosition={position}
      slotProps={{ paper: { variant: 'outlined', sx: { p: 2, width: 340 } } }}
    >
      <Typography variant="body2" color="text.secondary" noWrap sx={{ mb: 1.5 }}>
        {title}
      </Typography>
      {def.type === 'number' ? (
        <NumberEditor label={def.name} initial={value} def={def} apply={apply} onClose={onClose} />
      ) : (
        <TagValueInput def={def} value={value} onChange={apply} autoFocus />
      )}
    </Popover>
  );
}

/** Numbers are saved on Enter or "Save", not on every keystroke. */
function NumberEditor({
  label,
  initial,
  def,
  apply,
  onClose,
}: {
  label: string;
  initial: unknown;
  def: { min: number; max: number; step: number };
  apply: (change: TagEdit) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(typeof initial === 'number' ? String(initial) : '');
  return (
    <Box
      component="form"
      onSubmit={(event) => {
        event.preventDefault();
        apply(text.trim() ? { type: 'set', value: Number(text) } : { type: 'clear' });
        onClose();
      }}
      sx={{ display: 'flex', gap: 1, alignItems: 'center' }}
    >
      <TextField
        autoFocus
        type="number"
        size="small"
        label={`${label} (${def.min} to ${def.max})`}
        value={text}
        onChange={(event) => setText(event.target.value)}
        slotProps={{ htmlInput: { min: def.min, max: def.max, step: def.step } }}
        sx={{ flex: 1 }}
      />
      <Button type="submit" variant="contained">
        Save
      </Button>
    </Box>
  );
}
