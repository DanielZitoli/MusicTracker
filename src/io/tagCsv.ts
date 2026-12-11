// The tag CSV that goes to an LLM and comes back. See docs/SPEC.md §6.2 and §6.3.
import Papa from 'papaparse';
import type { TagTable } from '../domain/tagExport';

export const TAG_CSV_FILENAME = 'song-psychic-tags.csv';

export function tagCsvText({ header, rows }: TagTable): string {
  return Papa.unparse([header, ...rows], { newline: '\n' }) + '\n';
}
