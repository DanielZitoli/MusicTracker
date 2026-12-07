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
