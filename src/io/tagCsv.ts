// The tag CSV that goes to an LLM and comes back. See docs/SPEC.md §6.2 and §6.3.
import Papa from 'papaparse';
import { z } from 'zod';
import type { TagTable } from '../domain/tagExport';
import type { ReplyTable } from '../domain/tagImport';

export const TAG_CSV_FILENAME = 'song-psychic-tags.csv';

export function tagCsvText({ header, rows }: TagTable): string {
  return Papa.unparse([header, ...rows], { newline: '\n' }) + '\n';
}

const tableSchema = z.object({
  fields: z.array(z.string()).min(1),
  rows: z.array(z.record(z.string(), z.string())),
});

/** Reads the CSV an LLM sent back. Throws an Error with a message fit to show when it is not a tag CSV. */
export function readTagCsv(content: string): ReplyTable {
  const { data, meta } = Papa.parse<Record<string, string | undefined>>(content.replace(/^\uFEFF/, ''), {
    header: true,
    delimiter: ',',
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  });
  const fields = (meta.fields ?? []).filter((field) => field !== '');
  if (fields.length === 0) throw new Error('The file is empty.');

  const names = fields.map((field) => field.toLowerCase());
  if (!names.includes('song_id') && !names.includes('title')) {
    throw new Error('This is not a tag CSV: it has no song_id or title column.');
  }
  const rows = data.map((row) => Object.fromEntries(fields.map((field) => [field, (row[field] ?? '').trim()])));
  if (rows.length === 0) throw new Error('The file has no songs.');

  const checked = tableSchema.safeParse({ fields, rows });
  if (!checked.success) throw new Error('The file could not be read as a CSV.');
  return checked.data;
}
