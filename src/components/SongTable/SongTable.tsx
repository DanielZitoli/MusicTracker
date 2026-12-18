import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TableSortLabel from '@mui/material/TableSortLabel';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import {
  columnOrderingFeature,
  columnVisibilityFeature,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_basic,
  tableFeatures,
  useTable,
  type ColumnDef,
  type SortFn,
  type TableFeatures,
  type Updater,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/store';
import type { SongId, SourceId } from '../../domain/types';
import { selectDateAdded, selectMoodScores } from '../../store/selectors';
import { tableViewChanged } from '../../store/uiSlice';
import type { TableViewState } from '../../sync/deviceSettings';
import { TagEditor } from '../TagEditor';
import { ColumnChooser } from './ColumnChooser';
import { allColumns, POSITION_COLUMN, resolveView, scoreColumn, tagLabels, toRows, type ColumnKey, type SongColumn, type SongRow } from './columns';

const ROW_HEIGHT = 44;
const CHECKBOX_WIDTH = 56;

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
const sortFn_text: SortFn<TableFeatures, SongRow> = (a, b, columnId) =>
  collator.compare(String(a.getValue(columnId) ?? ''), String(b.getValue(columnId) ?? ''));

const features = tableFeatures({
  rowSortingFeature,
  columnVisibilityFeature,
  columnOrderingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text, basic: sortFn_basic },
});

const toColumnDefs = (columns: SongColumn[]): ColumnDef<typeof features, SongRow>[] =>
  columns.map((column) => ({
    id: column.key,
    header: column.label,
    accessorFn: column.value,
    sortFn: column.numeric ? 'basic' : 'text',
    sortUndefined: 'last',
    sortDescFirst: column.numeric ?? false,
  }));

const apply = <T,>(updater: Updater<T>, current: T): T =>
  typeof updater === 'function' ? (updater as (old: T) => T)(current) : updater;

export interface SongTableProps {
  songIds: SongId[];
  /** Column settings are remembered under this name, per device. */
  viewKey: string;
  defaultColumns: ColumnKey[];
  /** Adds a search box over title, artist and album. */
  searchable?: boolean;
  /** Show "Date Added" as it is in this one source, not the earliest across all. */
  dateAddedSourceId?: SourceId;
  /** Adds a "Select" toggle with row checkboxes. */
  selectable?: boolean;
  /** The ticked songs among those shown. */
  onSelectionChange?: (ids: SongId[]) => void;
  /** Adds a "#" column with each song's place in `songIds`. */
  showPosition?: boolean;
  /** Songs to mark with a small "Added" tag beside the title. */
  markedIds?: ReadonlySet<SongId>;
  /** Adds a score column (e.g. similarity to a song), the first after the title when it is in `defaultColumns` as "score". */
  scores?: { label: string; values: Map<SongId, number | null> };
}

