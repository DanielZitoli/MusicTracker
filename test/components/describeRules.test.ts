import { expect, test } from 'vitest';
import { emptyLibrary } from '../../src/domain/migrate';
import { createPlaylist, setRow } from '../../src/domain/playlists';
import { describeRules } from '../../src/features/playlists/describeRules';

test('says each row in words and marks the ones that point at something deleted', () => {
  const library = emptyLibrary();
  const made = createPlaylist(library.user);
  let user = setRow(made.user, made.id, 0, [
    { field: { kind: 'feature', key: 'energy' }, op: 'gte', value: 0.9 },
    { field: { kind: 'property', id: 'prop_genre' }, op: 'anyOf', values: ['node_rock'], negate: true },
  ]);
  user = { ...user, playlists: { ...user.playlists, [made.id]: { ...user.playlists[made.id]!, rules: [...user.playlists[made.id]!.rules, [], [{ field: { kind: 'mood', id: 'gone' }, op: 'gte', value: 0.5 }]] } } };
  const lines = describeRules(user.playlists[made.id]!, { catalog: library.catalog, user, now: new Date() });
  expect(lines).toEqual([
    { text: 'Energy: ≥ 0.9 · Not Genre: Rock', broken: false },
    { text: 'No filters yet, so no songs', broken: false },
    { text: 'A deleted filter', broken: true },
  ]);
});
