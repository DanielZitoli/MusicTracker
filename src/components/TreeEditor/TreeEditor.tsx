import AddIcon from '@mui/icons-material/AddRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Typography from '@mui/material/Typography';
import { useMemo, useState } from 'react';
import { useAppSelector } from '../../app/store';
import { addValue, deleteValue, mergeValue, moveNode, renameValue } from '../../domain/properties';
import { valueCounts } from '../../domain/tags';
import { childrenOf, descendantsOf, flattenTree, pathLabel } from '../../domain/tree';
import type { NodeId, PropertyId, TreeNode } from '../../domain/types';
import { selectSongIds } from '../../store/selectors';
import { useEditUser } from '../../store/useEditUser';
import { FormDialog, NameDialog, PickDialog } from '../dialogs';
import { ValueMenu } from '../ValueMenu';

type Open =
  | { kind: 'add'; parentId: NodeId | null }
  | { kind: 'rename' | 'move' | 'merge' | 'delete'; node: TreeNode };

const TOP = '(top)';

export function TreeEditor({ propertyId }: { propertyId: PropertyId }) {
  const edit = useEditUser();
  const user = useAppSelector((state) => state.user);
  const songIds = useAppSelector(selectSongIds);
  const [open, setOpen] = useState<Open | null>(null);
  const counts = useMemo(() => valueCounts(user, propertyId, songIds), [user, propertyId, songIds]);

  const def = user.properties[propertyId];
  if (def?.type !== 'tree') return null;
  const { nodes } = def;
  const close = () => setOpen(null);

  /** Every node except the given one and what is under it. */
  const targets = (node: TreeNode) => {
    const excluded = new Set([node.id, ...descendantsOf(nodes, node.id)]);
    return flattenTree(nodes)
      .filter((item) => !excluded.has(item.node.id))
      .map((item) => ({ id: item.node.id, label: pathLabel(nodes, item.node.id) }));
  };

  const row = (node: TreeNode, depth: number) => (
    <Box key={node.id}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pl: depth * 2.5 }}>
        <Typography sx={{ fontWeight: depth === 0 ? 700 : 400, flex: 1, minWidth: 0 }} noWrap title={node.label}>
          {node.label}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {counts.get(node.id) ?? ''}
        </Typography>
        <ValueMenu
          label={node.label}
          actions={[
            ['Add inside', () => setOpen({ kind: 'add', parentId: node.id })],
            ['Rename', () => setOpen({ kind: 'rename', node })],
            ['Move to…', () => setOpen({ kind: 'move', node })],
            ['Merge into…', () => setOpen({ kind: 'merge', node })],
            ['Delete', () => setOpen({ kind: 'delete', node })],
          ]}
        />
      </Box>
      {childrenOf(nodes, node.id).map((child) => row(child, depth + 1))}
    </Box>
  );

  return (
    <Box>
      <Box sx={{ columnWidth: 240, columnGap: 4 }}>
        {childrenOf(nodes, null).map((node) => (
          <Box key={node.id} sx={{ breakInside: 'avoid', mb: 2 }}>
            {row(node, 0)}
          </Box>
        ))}
      </Box>
      <Button startIcon={<AddIcon />} onClick={() => setOpen({ kind: 'add', parentId: null })}>
        Add to top level
      </Button>

      {open?.kind === 'add' && (
        <NameDialog
          title={open.parentId ? `Add inside ${nodes[open.parentId]?.label}` : `Add to ${def.name}`}
          confirmLabel="Add"
          onClose={close}
          onSubmit={(name) => edit(`Added ${name.trim()}`, (u) => addValue(u, propertyId, name, open.parentId).user)}
        />
      )}
      {open?.kind === 'rename' && (
        <NameDialog
          title={`Rename ${open.node.label}`}
          confirmLabel="Rename"
          initial={open.node.label}
          onClose={close}
          onSubmit={(name) => edit(`Renamed ${open.node.label}`, (u) => renameValue(u, propertyId, open.node.id, name))}
        />
      )}
      {open?.kind === 'move' && (
        <PickDialog
          title={`Move ${open.node.label}`}
          confirmLabel="Move"
          label="Move to"
          choices={[{ id: TOP, label: 'Top level' }, ...targets(open.node)]}
          onClose={close}
          onSubmit={(id) =>
            edit(`Moved ${open.node.label}`, (u) => moveNode(u, propertyId, open.node.id, id === TOP ? null : id))
          }
        />
      )}
      {open?.kind === 'merge' && (
        <PickDialog
          title={`Merge ${open.node.label} into…`}
          confirmLabel="Merge"
          label="Merge into"
          choices={targets(open.node)}
          onClose={close}
          onSubmit={(id) =>
            edit(`Merged ${open.node.label} into ${nodes[id]?.label}`, (u) =>
              mergeValue(u, propertyId, open.node.id, id),
            )
          }
        />
      )}
      {open?.kind === 'delete' && (
        <DeleteNode
          node={open.node}
          songs={counts.get(open.node.id) ?? 0}
          hasChildren={childrenOf(nodes, open.node.id).length > 0}
          onClose={close}
          onDelete={(mode) =>
            edit(`Deleted ${open.node.label}`, (u) => deleteValue(u, propertyId, open.node.id, mode))
          }
        />
      )}
    </Box>
  );
}

function DeleteNode({
  node,
  songs,
  hasChildren,
  onClose,
  onDelete,
}: {
  node: TreeNode;
  songs: number;
  hasChildren: boolean;
  onClose: () => void;
  onDelete: (mode: 'keep' | 'branch') => string | null;
}) {
  const [mode, setMode] = useState<'keep' | 'branch'>('keep');
  const parent = node.parentId !== null;
  return (
    <FormDialog title={`Delete ${node.label}?`} confirmLabel="Delete" onClose={onClose} onSubmit={() => onDelete(mode)}>
      <Typography>
        {songs.toLocaleString()} tagged {songs === 1 ? 'song' : 'songs'}
        {hasChildren ? ', counting everything inside it.' : '.'}
      </Typography>
      <RadioGroup value={mode} onChange={(event) => setMode(event.target.value as 'keep' | 'branch')}>
        <FormControlLabel
          value="keep"
          control={<Radio />}
          label={
            parent
              ? 'Keep its contents: move them up a level'
              : 'Keep its contents: sub-genres move to the top; songs tagged just this lose it'
          }
        />
        <FormControlLabel value="branch" control={<Radio />} label="Delete everything inside it too" />
      </RadioGroup>
    </FormDialog>
  );
}
