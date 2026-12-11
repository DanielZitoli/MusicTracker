// The prompt the user pastes into an LLM along with the tag CSV. See docs/SPEC.md §6.2.
// The wording is tuned by trying it with a real LLM.
import { GENRE_ID, sortedProperties } from '../domain/builtins';
import { flattenTree, pathOf } from '../domain/tree';
import { describeNumber } from '../domain/tags';
import { PATH_SEPARATOR, VALUE_SEPARATOR, type ColumnRole } from '../domain/tagExport';
import type { PropertyDef, PropertyId, UserData } from '../domain/types';

export interface PromptOptions {
  /** After the CSV, talk through new subgenres for songs that fit no genre. */
  suggestGenres: boolean;
  /** The user's own instructions, added at the end. */
  extra: string;
}

function allowedValues(def: PropertyDef): string[] {
  const several = `You can give several values, separated by "${VALUE_SEPARATOR.trim()}".`;
  const one = 'Give one value only.';
  if (def.type === 'boolean') return [`${def.name}: true or false.`];
  if (def.type === 'number') return [`${def.name}: ${describeNumber(def)}.`];
  const values =
    def.type === 'tree'
      ? flattenTree(def.nodes).map(({ node }) => pathOf(def.nodes, node.id).join(PATH_SEPARATOR))
      : def.options.map((option) => option.label);
  const how =
    def.type === 'tree'
      ? `${def.multi ? several : one} Write the full path, as listed. Use the most specific genre that fits.`
      : def.multi ? several : one;
  return [`${def.name}: ${how}`, ...values.map((value) => `  - ${value}`)];
}

export function buildTagPrompt(user: UserData, roles: Record<PropertyId, ColumnRole>, options: PromptOptions): string {
  const chosen = (role: ColumnRole) => sortedProperties(user).filter((def) => roles[def.id] === role);
  const fill = chosen('fill');
  const reference = chosen('reference');
  const names = (defs: PropertyDef[]) => defs.map((def) => def.name).join(', ');

  const lines: string[] = [
    'I am attaching a CSV file of songs from my music library. Please tag the songs for me.',
    '',
    'The columns',
    '- song_id, title, artist, album, year, energy, valence, danceability and tempo describe each song. ' +
      'Energy, valence and danceability run from 0 to 1, and tempo is in beats per minute. Leave these columns unchanged.',
  ];
  if (reference.length > 0) {
    lines.push(`- Reference only: ${names(reference)}. These hold my own tags, for context. Leave them unchanged.`);
  }
  lines.push(
    fill.length > 0 ? `- Fill in: ${names(fill)}.` : '- There are no columns to fill in.',
    '',
    'How to fill them in',
    '- Use your own knowledge of each song and artist. The numbers are only hints.',
    '- Only fill a cell when you are fairly sure. If no value fits, leave the cell blank.',
    '- Some cells already have a value. They are mine: keep them as they are.',
    '- Use only the values listed below, spelled exactly as shown. Do not invent new ones.',
    '',
    'Allowed values',
    ...fill.flatMap(allowedValues),
    '',
    'Your answer',
    '- Give me the answer as a new CSV file that I can download, not as text in the chat.',
    '- Keep every row and every column, in the same order. Keep the song_id of every row unchanged.',
  );

  if (options.suggestGenres && fill.some((def) => def.id === GENRE_ID)) {
    lines.push(
      '',
      'After the file',
      '- Look at the songs whose Genre you left blank because no listed genre fitted. ' +
        'Explore subgenres for them and suggest a better way to break down my genre tree. ' +
        'Do not put those new genres in the CSV. We will talk it through here.',
    );
  }
  if (options.extra.trim()) lines.push('', 'My own instructions', options.extra.trim());
  return lines.join('\n') + '\n';
}
