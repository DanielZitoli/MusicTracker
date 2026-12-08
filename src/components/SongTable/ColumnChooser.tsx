import ArrowDownwardIcon from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpwardRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Popover from '@mui/material/Popover';
import { useState } from 'react';
import type { TableViewState } from '../../sync/deviceSettings';
import type { ColumnKey, SongColumn } from './columns';

interface Props {
  columns: SongColumn[];
  view: TableViewState;
  onChange: (view: TableViewState) => void;
}

export function ColumnChooser({ columns, view, onChange }: Props) {
  const labels = new Map(columns.map((column) => [column.key, column.label]));
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  const toggle = (key: ColumnKey, visible: boolean) => {
    onChange({
      ...view,
      columnVisibility: { ...view.columnVisibility, [key]: visible },
      // A hidden column must not keep sorting the table.
      sorting: visible ? view.sorting : view.sorting.filter((sort) => sort.id !== key),
    });
  };

  const move = (index: number, step: -1 | 1) => {
    const columnOrder = [...view.columnOrder];
    const [key] = columnOrder.splice(index, 1);
    columnOrder.splice(index + step, 0, key!);
    onChange({ ...view, columnOrder });
  };

  return (
    <>
      <Button variant="outlined" onClick={(event) => setAnchor(event.currentTarget)}>
        Choose columns
      </Button>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { variant: 'outlined', sx: { px: 2, py: 1, maxHeight: 420 } } }}
      >
        {view.columnOrder.map((key, index) => (
          <Box key={key} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <FormControlLabel
              label={labels.get(key)}
              sx={{ flex: 1, minWidth: 180 }}
              control={
                <Checkbox
                  size="small"
                  checked={view.columnVisibility[key] ?? false}
                  disabled={key === 'title'}
                  onChange={(_event, checked) => toggle(key, checked)}
                />
              }
            />
            <IconButton
              size="small"
              aria-label={`Move ${labels.get(key)} earlier`}
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              <ArrowUpwardIcon fontSize="inherit" />
            </IconButton>
            <IconButton
              size="small"
              aria-label={`Move ${labels.get(key)} later`}
              disabled={index === view.columnOrder.length - 1}
              onClick={() => move(index, 1)}
            >
              <ArrowDownwardIcon fontSize="inherit" />
            </IconButton>
          </Box>
        ))}
      </Popover>
    </>
  );
}
