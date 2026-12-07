import type { ParsedSource } from './importTypes';
import { sourceIdOf } from './names';
import type { Artist, ArtistId, Catalog, Song, SongId, Source, SourceId } from './types';

/** The user's answers in the import preview. */
export interface ImportChoices {
  /** New file's fileKey -> the existing source it replaces ("this replaces X"). */
  replaces: Record<string, SourceId>;
  /** Existing sources to remove. */
  remove: SourceId[];
}

export interface ImportPlan {
  /** Parsed files, with same-named ones merged. */
  sources: ParsedSource[];
  updated: ParsedSource[];
  added: ParsedSource[];
  /** Existing sources that the upload does not include. */
  absent: Source[];
  /** Names that came from more than one file. */
  combinedNames: string[];
}

function combine(a: ParsedSource, b: ParsedSource): ParsedSource {
  const entries = new Map(a.entries.map((entry) => [entry.songId, entry]));
  for (const entry of b.entries) {
    const existing = entries.get(entry.songId);
    if (!existing || (entry.addedAt && (!existing.addedAt || entry.addedAt < existing.addedAt))) {
      entries.set(entry.songId, entry);
    }
  }
  return {
    ...a,
    songs: [...a.songs, ...b.songs],
    artists: [...a.artists, ...b.artists],
    entries: [...entries.values()],
    rowCount: a.rowCount + b.rowCount,
    localFiles: a.localFiles + b.localFiles,
    skipped: [...a.skipped, ...b.skipped],
  };
}

function combineByFileKey(parsed: ParsedSource[]) {
  const byKey = new Map<string, ParsedSource>();
  const combined = new Set<string>();
  for (const source of parsed) {
    const existing = byKey.get(source.fileKey);
    if (existing) combined.add(existing.name);
    byKey.set(source.fileKey, existing ? combine(existing, source) : source);
  }
  return { sources: [...byKey.values()], combinedNames: [...combined] };
}

const findByFileKey = (catalog: Catalog, fileKey: string) =>
  Object.values(catalog.sources).find((source) => source.fileKey === fileKey);

export function planImport(catalog: Catalog, parsed: ParsedSource[]): ImportPlan {
  const { sources, combinedNames } = combineByFileKey(parsed);
  const keys = new Set(sources.map((source) => source.fileKey));
  return {
    sources,
    combinedNames,
    updated: sources.filter((source) => findByFileKey(catalog, source.fileKey)),
    added: sources.filter((source) => !findByFileKey(catalog, source.fileKey)),
    absent: Object.values(catalog.sources).filter((source) => !keys.has(source.fileKey)),
  };
}

/** Keeps exactly the songs and artists that some source still lists. */
function prune(
  sources: Catalog['sources'],
  songs: Map<SongId, Song>,
  artists: Map<ArtistId, Artist>,
): Catalog {
  const result: Catalog = { songs: {}, artists: {}, sources };
  for (const source of Object.values(sources)) {
    for (const { songId } of source.entries) {
      const song = songs.get(songId);
      if (!song) continue;
      result.songs[songId] = song;
      for (const artistId of song.artistIds) {
        const artist = artists.get(artistId);
        if (artist) result.artists[artistId] = artist;
      }
    }
  }
  return result;
}

export function removeSources(catalog: Catalog, ids: SourceId[]): Catalog {
  const sources = { ...catalog.sources };
  for (const id of ids) delete sources[id];
  return prune(sources, new Map(Object.entries(catalog.songs)), new Map(Object.entries(catalog.artists)));
}

function freeSourceId(sources: Catalog['sources'], fileKey: string): SourceId {
  let id = sourceIdOf(fileKey);
  for (let n = 2; sources[id]; n += 1) id = `${sourceIdOf(fileKey)} (${n})`;
  return id;
}

/** Applies an Exportify import to the catalog (SPEC §6.1). Pure; never sees user data. */
export function mergeImport(
  catalog: Catalog,
  parsed: ParsedSource[],
  choices: ImportChoices,
  now: string,
): Catalog {
  const incoming = combineByFileKey(parsed).sources;
  const sources = { ...catalog.sources };
  for (const id of choices.remove) delete sources[id];

  const songs = new Map(Object.entries(catalog.songs));
  const artists = new Map(Object.entries(catalog.artists));
  const incomingSongs = new Map<SongId, Song>();

  for (const file of incoming) {
    const replacedId = choices.replaces[file.fileKey];
    const target = replacedId ? catalog.sources[replacedId] : findByFileKey(catalog, file.fileKey);
    const id = target?.id ?? freeSourceId(sources, file.fileKey);
    sources[id] = { id, fileKey: file.fileKey, name: file.name, importedAt: now, entries: file.entries };

    for (const song of file.songs) {
      // Between two files, a copy with features beats one without.
      if (song.features || !incomingSongs.get(song.id)?.features) incomingSongs.set(song.id, song);
    }
    for (const artist of file.artists) artists.set(artist.id, artist);
  }

  for (const song of incomingSongs.values()) {
    // Never lose features because a later export arrived without them.
    songs.set(song.id, { ...song, features: song.features ?? songs.get(song.id)?.features ?? null });
  }

  return prune(sources, songs, artists);
}

/** The numbers shown in the import preview. */
export interface ImportSummary {
  sources: number;
  rows: number;
  uniqueSongs: number;
  newSongs: number;
  /** Songs the library loses because no source lists them any more. */
  droppedSongs: number;
  localFiles: number;
  skipped: number;
}

export function summarizeImport(catalog: Catalog, parsed: ParsedSource[], choices: ImportChoices): ImportSummary {
  const incoming = combineByFileKey(parsed).sources;
  const merged = mergeImport(catalog, parsed, choices, '');
  const unique = new Set(incoming.flatMap((source) => source.entries.map((entry) => entry.songId)));
  const total = (count: (source: ParsedSource) => number) => incoming.reduce((sum, s) => sum + count(s), 0);
  return {
    sources: incoming.length,
    rows: total((source) => source.rowCount),
    uniqueSongs: unique.size,
    newSongs: [...unique].filter((id) => !catalog.songs[id]).length,
    droppedSongs: Object.keys(catalog.songs).filter((id) => !merged.songs[id]).length,
    localFiles: total((source) => source.localFiles),
    skipped: total((source) => source.skipped.length),
  };
}
