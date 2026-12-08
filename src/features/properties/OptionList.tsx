import AddIcon from '@mui/icons-material/AddRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import { useAppSelector } from '../../app/store';
import { FormDialog, NameDialog, PickDialog } from '../../components/dialogs';
import { ValueMenu } from '../../components/ValueMenu';
import { addValue, deleteValue, mergeValue, renameValue } from '../../domain/properties';
import { valueCounts } from '../../domain/tags';
import type { Option, PropertyId } from '../../domain/types';
import { selectSongIds } from '../../store/selectors';
import { useEditUser } from '../../store/useEditUser';

type Open = { kind: 'add' } | { kind: 'rename' | 'merge' | 'delete'; option: Option };

/** The choices of a list property, with how many songs have each. */
export function OptionList({ propertyId }: { propertyId: PropertyId }) {
  const edit = useEditUser();
  const user = useAppSelector((state) => state.user);
  const songIds = useAppSelector(selectSongIds);
  const [open, setOpen] = useState<Open | null>(null);
  const counts = useMemo(() => valueCounts(user, propertyId, songIds), [user, propertyId, songIds]);

  const def = user.properties[propertyId];
  if (def?.type !== 'select') return null;
  const close = () => setOpen(null);

  return (
    <Box>
      {def.options.map((option) => (
        <Box key={option.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, maxWidth: 420 }}>
          <Typography sx={{ flex: 1 }}>{option.label}</Typography>
          <Typography variant="body2" color="text.secondary">
            {counts.get(option.id) ?? ''}
          </Typography>
          <ValueMenu
            label={option.label}
            actions={[
              ['Rename', () => setOpen({ kind: 'rename', option })],
              ['Merge into…', () => setOpen({ kind: 'merge', option })],
              ['Delete', () => setOpen({ kind: 'delete', option })],
            ]}
          />
        </Box>
      ))}
      <Button startIcon={<AddIcon />} onClick={() => setOpen({ kind: 'add' })} sx={{ mt: 1 }}>
        Add choice
      </Button>

      {open?.kind === 'add' && (
        <NameDialog
          title={`Add to ${def.name}`}
          confirmLabel="Add"
          onClose={close}
          onSubmit={(name) => edit(`Added ${name.trim()}`, (u) => addValue(u, propertyId, name).user)}
        />
      )}
      {open?.kind === 'rename' && (
        <NameDialog
          title={`Rename ${open.option.label}`}
          confirmLabel="Rename"
          initial={open.option.label}
          onClose={close}
          onSubmit={(name) =>
            edit(`Renamed ${open.option.label}`, (u) => renameValue(u, propertyId, open.option.id, name))
          }
        />
      )}
      {open?.kind === 'merge' && (
        <PickDialog
          title={`Merge ${open.option.label} into…`}
          confirmLabel="Merge"
          label="Merge into"
          choices={def.options.filter((o) => o.id !== open.option.id)}
          onClose={close}
          onSubmit={(id) =>
            edit(`Merged ${open.option.label}`, (u) => mergeValue(u, propertyId, open.option.id, id))
          }
        />
      )}
      {open?.kind === 'delete' && (
        <FormDialog
          title={`Delete ${open.option.label}?`}
          confirmLabel="Delete"
          onClose={close}
          onSubmit={() => edit(`Deleted ${open.option.label}`, (u) => deleteValue(u, propertyId, open.option.id))}
        >
          <Typography>{(counts.get(open.option.id) ?? 0).toLocaleString()} songs will lose it.</Typography>
        </FormDialog>
      )}
    </Box>
  );
}
