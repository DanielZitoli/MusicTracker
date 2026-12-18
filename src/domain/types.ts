// The library data model. See docs/SPEC.md §4.

/** Spotify track URI as-is, e.g. "spotify:track:2takc...". */
export type SongId = string;
/** "artist:" + normalised name, so it is identical on every import. */
export type ArtistId = string;
export type SourceId = string;
export type PropertyId = string;
export type OptionId = string;
export type NodeId = string;
export type MoodId = string;
export type MeasureId = string;
export type PlaylistId = string;

export const SCHEMA_VERSION = 5;

export interface LibraryFile {
  schemaVersion: typeof SCHEMA_VERSION;
  catalog: Catalog;
  user: UserData;
}

/** Spotify's data. Written only by imports, source removal and backup restore. */
export interface Catalog {
  songs: Record<SongId, Song>;
  artists: Record<ArtistId, Artist>;
  sources: Record<SourceId, Source>;
}

/** The user's own data. Imports never touch it. */
export interface UserData {
  properties: Record<PropertyId, PropertyDef>;
  tags: Record<SongId, Record<PropertyId, TagValue>>;
  moods: Record<MoodId, MoodDef>;
  similarityMeasures: Record<MeasureId, SimilarityMeasure>;
  playlists: Record<PlaylistId, SmartPlaylist>;
}

export interface Song {
  id: SongId;
  /** Uppercase. Not unique across songs. */
  isrc: string;
  title: string;
  /** In CSV order. */
  artistIds: ArtistId[];
  album: string;
  /** 'YYYY', 'YYYY-MM', 'YYYY-MM-DD', or '' when unknown. */
  releaseDate: string;
  durationMs: number;
  /** All 12 or none. */
  features: AudioFeatures | null;
}

export interface Artist {
  id: ArtistId;
  name: string;
}

export interface AudioFeatures {
  danceability: number;
  energy: number;
  valence: number;
  speechiness: number;
  acousticness: number;
  instrumentalness: number;
  liveness: number;
  /** BPM */
  tempo: number;
  /** dB */
  loudness: number;
  /** 0..11 pitch class, -1 = unknown */
  key: number;
  /** 0 minor, 1 major */
  mode: 0 | 1;
  timeSignature: number;
}
export type FeatureKey = keyof AudioFeatures;

export interface Source {
  /** "source:" + fileKey when first created; never changes. */
  id: SourceId;
  /** Cleaned filename, used to match the next import. */
  fileKey: string;
  name: string;
  importedAt: string;
  /** In CSV order, one per song. */
  entries: SourceEntry[];
}

export interface SourceEntry {
  songId: SongId;
  addedAt: string;
}

export type PropertyDef = { id: PropertyId; name: string } & (
  /** A null limit means there is none. */
  | { type: 'number'; integer: boolean; min: number | null; max: number | null }
  | { type: 'boolean' }
  | { type: 'select'; multi: boolean; options: Option[] }
  | { type: 'tree'; multi: boolean; nodes: Record<NodeId, TreeNode> }
);

export interface Option {
  id: OptionId;
  label: string;
}

export interface TreeNode {
  id: NodeId;
  label: string;
  parentId: NodeId | null;
}

/** string[] holds option or node IDs, never labels. */
export type TagValue = number | boolean | string[];

export type MetricFeature = FeatureKey | 'year' | 'durationMs';
export type Weights = Partial<Record<MetricFeature, number>>;

/** Only features that are shown in the table and have two natural extremes. */
export type MoodFeature = 'energy' | 'valence' | 'danceability' | 'mode';

export interface MoodDef {
  id: MoodId;
  name: string;
  /** A dummy "song" to compare against. */
  target: Partial<Record<MoodFeature, 0 | 1>>;
  /** Same feature keys as target. */
  weights: Partial<Record<MoodFeature, number>>;
}

export interface SimilarityMeasure {
  id: MeasureId;
  name: string;
  weights: Weights;
}

export interface SmartPlaylist {
  id: PlaylistId;
  name: string;
  description: string;
  /** Rows are OR'd; the pills (conditions) inside a row are AND'd. */
  rules: Condition[][];
  include: SongId[];
  exclude: SongId[];
  order: PlaylistOrder;
}

export type PlaylistOrder =
  | { mode: 'sort'; by: FieldRef; dir: 'asc' | 'desc' }
  | { mode: 'smooth'; measureId: MeasureId; startSongId?: SongId };

/** `orUntagged`: a song with no value also matches (no effect when `negate` is set). */
export type Condition = { field: FieldRef; negate?: boolean; orUntagged?: boolean } & (
  | { op: 'is' | 'contains'; values: string[] }
  | { op: 'anyOf'; values: (string | number)[] }
  | { op: 'gte' | 'lte'; value: number }
  | { op: 'between'; min: number; max: number }
  | { op: 'before' | 'after'; date: string }
  | { op: 'inLastDays'; days: number }
  | { op: 'equals'; value: boolean }
  | { op: 'empty' }
);

export type MetaField = 'title' | 'artist' | 'album' | 'year' | 'durationMs' | 'addedAt' | 'source';

export type FieldRef =
  | { kind: 'meta'; key: MetaField }
  | { kind: 'feature'; key: FeatureKey }
  | { kind: 'property'; id: PropertyId }
  | { kind: 'mood'; id: MoodId };
