import { describe, expect, test } from 'vitest';
import { GENRE_ID } from '../../src/domain/builtins';
import { emptyLibrary } from '../../src/domain/migrate';
import { defaultRoles, type ColumnRole } from '../../src/domain/tagExport';
import type { UserData } from '../../src/domain/types';
import { buildTagPrompt } from '../../src/io/tagPrompt';

function user(): UserData {
  const { user } = emptyLibrary();
  user.properties.rating = { id: 'rating', name: 'Rating', type: 'number', integer: true, min: 1, max: 5 };
  user.properties.seen = { id: 'seen', name: 'Seen live', type: 'boolean' };
  user.properties.era = {
    id: 'era', name: 'Era', type: 'select', multi: false,
    options: [{ id: 'old', label: 'Old school' }, { id: 'new', label: 'New wave' }],
  };
  return user;
}

const noOptions = { suggestGenres: false, extra: '' };
const roles = (data: UserData, changes: Record<string, ColumnRole> = {}) => ({ ...defaultRoles(data), ...changes });

describe('buildTagPrompt', () => {
  test('names the columns to fill and the ones that are reference only', () => {
    const data = user();
    const prompt = buildTagPrompt(data, roles(data, { era: 'reference', seen: 'none' }), noOptions);
    expect(prompt).toMatch(/fill in[^]*Genre[^]*Language/i);
    expect(prompt).toMatch(/reference only[^]*Era/i);
    expect(prompt).not.toContain('Seen live');
    expect(prompt).not.toContain('Rating');
  });

  test('lists the allowed values, genres as full paths', () => {
    const data = user();
    const prompt = buildTagPrompt(data, roles(data, { rating: 'fill' }), noOptions);
    expect(prompt).toContain('Rock > Indie Rock');
    expect(prompt).toContain('Hip Hop > Boom Bap');
    expect(prompt).toContain('Instrumental');
    expect(prompt).toContain('Old school');
    expect(prompt).toContain('true or false');
    expect(prompt).toContain('Whole number from 1 to 5');
  });

  test('says whether a property takes one value or several', () => {
    const data = user();
    const prompt = buildTagPrompt(data, roles(data), noOptions);
    const section = (name: string) => prompt.split('\n').find((line) => line.startsWith(`${name}`)) ?? '';
    expect(section('Era')).toMatch(/one value/i);
    expect(section('Genre')).toMatch(/several/i);
  });

  test('always asks for a new CSV file, blanks when nothing fits, and unchanged song ids', () => {
    const data = user();
    const prompt = buildTagPrompt(data, roles(data), noOptions);
    expect(prompt).toMatch(/new CSV file/i);
    expect(prompt).toMatch(/leave (it|the cell) blank/i);
    expect(prompt).toMatch(/song_id[^]*unchanged/i);
    expect(prompt).toMatch(/only (the )?values (listed|below)/i);
  });

  test('adds the genre discussion only when asked and when Genre is being filled in', () => {
    const data = user();
    const asked = { suggestGenres: true, extra: '' };
    expect(buildTagPrompt(data, roles(data), noOptions)).not.toMatch(/subgenre/i);
    expect(buildTagPrompt(data, roles(data), asked)).toMatch(/subgenre/i);
    expect(buildTagPrompt(data, roles(data, { [GENRE_ID]: 'reference' }), asked)).not.toMatch(/subgenre/i);
  });

  test('adds the free text, trimmed, only when there is some', () => {
    const data = user();
    expect(buildTagPrompt(data, roles(data), { suggestGenres: false, extra: '  Prefer older genres.  ' })).toContain(
      'Prefer older genres.',
    );
    expect(buildTagPrompt(data, roles(data), { suggestGenres: false, extra: '   ' })).not.toMatch(/my own instructions/i);
  });
});
