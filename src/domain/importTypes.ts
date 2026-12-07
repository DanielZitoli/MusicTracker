import type { Artist, Song, SourceEntry } from './types';

export interface SkippedRow {
  /** Spreadsheet row number: the header is row 1. */
  row: number;
  reason: string;
}

/** One playlist CSV after parsing, before it is merged into the catalog. */
export interface ParsedSource {
  fileKey: string;
  name: string;
  songs: Song[];
  artists: Artist[];
  entries: SourceEntry[];
  rowCount: number;
  localFiles: number;
  skipped: SkippedRow[];
}
