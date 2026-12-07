import { FEATURE_KEYS, FEATURES } from '../../domain/features';
import type { Artist, ArtistId, FeatureKey, Song, SongId } from '../../domain/types';
import type { TableViewState } from '../../sync/deviceSettings';

/** A meta key or FeatureKey for now; property and mood IDs join later. */
export type ColumnKey = string;

export interface SongRow {
  id: SongId;
  song: Song;
  artist: string;
  dateAdded: string;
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
}

const PITCHES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

const FEATURE_FORMATS: Partial<Record<FeatureKey, (value: number) => string>> = {
  tempo: (bpm) => String(Math.round(bpm)),
  loudness: (db) => `${db.toFixed(1)} dB`,
  key: (key) => PITCHES[key] ?? '–',
  mode: (mode) => (mode === 1 ? 'Major' : 'Minor'),
  timeSignature: (beats) => `${beats}/4`,
};

function duration(ms: number) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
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
  ...FEATURE_KEYS.map((feature): SongColumn => {
    const format = FEATURE_FORMATS[feature];
    return {
      key: feature,
      label: FEATURES[feature].label,
      width: feature === 'instrumentalness' || feature === 'timeSignature' ? 170 : 140,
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
): SongRow[] {
  return songIds.flatMap((id) => {
    const song = songs[id];
    if (!song) return [];
    const artist = song.artistIds.map((artistId) => artists[artistId]?.name ?? '').join(', ');
    return [{ id, song, artist, dateAdded: dateAdded.get(id) ?? '' }];
  });
}

/** The saved view for this table, filled in with defaults and any newer columns. */
export function resolveView(saved: TableViewState | undefined, defaultColumns: ColumnKey[]): TableViewState {
  const known = SONG_COLUMNS.map((column) => column.key);
  const preferred = saved?.columnOrder ?? defaultColumns;
  const columnOrder = [
    ...preferred.filter((key) => known.includes(key)),
    ...known.filter((key) => !preferred.includes(key)),
  ];
  const columnVisibility = Object.fromEntries(
    known.map((key) => [key, key === 'title' || (saved?.columnVisibility[key] ?? defaultColumns.includes(key))]),
  );
  const sorting = (saved?.sorting ?? []).filter((sort) => known.includes(sort.id));
  return { columnOrder, columnVisibility, sorting };
}
