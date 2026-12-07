import JSZip from 'jszip';
import Papa from 'papaparse';
import { z } from 'zod';
import { FEATURE_KEYS, FEATURES } from '../domain/features';
import type { ParsedSource, SkippedRow } from '../domain/importTypes';
import { artistIdOf, fileKeyOf, sourceNameOf } from '../domain/names';
import { audioFeaturesSchema, ISRC_PATTERN, RELEASE_DATE_PATTERN, SONG_ID_PATTERN } from '../domain/schema';
import type { Artist, AudioFeatures, Song, SourceEntry } from '../domain/types';

const REQUIRED_HEADERS = [
  'Track URI',
  'ISRC',
  'Track Name',
  'Album Name',
  'Artist Name(s)',
  'Release Date',
  'Duration (ms)',
  'Added At',
];

const text = z.string().default('');

const rowSchema = z.object({
  'Track URI': text.pipe(z.string().trim().regex(SONG_ID_PATTERN, 'Not a Spotify track')),
  'Track Name': text.pipe(z.string().trim().min(1, 'No title')),
  ISRC: text.pipe(z.string().trim().toUpperCase().regex(ISRC_PATTERN, 'No valid ISRC')),
  'Album Name': text,
  'Artist Name(s)': text,
  'Release Date': text,
  'Duration (ms)': text.pipe(z.string().regex(/^\d+$/, 'No valid duration').transform(Number)),
  'Added At': text,
});

/** All 12 features, or null if any is missing or out of range. */
function readFeatures(row: Record<string, string>): AudioFeatures | null {
  const raw: Record<string, number> = {};
  for (const key of FEATURE_KEYS) {
    const cell = row[FEATURES[key].label]?.trim();
    if (!cell) return null;
    raw[key] = Number(cell);
  }
  const result = audioFeaturesSchema.safeParse(raw);
  return result.success ? result.data : null;
}

export function parseExportifyCsv(filename: string, content: string): ParsedSource {
  const { data, meta } = Papa.parse<Record<string, string>>(content.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  });

  const missing = REQUIRED_HEADERS.filter((header) => !meta.fields?.includes(header));
  if (missing.length > 0) {
    throw new Error(`Not an Exportify playlist: missing column ${missing.join(', ')}`);
  }

  const songs = new Map<string, Song>();
  const artists = new Map<string, Artist>();
  const entries = new Map<string, SourceEntry>();
  const skipped: SkippedRow[] = [];
  let localFiles = 0;

  data.forEach((raw, index) => {
    if (raw['Track URI']?.startsWith('spotify:local:')) {
      localFiles += 1;
      return;
    }
    const result = rowSchema.safeParse(raw);
    if (!result.success) {
      skipped.push({ row: index + 2, reason: result.error.issues[0]?.message ?? 'Unreadable row' });
      return;
    }
    const row = result.data;
    const songId = row['Track URI'];
    const addedAt = row['Added At'].trim();

    const existing = entries.get(songId);
    if (existing) {
      if (addedAt && (!existing.addedAt || addedAt < existing.addedAt)) existing.addedAt = addedAt;
      return;
    }

    const artistIds: string[] = [];
    for (const name of row['Artist Name(s)'].split(';')) {
      const trimmed = name.trim();
      if (!trimmed) continue;
      const id = artistIdOf(trimmed);
      if (!artists.has(id)) artists.set(id, { id, name: trimmed });
      if (!artistIds.includes(id)) artistIds.push(id);
    }

    const releaseDate = row['Release Date'].trim();
    songs.set(songId, {
      id: songId,
      isrc: row.ISRC,
      title: row['Track Name'],
      artistIds,
      album: row['Album Name'],
      releaseDate: RELEASE_DATE_PATTERN.test(releaseDate) ? releaseDate : '',
      durationMs: row['Duration (ms)'],
      features: readFeatures(raw),
    });
    entries.set(songId, { songId, addedAt });
  });

  return {
    fileKey: fileKeyOf(filename),
    name: sourceNameOf(filename),
    songs: [...songs.values()],
    artists: [...artists.values()],
    entries: [...entries.values()],
    rowCount: data.length,
    localFiles,
    skipped,
  };
}

export interface FileError {
  filename: string;
  message: string;
}

export interface ReadResult {
  sources: ParsedSource[];
  errors: FileError[];
}

/** Accepts Exportify zips and loose CSV files. A bad file never blocks the others. */
export async function readExportifyFiles(files: File[]): Promise<ReadResult> {
  const result: ReadResult = { sources: [], errors: [] };

  const addCsv = (filename: string, content: string) => {
    try {
      result.sources.push(parseExportifyCsv(filename, content));
    } catch (error) {
      result.errors.push({ filename, message: (error as Error).message });
    }
  };

  for (const file of files) {
    if (/\.csv$/i.test(file.name)) {
      addCsv(file.name, await file.text());
    } else if (/\.zip$/i.test(file.name)) {
      try {
        const zip = await JSZip.loadAsync(await file.arrayBuffer());
        const csvs = Object.values(zip.files).filter(
          (entry) => !entry.dir && /\.csv$/i.test(entry.name) && !/(^|\/)(__MACOSX\/|\._)/.test(entry.name),
        );
        if (csvs.length === 0) {
          result.errors.push({ filename: file.name, message: 'The zip has no CSV files' });
        }
        for (const entry of csvs) addCsv(entry.name, await entry.async('string'));
      } catch {
        result.errors.push({ filename: file.name, message: 'Could not open this zip' });
      }
    } else {
      result.errors.push({ filename: file.name, message: 'Choose an Exportify .zip or .csv file' });
    }
  }
  return result;
}
