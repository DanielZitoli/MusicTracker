import { FEATURES, SHOWN_FEATURES } from '../../domain/features';
import { pathLabel } from '../../domain/tree';
import type { Artist, ArtistId, FeatureKey, MoodDef, MoodId, PropertyDef, PropertyId, Song, SongId, TagValue } from '../../domain/types';
import type { TableViewState } from '../../sync/deviceSettings';

/** A meta key, a FeatureKey, a PropertyId or a MoodId. */
export type ColumnKey = string;

export interface SongRow {
  id: SongId;
  song: Song;
  artist: string;
  dateAdded: string;
  /** Where the song sits in the list the table was given, from 0. */
  position: number;
  tags: Record<PropertyId, TagValue>;
}

export interface SongColumn {
  key: ColumnKey;
  label: string;
  width: number;
  numeric?: boolean;
  /** Shows a bar for 0..1 values. */
  bar?: boolean;
  /** undefined = no value; those rows sort last. */
  value: (row: SongRow) => string | number | undefined;
  format?: (value: string | number) => string;
  /** Set for the user's own properties, whose cells can be edited. */
  property?: PropertyDef;
}

const PITCHES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

const FEATURE_FORMATS: Partial<Record<FeatureKey, (value: number) => string>> = {
  tempo: (bpm) => String(Math.round(bpm)),
  key: (key) => PITCHES[key] ?? '–',
  mode: (mode) => (mode === 1 ? 'Major' : 'Minor'),
};

function duration(ms: number) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The song's place in the list as given (a playlist's order). Sorting by it restores that order. */
export const POSITION_COLUMN: SongColumn = {
  key: 'position',
  label: '#',
  width: 70,
  numeric: true,
  value: (row) => row.position + 1,
};

/** A 0..1 score per song supplied by the page (similarity to a picked song). Songs without one show a dash and sort last. */
export function scoreColumn(label: string, scores: Map<SongId, number | null>): SongColumn {
  return {
    key: 'score',
    label,
    width: 140,
    numeric: true,
    bar: true,
    value: (row) => scores.get(row.id) ?? undefined,
    format: (value) => Number(value).toFixed(2),
  };
}

export const SONG_COLUMNS: SongColumn[] = [
  { key: 'title', label: 'Title', width: 240, value: (row) => row.song.title },
  { key: 'artist', label: 'Artist', width: 200, value: (row) => row.artist || undefined },
  { key: 'album', label: 'Album', width: 200, value: (row) => row.song.album || undefined },
  {
    key: 'dateAdded',
    label: 'Date Added',
    width: 130,
    value: (row) => row.dateAdded || undefined,
    format: (value) => String(value).slice(0, 10),
  },
  {
    key: 'year',
    label: 'Year',
    width: 90,
    numeric: true,
    value: (row) => (row.song.releaseDate ? Number(row.song.releaseDate.slice(0, 4)) : undefined),
  },
  {
    key: 'duration',
    label: 'Duration',
    width: 110,
    numeric: true,
    value: (row) => row.song.durationMs,
    format: (value) => duration(Number(value)),
  },
  ...SHOWN_FEATURES.map((feature): SongColumn => {
    const format = FEATURE_FORMATS[feature];
    return {
      key: feature,
      label: FEATURES[feature].label,
      width: 140,
      numeric: true,
      bar: FEATURES[feature].kind === 'unit',
      value: (row) => row.song.features?.[feature],
      format: (value) => (format ? format(Number(value)) : Number(value).toFixed(2)),
    };
  }),
];

export function toRows(
  songIds: SongId[],
  songs: Record<SongId, Song>,
  artists: Record<ArtistId, Artist>,
  dateAdded: Map<SongId, string>,
  tags: Record<SongId, Record<PropertyId, TagValue>>,
): SongRow[] {
  return songIds.flatMap((id, position) => {
    const song = songs[id];
    if (!song) return [];
    const artist = song.artistIds.map((artistId) => artists[artistId]?.name ?? '').join(', ');
    return [{ id, song, artist, dateAdded: dateAdded.get(id) ?? '', position, tags: tags[id] ?? {} }];
  });
}

/** The readable form of each option or node ID in a tag. */
export function tagLabels(def: PropertyDef, value: TagValue | undefined): string[] {
  if (!Array.isArray(value)) return [];
  const labels = value.flatMap((id) => {
    if (def.type === 'tree') return pathLabel(def.nodes, id) || [];
    return def.type === 'select' ? (def.options.find((option) => option.id === id)?.label ?? []) : [];
  });
  return def.type === 'tree' ? labels.sort((a, b) => a.localeCompare(b)) : labels;
}

function propertyColumn(def: PropertyDef): SongColumn {
  return {
    key: def.id,
    label: def.name,
    width: def.type === 'tree' ? 240 : def.type === 'select' ? 190 : 130,
    numeric: def.type === 'number',
    property: def,
    value: (row) => {
      const value = row.tags[def.id];
      if (typeof value === 'number') return value;
      if (typeof value === 'boolean') return value ? 'Yes' : 'No';
      return tagLabels(def, value).join(', ') || undefined;
    },
  };
}

/** A mood's score, 0..1. Songs without one show a dash and sort last. */
function moodColumn(mood: MoodDef, scores: Map<SongId, number | null> | undefined): SongColumn {
  return {
    key: mood.id,
    label: mood.name,
    width: 140,
    numeric: true,
    bar: true,
    value: (row) => scores?.get(row.id) ?? undefined,
    format: (value) => Number(value).toFixed(2),
  };
}

/** The built-in columns plus one per property and one per mood. */
export const allColumns = (
  properties: Record<PropertyId, PropertyDef>,
  moods: Record<MoodId, MoodDef>,
  moodScores: Record<MoodId, Map<SongId, number | null>>,
): SongColumn[] => [
  ...SONG_COLUMNS,
  ...Object.values(properties)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(propertyColumn),
  ...Object.values(moods)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((mood) => moodColumn(mood, moodScores[mood.id])),
];

/** The saved view for this table, filled in with defaults and any newer columns. */
export function resolveView(
  saved: TableViewState | undefined,
  defaultColumns: ColumnKey[],
  columns: SongColumn[],
): TableViewState {
  const known = new Set(columns.map((column) => column.key));
  const columnOrder = (saved?.columnOrder ?? defaultColumns).filter((key) => known.has(key));
  // A default column the saved view has never seen goes after the one that precedes it by default.
  defaultColumns.forEach((key, index) => {
    if (!known.has(key) || columnOrder.includes(key)) return;
    const before = columnOrder.indexOf(defaultColumns[index - 1] ?? '');
    columnOrder.splice(before >= 0 ? before + 1 : columnOrder.length, 0, key);
  });
  columnOrder.push(...[...known].filter((key) => !columnOrder.includes(key)));

  // A new property starts visible, so it can be tagged straight away.
  const shownByDefault = (column: SongColumn) => defaultColumns.includes(column.key) || column.property !== undefined;
  const columnVisibility = Object.fromEntries(
    columns.map((column) => [
      column.key,
      column.key === 'title' || (saved?.columnVisibility[column.key] ?? shownByDefault(column)),
    ]),
  );
  const sorting = (saved?.sorting ?? []).filter((sort) => known.has(sort.id));
  return { columnOrder, columnVisibility, sorting };
}
