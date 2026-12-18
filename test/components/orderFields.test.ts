import { expect, test } from 'vitest';
import { emptyLibrary } from '../../src/domain/migrate';
import { orderFields } from '../../src/features/playlists/orderFields';

test('offers the sortable columns, then moods, then number properties', () => {
  const user = emptyLibrary().user;
  user.properties.prop_rating = { id: 'prop_rating', name: 'Rating', type: 'number', integer: true, min: 1, max: 5 };
  user.properties.prop_seen = { id: 'prop_seen', name: 'Seen', type: 'boolean' };
  expect(orderFields(user).map((f) => f.label)).toEqual([
    'Date Added', 'Title', 'Artist', 'Album', 'Year', 'Duration', 'Energy', 'Valence', 'Danceability', 'Tempo',
    'Chill', 'Hype', 'Rating',
  ]);
});
