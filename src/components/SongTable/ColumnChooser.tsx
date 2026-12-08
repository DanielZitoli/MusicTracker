import DragIndicatorIcon from '@mui/icons-material/DragIndicatorRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Popover from '@mui/material/Popover';
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { TableViewState } from '../../sync/deviceSettings';
import type { ColumnKey, SongColumn } from './columns';

interface Props {
  columns: SongColumn[];
  view: TableViewState;
  onChange: (view: TableViewState) => void;
}

/** How close to the list's edge a drag has to be before the list scrolls. */
const EDGE = 32;

function moved(order: ColumnKey[], key: ColumnKey, index: number): ColumnKey[] {
  const next = order.filter((other) => other !== key);
  next.splice(Math.max(0, Math.min(index, next.length)), 0, key);
  return next;
}

export function ColumnChooser({ columns, view, onChange }: Props) {
  const labels = new Map(columns.map((column) => [column.key, column.label]));
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  /** The order while a row is being dragged; saved when it is dropped. */
  const [drag, setDrag] = useState<{ key: ColumnKey; order: ColumnKey[] } | null>(null);
  const list = useRef<HTMLDivElement>(null);

  const toggle = (key: ColumnKey, visible: boolean) => {
    onChange({
      ...view,
      columnVisibility: { ...view.columnVisibility, [key]: visible },
      // A hidden column must not keep sorting the table.
      sorting: visible ? view.sorting : view.sorting.filter((sort) => sort.id !== key),
    });
  };

  // Pointer events rather than HTML drag-and-drop, so touch screens work too.
  const startDrag = (key: ColumnKey) => (event: ReactPointerEvent) => {
    event.preventDefault();
    let order = view.columnOrder;
    setDrag({ key, order });

    const onMove = ({ clientY }: PointerEvent) => {
      const rows = [...(list.current?.children ?? [])];
      const scroller = list.current?.parentElement;
      if (scroller) {
        const box = scroller.getBoundingClientRect();
        if (clientY < box.top + EDGE) scroller.scrollTop -= 12;
        if (clientY > box.bottom - EDGE) scroller.scrollTop += 12;
      }
      const index = rows.findIndex((row) => clientY < row.getBoundingClientRect().bottom);
      const next = moved(order, key, index < 0 ? order.length : index);
      if (next.join() !== order.join()) {
        order = next;
        setDrag({ key, order });
      }
    };
    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      setDrag(null);
      if (order !== view.columnOrder) onChange({ ...view, columnOrder: order });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  return (
    <>
      <Button onClick={(event) => setAnchor(event.currentTarget)}>Choose columns</Button>
      <Popover
        open={anchor !== null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { variant: 'outlined', sx: { px: 2, py: 1, maxHeight: '70vh' } } }}
      >
        <Box ref={list} sx={{ userSelect: 'none' }}>
          {(drag?.order ?? view.columnOrder).map((key, index) => (
            <Box
              key={key}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                borderRadius: 999,
                bgcolor: drag?.key === key ? 'primary.light' : 'transparent',
              }}
            >
              <IconButton
                size="small"
                aria-label={`Reorder ${labels.get(key)}`}
                title="Drag to reorder, or use the arrow keys"
                onPointerDown={startDrag(key)}
                onKeyDown={(event) => {
                  const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
                  if (!step) return;
                  event.preventDefault();
                  onChange({ ...view, columnOrder: moved(view.columnOrder, key, index + step) });
                }}
                sx={{ cursor: drag ? 'grabbing' : 'grab', touchAction: 'none' }}
              >
                <DragIndicatorIcon fontSize="small" />
              </IconButton>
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
            </Box>
          ))}
        </Box>
      </Popover>
    </>
  );
}
