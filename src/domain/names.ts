import type { ArtistId, SourceId } from './types';

const collapse = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim();

export const artistIdOf = (name: string): ArtistId => `artist:${collapse(name).toLowerCase()}`;

/** "folder/Liked_Songs.csv" -> "Liked Songs" */
export function sourceNameOf(filename: string): string {
  const base = filename.slice(filename.lastIndexOf('/') + 1);
  return collapse(base.replace(/\.csv$/i, '').replace(/_/g, ' '));
}

export const fileKeyOf = (filename: string): string => sourceNameOf(filename).toLowerCase();

export const sourceIdOf = (fileKey: string): SourceId => `source:${fileKey}`;

/** The spelling to store: single spaces, no outer whitespace. */
export const cleanName = collapse;

/** Two names are the same if they differ only in case or spacing. */
export const sameName = (a: string, b: string) => collapse(a).toLowerCase() === collapse(b).toLowerCase();

/** Property names that would clash with the tag CSV's fixed columns or the filter bar. */
export const RESERVED_PROPERTY_NAMES = [
  'song_id', 'title', 'artist', 'album', 'year', 'energy', 'valence', 'danceability', 'tempo', 'source',
];

/** Why a name cannot be used, or null if it can. `taken` holds the names it must differ from. */
export function nameProblem(name: string, taken: string[]): string | null {
  if (!collapse(name)) return 'Enter a name.';
  if (/[;>]/.test(name)) return 'Names cannot contain ";" or ">".';
  if (taken.some((other) => sameName(other, name))) return `"${collapse(name)}" is already used.`;
  return null;
}