/** Ignores case and accents, so "cancao" finds "Canção". */
const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function SongTable({
  songIds,
  viewKey,
  defaultColumns,
  searchable,
  dateAddedSourceId,
  selectable,
  onSelectionChange,
  showPosition,
  markedIds,
  scores,
}: SongTableProps) {
  const dispatch = useAppDispatch();
  const songs = useAppSelector((state) => state.catalog.songs);
  const artists = useAppSelector((state) => state.catalog.artists);
  const earliest = useAppSelector(selectDateAdded);
  const source = useAppSelector((state) => state.catalog.sources[dateAddedSourceId ?? '']);
  const dateAdded = useMemo(
    () => (source ? new Map(source.entries.map((entry) => [entry.songId, entry.addedAt])) : earliest),
    [source, earliest],
  );
  const [search, setSearch] = useState('');
  const saved = useAppSelector((state) => state.ui.tableViews[viewKey]);
  const properties = useAppSelector((state) => state.user.properties);
  const tags = useAppSelector((state) => state.user.tags);
  const moods = useAppSelector((state) => state.user.moods);
  const moodScores = useAppSelector(selectMoodScores);
  /** The tag cell being edited, and where on screen it is. */
  const [editing, setEditing] = useState<{ songId: SongId; propertyId: string; top: number; left: number } | null>(null);

  const allRows = useMemo(
    () => toRows(songIds, songs, artists, dateAdded, tags),
    [songIds, songs, artists, dateAdded, tags],
  );
  const data = useMemo(() => {
    const wanted = fold(search.trim());
    if (!wanted) return allRows;
    return allRows.filter((row) => [row.song.title, row.artist, row.song.album].some((t) => fold(t).includes(wanted)));
  }, [allRows, search]);

  const [selecting, setSelecting] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<SongId>>(new Set());
  // Only songs that pass the search and filters count as selected, so nothing unseen gets changed.
  const selected = useMemo(
    () => (selecting ? data.filter((row) => ticked.has(row.id)).map((row) => row.id) : []),
    [selecting, data, ticked],
  );
  useEffect(() => onSelectionChange?.(selected), [selected, onSelectionChange]);

  /** The row ticked last: shift-click reaches from here. */
  const lastClicked = useRef<SongId | null>(null);
  const columns = useMemo(
    () => [
      ...(showPosition ? [POSITION_COLUMN] : []),
      ...(scores ? [scoreColumn(scores.label, scores.values)] : []),
      ...allColumns(properties, moods, moodScores),
    ],
    [showPosition, scores, properties, moods, moodScores],
  );
  const columnDefs = useMemo(() => toColumnDefs(columns), [columns]);
  const infoByKey = useMemo(() => new Map(columns.map((column) => [column.key, column])), [columns]);
  const view = useMemo(() => resolveView(saved, defaultColumns, columns), [saved, defaultColumns, columns]);

  const setView = (next: TableViewState) => dispatch(tableViewChanged({ viewKey, view: next }));

  const table = useTable({
    features,
    columns: columnDefs,
    data,
    getRowId: (row) => row.id,
    state: {
      sorting: view.sorting,
      columnVisibility: view.columnVisibility,
      columnOrder: view.columnOrder,
    },
    onSortingChange: (updater) => setView({ ...view, sorting: apply(updater, view.sorting) }),
  });

  const rows = table.getRowModel().rows;
  const headers = table.getHeaderGroups()[0]?.headers ?? [];

  /** With shift held, every row between the last one clicked and this one follows suit. */
  const toggle = (id: SongId, on: boolean, range: boolean) => {
    const order = rows.map((row) => row.original.id);
    const from = range && lastClicked.current ? order.indexOf(lastClicked.current) : -1;
    const to = order.indexOf(id);
    const ids = from < 0 ? [id] : order.slice(Math.min(from, to), Math.max(from, to) + 1);
    const next = new Set(ticked);
    for (const each of ids) {
      if (on) next.add(each);
      else next.delete(each);
    }
    setTicked(next);
    lastClicked.current = id;
  };
  const visible = headers.flatMap((header) => infoByKey.get(header.column.id) ?? []);

  const scroller = useRef<HTMLDivElement>(null);
  // We don't run the React Compiler, which is all this warning is about.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });
  const items = virtualizer.getVirtualItems();
  // Blank rows stand in for everything scrolled out of view.
  const above = items[0]?.start ?? 0;
  const below = virtualizer.getTotalSize() - (items[items.length - 1]?.end ?? 0);

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mb: 1.5 }}>
        {searchable && (
          <TextField
            type="search"
            size="small"
            placeholder="Search title, artist or album"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            slotProps={{ htmlInput: { 'aria-label': 'Search songs' } }}
            sx={{ width: 280 }}
          />
        )}
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {rows.length.toLocaleString()} songs · Shift-click headers to sort by several
        </Typography>
        {selectable && (
          <Button
            variant={selecting ? 'contained' : 'outlined'}
            onClick={() => {
              setSelecting(!selecting);
              setTicked(new Set());
              lastClicked.current = null;
            }}
          >
            {selecting ? 'Done selecting' : 'Select'}
          </Button>
        )}
        <ColumnChooser columns={columns} view={view} onChange={setView} />
      </Box>
      <TableContainer
        ref={scroller}
        sx={{ height: '70vh', border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }}
      >
        <Table
          stickyHeader
          size="small"
          aria-rowcount={rows.length + 1}
          sx={{
            tableLayout: 'fixed',
            minWidth: visible.reduce((sum, column) => sum + column.width, selecting ? CHECKBOX_WIDTH : 0),
          }}
        >
          <TableHead>
            <TableRow>
              {selecting && (
                <TableCell sx={{ width: CHECKBOX_WIDTH, px: 1, py: 0, bgcolor: 'background.paper' }}>
                  <Checkbox
                    checked={data.length > 0 && selected.length === data.length}
                    indeterminate={selected.length > 0 && selected.length < data.length}
                    onChange={(_event, on) => setTicked(new Set(on ? data.map((row) => row.id) : []))}
                    slotProps={{ input: { 'aria-label': 'Select all songs' } }}
                  />
                </TableCell>
              )}
              {headers.map((header) => {
                const column = header.column;
                const direction = column.getIsSorted();
                return (
                  <TableCell
                    key={header.id}
                    sortDirection={direction || false}
                    sx={{ width: infoByKey.get(column.id)?.width, fontWeight: 700, bgcolor: 'background.paper', whiteSpace: 'nowrap' }}
                  >
                    <TableSortLabel
                      active={direction !== false}
                      direction={direction || 'asc'}
                      onClick={column.getToggleSortingHandler()}
                    >
                      {infoByKey.get(column.id)?.label}
                    </TableSortLabel>
                    {direction !== false && view.sorting.length > 1 && (
                      <Typography component="span" variant="caption" color="text.secondary">
                        {column.getSortIndex() + 1}
                      </Typography>
                    )}
                  </TableCell>
                );
              })}
            </TableRow>
          </TableHead>
          {/* Shift-click must pick rows, not highlight their text. */}
          <TableBody sx={{ userSelect: selecting ? 'none' : 'auto' }}>
            {above > 0 && <tr aria-hidden style={{ height: above }} />}
            {items.map((item) => {
              const row = rows[item.index]!;
              return (
                <TableRow
                  key={row.id}
                  hover
                  selected={selecting && ticked.has(row.id)}
                  aria-rowindex={item.index + 2}
                  sx={{ height: ROW_HEIGHT }}
                >
                  {selecting && (
                    <TableCell sx={{ px: 1, py: 0 }}>
                      <Checkbox
                        size="small"
                        checked={ticked.has(row.id)}
                        onChange={(event, on) =>
                          toggle(row.original.id, on, (event.nativeEvent as MouseEvent).shiftKey)
                        }
                        slotProps={{ input: { 'aria-label': `Select ${row.original.song.title}` } }}
                      />
                    </TableCell>
                  )}
                  {visible.map((column) => (
                    <TableCell key={column.key} sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {column.property ? (
                        <TagCell
                          column={column}
                          row={row.original}
                          onEdit={({ top, left }) =>
                            setEditing({ songId: row.original.id, propertyId: column.key, top, left })
                          }
                        />
                      ) : (
                        <CellValue column={column} row={row.original} />
                      )}
                      {column.key === 'title' && markedIds?.has(row.id) && (
                        <Chip size="small" label="Added" sx={{ ml: 1, height: 20 }} />
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
            {below > 0 && <tr aria-hidden style={{ height: below }} />}
          </TableBody>
        </Table>
      </TableContainer>
      {editing && (
        <TagEditor
          songId={editing.songId}
          propertyId={editing.propertyId}
          position={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Box>
  );
}

function CellValue({ column, row }: { column: SongColumn; row: SongRow }) {
  const value = column.value(row);
  if (value === undefined) return <Box component="span" sx={{ color: 'text.secondary' }}>–</Box>;
  const text = column.format ? column.format(value) : String(value);
  if (!column.bar) return <span title={text}>{text}</span>;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <LinearProgress
        variant="determinate"
        value={Number(value) * 100}
        aria-label={column.label}
        sx={{ flex: 1, height: 6, borderRadius: 999, bgcolor: 'primary.light' }}
      />
      <span>{text}</span>
    </Box>
  );
}

function TagCell({
  column,
  row,
  onEdit,
}: {
  column: SongColumn;
  row: SongRow;
  onEdit: (position: { top: number; left: number }) => void;
}) {
  const def = column.property!;
  const value = row.tags[def.id];
  const labels = tagLabels(def, value);
  const text = column.value(row);
  return (
    <ButtonBase
      aria-label={`Edit ${def.name} for ${row.song.title}`}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        onEdit({ top: box.bottom, left: box.left });
      }}
      sx={{ width: '100%', minHeight: 28, justifyContent: 'flex-start', gap: 0.5, borderRadius: 999, overflow: 'hidden' }}
    >
      {labels.length > 0 ? (
        labels.map((label) => <Chip key={label} size="small" label={label} title={label} />)
      ) : (
        <Box component="span" sx={{ color: text === undefined ? 'text.disabled' : 'text.primary' }}>
          {text ?? '+'}
        </Box>
      )}
    </ButtonBase>
  );
}
